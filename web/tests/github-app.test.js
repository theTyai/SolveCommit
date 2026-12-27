import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedOrigin, allowedRedirect, answer } from "../lib/github-app.js";

const CHROME = "chrome-extension://mbgjpijffmlkhbmpjhcnlaooiedmhoka";
const REDIRECT = "https://mbgjpijffmlkhbmpjhcnlaooiedmhoka.chromiumapp.org/";
const env = { GITHUB_APP_CLIENT_ID: "Iv23test", GITHUB_APP_CLIENT_SECRET: "top-secret" };
const DEV = "a".repeat(32);

const ask = (body, { origin = CHROME, method = "POST" } = {}) =>
  new Request("https://solvecommit.vercel.app/api/github/token", {
    method,
    headers: { ...(origin && { origin }), "content-type": "application/json" },
    ...(method === "POST" && { body: typeof body === "string" ? body : JSON.stringify(body) }),
  });
const good = { code: "abc", code_verifier: "v".repeat(43), redirect_uri: REDIRECT };
/** GitHub, answering `body`. What it was asked is in `asked`. */
const github = (body, status = 200) => {
  const asked = [];
  const fetcher = async (url, init) => (asked.push({ url, ...init }), new Response(status === 204 ? null : JSON.stringify(body), { status }));
  return { asked, fetcher };
};
const never = async () => assert.fail("GitHub was asked");

test("only our extension may ask", async () => {
  for (const origin of [CHROME, "moz-extension://4e2b9a0e-1111-2222-3333-444455556666"]) assert.ok(allowedOrigin(origin, env));
  for (const origin of [null, "https://evil.example", `chrome-extension://${DEV}`, "https://chrome-extension.evil.example"]) {
    assert.ok(!allowedOrigin(origin, env));
    const res = await answer(ask(good, { origin }), "token", env, never);
    assert.equal(res.status, 403);
    assert.equal(res.headers.get("access-control-allow-origin"), null);
  }
  assert.ok(allowedOrigin(`chrome-extension://${DEV}`, { ALLOWED_EXTENSION_IDS: ` ${DEV}, nonsense` }));
  assert.ok(allowedRedirect(REDIRECT, env));
  assert.ok(!allowedRedirect(`${REDIRECT}x`, env) && !allowedRedirect("https://evil.example/", env));
});

test("a code becomes a token, and the secret goes to GitHub only", async () => {
  const { asked, fetcher } = github({ access_token: "ghu_1", expires_in: 28800, refresh_token: "ghr_1", token_type: "bearer" });
  const res = await answer(ask(good), "token", env, fetcher);
  assert.equal(res.headers.get("access-control-allow-origin"), CHROME);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const text = await res.text();
  assert.deepEqual(JSON.parse(text), { access_token: "ghu_1", expires_in: 28800, refresh_token: "ghr_1" });
  assert.ok(!text.includes("top-secret"));
  assert.equal(asked.length, 1);
  assert.equal(asked[0].url, "https://github.com/login/oauth/access_token");
  assert.deepEqual(JSON.parse(asked[0].body), { client_id: "Iv23test", client_secret: "top-secret", ...good });
});

test("refresh, and an error from GitHub is passed on", async () => {
  const { asked, fetcher } = github({ error: "bad_refresh_token", error_description: "x" });
  const res = await answer(ask({ refresh_token: "ghr_old" }), "refresh", env, fetcher);
  assert.deepEqual(await res.json(), { error: "bad_refresh_token" });
  assert.equal(JSON.parse(asked[0].body).grant_type, "refresh_token");
});

test("revoke deletes the token at GitHub", async () => {
  const { asked, fetcher } = github(null, 204);
  assert.deepEqual(await (await answer(ask({ access_token: "ghu_1" }), "revoke", env, fetcher)).json(), { revoked: true });
  assert.equal(asked[0].method, "DELETE");
  assert.equal(asked[0].url, "https://api.github.com/applications/Iv23test/token");
});

test("anything else is turned down without asking GitHub", async () => {
  const cases = [
    ["token", { ...good, redirect_uri: "https://evil.example/" }, 400],
    ["token", { ...good, code_verifier: undefined }, 400],
    ["token", "{", 400],
    ["token", "null", 400],
    ["token", { ...good, code: "x".repeat(5000) }, 400],
    ["refresh", {}, 400],
    ["revoke", { access_token: 5 }, 400],
  ];
  for (const [action, body, status] of cases) assert.equal((await answer(ask(body), action, env, never)).status, status);
  assert.equal((await answer(ask(good), "token", {}, never)).status, 503);
  assert.equal((await answer(ask(null, { method: "OPTIONS" }), "token", env, never)).status, 204);
  assert.equal((await answer(ask(null, { method: "GET" }), "token", env, never)).status, 405);
});

test("GitHub being down is said, not thrown", async () => {
  const down = async () => {
    throw new Error("offline");
  };
  for (const action of ["token", "refresh", "revoke"])
    assert.equal((await answer(ask({ ...good, refresh_token: "r", access_token: "a" }), action, env, down)).status, 502);
});

test("the functions are where Vercel looks for them", async () => {
  for (const name of ["token", "refresh", "revoke"]) {
    const { POST, OPTIONS } = await import(`../api/github/${name}.js`);
    assert.equal((await POST(ask(good, { origin: "https://evil.example" }))).status, 403);
    assert.equal(typeof OPTIONS, "function");
  }
});
