/**
 * Being signed in to GitHub: signing in, keeping the token fresh, and signing out. Two ways in, picked in config.js:
 *   app     the GitHub App. The browser opens GitHub, the person approves, and GitHub sends them back with a code.
 *           Our server adds the App's secret and swaps the code for a token. PKCE makes the code useless to anyone else.
 *   oauth   the OAuth App's device flow, see device.js. No server, but a short code has to be pasted on GitHub.
 * `token` is a personal token pasted in by hand in version 1. Those keep working.
 */
import { GITHUB_APP, GITHUB_CLIENT_ID } from './config';
import { refreshDevice } from './device';
import { SyncError } from './state';
import { strings } from './strings';

const t = strings.signIn;
/** A token this close to its end is renewed before it is used. Seconds. */
const EARLY = 30 * 60;

const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
export const challengeFor = async (verifier) =>
  base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));

async function askServer(fetcher, app, path, body) {
  let res;
  try {
    res = await fetcher(`${app.server}/${path}`, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new SyncError('network', strings.errors.unreachable('SolveCommit'));
  }
  const answer = await res.json().catch(() => null);
  if (res.status === 429 || res.status >= 500 || !answer) throw new SyncError('network', strings.errors.http('SolveCommit', res.status));
  return answer;
}

/** What GitHub hands out, in our own words. Tokens that never expire have no `expiresAt`. */
export function grantFrom(r, now) {
  return {
    token: r.access_token,
    scopes: String(r.scope ?? '')
      .split(/[\s,]+/)
      .filter(Boolean),
    ...(Number(r.expires_in) > 0 && r.refresh_token ? { expiresAt: now + Number(r.expires_in), refreshToken: r.refresh_token } : {}),
  };
}

/** One click: GitHub's page opens, and closes by itself once approved. `identity` is the browser's identity API. */
export async function signInWithApp(identity, fetcher, now, app = GITHUB_APP) {
  const state = random();
  const verifier = random();
  const redirect = identity.getRedirectURL();
  const url = new URL('https://github.com/login/oauth/authorize');
  url.search = new URLSearchParams({
    client_id: app.clientId,
    redirect_uri: redirect,
    state,
    code_challenge: await challengeFor(verifier),
    code_challenge_method: 'S256',
  }).toString();
  let back;
  try {
    back = await identity.launchWebAuthFlow({ url: url.href, interactive: true });
  } catch {
    // Closing the window and a page that doesn't load look the same from here.
    throw new SyncError('sign-in', t.closed);
  }
  const answer = new URL(back ?? redirect).searchParams;
  if (answer.get('state') !== state) throw new SyncError('sign-in', t.mismatch);
  if (answer.get('error') === 'access_denied') throw new SyncError('sign-in', t.denied);
  if (!answer.get('code')) throw new SyncError('sign-in', t.unavailable);
  const r = await askServer(fetcher, app, 'token', { code: answer.get('code'), code_verifier: verifier, redirect_uri: redirect });
  if (!r.access_token) throw new SyncError('sign-in', t.unavailable);
  return grantFrom(r, now());
}

export const mustRenew = (auth, now) => Boolean(auth?.expiresAt && auth.refreshToken && auth.expiresAt - now < EARLY);

/** A new token for one that is running out. A refresh token works only once, so never call this twice at the same time. */
export async function renew(fetcher, now, auth, app = GITHUB_APP) {
  const r =
    auth.kind === 'app'
      ? await askServer(fetcher, app, 'refresh', { refresh_token: auth.refreshToken })
      : await refreshDevice(fetcher, auth.refreshToken, GITHUB_CLIENT_ID);
  if (!r.access_token) throw new SyncError('github-auth', strings.github.signInEnded);
  return grantFrom(r, now());
}

/**
 * The settings with a token that will last for this sync. `store` reads and writes them. The lock is shared by the
 * background and every open page, so only one of them renews.
 */
export async function freshConfig(store, fetcher, now, locks = globalThis.navigator?.locks) {
  const config = await store.loadConfig();
  if (!config?.token || !mustRenew(config.auth, now())) return config;
  const work = async () => {
    const latest = await store.loadConfig();
    if (!latest?.token || !mustRenew(latest.auth, now())) return latest;
    const { token, expiresAt, refreshToken } = await renew(fetcher, now, latest.auth);
    // Signed out while GitHub was answering: stay signed out.
    return store.updateConfig((c) => (c.token === latest.token ? { token, auth: { ...c.auth, expiresAt, refreshToken } } : {}));
  };
  return locks ? locks.request('github-token', work) : work();
}

/** Tells GitHub to forget the token, where that is possible without a secret in the extension. Returns whether it did. */
export async function revoke(fetcher, config, app = GITHUB_APP) {
  if (config?.auth?.kind !== 'app' || !config.token) return false;
  try {
    return Boolean((await askServer(fetcher, app, 'revoke', { access_token: config.token })).revoked);
  } catch {
    return false;
  }
}

/** Where the person can see and withdraw SolveCommit's access themselves. */
export function accessPage(auth) {
  if (auth?.kind === 'app') return 'https://github.com/settings/apps/authorizations';
  if (auth?.kind === 'token') return 'https://github.com/settings/personal-access-tokens';
  return `https://github.com/settings/connections/applications/${GITHUB_CLIENT_ID}`;
}

/** Where the GitHub App is given access to a repo. */
export const installPage = (app = GITHUB_APP) => `https://github.com/apps/${app.slug}/installations/new`;
