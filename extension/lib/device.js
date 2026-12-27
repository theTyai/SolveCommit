/**
 * "Continue with GitHub" without a server: GitHub's OAuth device flow. The person types a short code on github.com
 * and the extension asks GitHub, every few seconds, whether they have done so.
 * https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow
 */
import { grantFrom } from './auth';
import { GITHUB_CLIENT_ID, GITHUB_SCOPES } from './config';
import { SyncError } from './state';
import { strings } from './strings';

const LOGIN = 'https://github.com/login';
const t = strings.signIn;

async function post(fetcher, path, params, signal) {
  let res;
  try {
    res = await fetcher(`${LOGIN}${path}`, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000),
    });
  } catch {
    if (signal?.aborted) throw new SyncError('cancelled', t.cancelled);
    throw new SyncError('network', strings.errors.unreachable('GitHub'));
  }
  const body = await res.json().catch(() => null);
  if (res.status >= 500 || !body) throw new SyncError('network', strings.errors.http('GitHub', res.status));
  return body;
}

/** The code to show: { userCode, url, deviceCode, interval, expiresAt }. Times are unix seconds. */
export async function requestCode(fetcher, now, { clientId = GITHUB_CLIENT_ID, scope = GITHUB_SCOPES } = {}) {
  const r = await post(fetcher, '/device/code', { client_id: clientId, scope });
  if (!r.device_code || !r.user_code) throw new SyncError('sign-in', t.unavailable);
  return {
    userCode: r.user_code,
    // Only ever send people to GitHub itself, whatever the answer says.
    url: String(r.verification_uri).startsWith('https://github.com/') ? r.verification_uri : `${LOGIN}/device`,
    deviceCode: r.device_code,
    interval: Number(r.interval) || 5,
    expiresAt: now() + (Number(r.expires_in) || 900),
  };
}

/** Waits for the person to approve, and returns the token. `sleep` takes milliseconds. `signal` stops the wait. */
export async function waitForToken(fetcher, now, sleep, code, { signal, clientId = GITHUB_CLIENT_ID } = {}) {
  let { interval } = code;
  while (now() < code.expiresAt) {
    await sleep(interval * 1000);
    if (signal?.aborted) throw new SyncError('cancelled', t.cancelled);
    let r;
    try {
      r = await post(
        fetcher,
        '/oauth/access_token',
        { client_id: clientId, device_code: code.deviceCode, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' },
        signal,
      );
    } catch (e) {
      // A dropped connection doesn't end the sign-in: the code stays good until it expires.
      if (e.kind === 'network') continue;
      throw e;
    }
    if (r.access_token) return grantFrom(r, now());
    if (r.error === 'authorization_pending') continue;
    if (r.error === 'slow_down') {
      interval = Math.max(interval + 5, Number(r.interval) || 0);
      continue;
    }
    if (r.error === 'access_denied') throw new SyncError('sign-in', t.denied);
    if (r.error === 'expired_token') break;
    throw new SyncError('sign-in', t.unavailable);
  }
  throw new SyncError('sign-in', t.expired);
}

/** A new token for an expired one. GitHub asks for no secret here, because the first token came from the device flow. */
export const refreshDevice = (fetcher, refreshToken, clientId) =>
  post(fetcher, '/oauth/access_token', { client_id: clientId, grant_type: 'refresh_token', refresh_token: refreshToken });
