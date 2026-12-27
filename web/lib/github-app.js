/**
 * The only server part of SolveCommit. GitHub hands out a sign-in token only together with the App's secret, and an
 * extension can't keep a secret, so these three functions add it: token, refresh and revoke. They pass GitHub's answer
 * on and keep nothing: no storage, no cookies, and nothing from a request is ever logged.
 *
 * Environment variables, set in Vercel and nowhere else:
 *   GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET
 *   ALLOWED_EXTENSION_IDS   optional: more extension IDs, separated by commas, such as an unpacked copy for development
 */

/** The published extension. Edge and Brave install it from the Chrome Web Store, so they share its ID. */
const CHROME_IDS = ["mbgjpijffmlkhbmpjhcnlaooiedmhoka"];
/** Firefox makes this from the add-on's ID: its SHA-1. The origin of a Firefox add-on is different on every computer. */
const FIREFOX_REDIRECT = "https://9028b139c9ef2bcf7d2ccf866515f31ad59d060d.extensions.allizom.org/";

const GITHUB = "https://github.com/login/oauth/access_token";
const text = (v, max = 512) => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

const chromeIds = (env) => [
  ...CHROME_IDS,
  ...String(env.ALLOWED_EXTENSION_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[a-p]{32}$/.test(id)),
];

/** Whether a browser extension we know is asking. Firefox doesn't say which one, so there the address it returns to counts. */
export function allowedOrigin(origin, env) {
  const [, scheme, id] = /^(chrome|moz)-extension:\/\/([\w-]+)$/.exec(origin ?? "") ?? [];
  return scheme === "moz" || (scheme === "chrome" && chromeIds(env).includes(id));
}
export const allowedRedirect = (url, env) => url === FIREFOX_REDIRECT || chromeIds(env).some((id) => url === `https://${id}.chromiumapp.org/`);

/** What each function sends to GitHub, or null when the request isn't right. */
const REQUESTS = {
  token(body, env) {
    const [code, code_verifier, redirect_uri] = [text(body.code), text(body.code_verifier), text(body.redirect_uri)];
    return code && code_verifier && allowedRedirect(redirect_uri, env) ? { code, code_verifier, redirect_uri } : null;
  },
  refresh(body) {
    const refresh_token = text(body.refresh_token);
    return refresh_token && { refresh_token, grant_type: "refresh_token" };
  },
};
/** The parts of GitHub's answer that the extension needs. */
const ANSWER = ["access_token", "expires_in", "refresh_token", "refresh_token_expires_in", "scope", "error"];

async function revoke(body, { id, secret }, fetcher) {
  const access_token = text(body.access_token);
  if (!access_token) return [400, { error: "bad_request" }];
  const res = await fetcher(`https://api.github.com/applications/${id}/token`, {
    method: "DELETE",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Basic ${btoa(`${id}:${secret}`)}`,
      "content-type": "application/json",
      "user-agent": "SolveCommit",
    },
    body: JSON.stringify({ access_token }),
    signal: AbortSignal.timeout(10_000),
  });
  // 404 and 422: GitHub doesn't know the token any more, which is what was asked for.
  return [200, { revoked: [204, 404, 422].includes(res.status) }];
}

/** Answers one request. `action` is token, refresh or revoke. */
export async function answer(request, action, env = process.env, fetcher = fetch) {
  const origin = request.headers.get("origin");
  const known = allowedOrigin(origin, env);
  const reply = (status, body) =>
    new Response(body === null ? null : JSON.stringify(body), {
      status,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
        vary: "origin",
        ...(known && {
          "access-control-allow-origin": origin,
          "access-control-allow-methods": "POST",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400",
        }),
      },
    });
  if (!known) return reply(403, { error: "forbidden" });
  if (request.method === "OPTIONS") return reply(204, null);
  if (request.method !== "POST") return reply(405, { error: "method_not_allowed" });
  const app = { id: env.GITHUB_APP_CLIENT_ID, secret: env.GITHUB_APP_CLIENT_SECRET };
  if (!app.id || !app.secret) return reply(503, { error: "not_configured" });

  const raw = await request.text();
  let body = null;
  try {
    if (raw.length <= 4096) body = JSON.parse(raw);
  } catch {
    // Answered below.
  }
  if (!body || typeof body !== "object") return reply(400, { error: "bad_request" });
  try {
    if (action === "revoke") return reply(...(await revoke(body, app, fetcher)));
    const wanted = REQUESTS[action](body, env);
    if (!wanted) return reply(400, { error: "bad_request" });
    const res = await fetcher(GITHUB, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", "user-agent": "SolveCommit" },
      body: JSON.stringify({ client_id: app.id, client_secret: app.secret, ...wanted }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return reply(502, { error: "github_unavailable" });
    const said = await res.json();
    return reply(200, Object.fromEntries(ANSWER.filter((k) => said[k] !== undefined).map((k) => [k, said[k]])));
  } catch {
    return reply(502, { error: "github_unavailable" });
  }
}
