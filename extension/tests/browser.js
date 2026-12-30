/**
 * Runs the built extension in a real Chromium against the simulated LeetCode and GitHub.
 * `sync` (a token from an earlier version, syncing, being stopped, updating from 1.1) or `wizard` (from the welcome screen
 * to a deployed portfolio, then every setting),
 * or `app` (one-click sign-in through the GitHub App, with the function of web/api/github and a stand-in for GitHub),
 * or `platforms` (CodeChef, CSES and GeeksforGeeks: older solves, new ones, and the popup's switches) as the argument.
 * CHROME is the browser to use: Chromium or Edge, because Google Chrome no longer loads extensions this way. SHOTS is a folder for screenshots.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { challengeFor } from '../lib/auth';
import { GITHUB_APP, GITHUB_CLIENT_ID } from '../lib/config';
import { CodeChefStandIn } from './chef';
import { CsesStandIn, GfgStandIn } from './newer';
import { World } from './world';

const dir = mkdtempSync(join(tmpdir(), 'grindstuck-'));
const shots = process.env.SHOTS;
const wizard = process.argv.includes('wizard');
const platforms = process.argv.includes('platforms');
const byApp = process.argv.includes('app');
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-days',
    '2',
    '-subj',
    '/CN=localhost',
    '-keyout',
    join(dir, 'key'),
    '-out',
    join(dir, 'crt'),
  ],
  { stdio: 'ignore' },
);

const w = new World();
w.requireLeetCodeOrigin = true;
const now = () => Math.floor(Date.now() / 1000);
let nextId = 1000;
let offline = false;
/** Our function on Vercel. Only `app` has it: everywhere else it is down, and sign-in falls back to the code. */
const { answer } = byApp ? await import('../../web/lib/github-app.js') : {};
const appCalls = [];
const appEnv = { GITHUB_APP_CLIENT_ID: GITHUB_APP.clientId, GITHUB_APP_CLIENT_SECRET: 'test-only' };
let authorize;
let refuse = false;
/** GitHub, as our function sees it: it checks the secret, the code and PKCE. */
async function githubForServer(url, init) {
  if (url.startsWith('https://api.github.com/applications/')) return new Response(null, { status: 204 });
  const b = JSON.parse(init.body);
  const good =
    b.client_secret === 'test-only' &&
    (b.refresh_token
      ? b.refresh_token === 'ghr_x'
      : b.code === 'good' &&
        b.redirect_uri === authorize.get('redirect_uri') &&
        (await challengeFor(b.code_verifier)) === authorize.get('code_challenge'));
  return Response.json(good ? { access_token: w.token, expires_in: 28800, refresh_token: 'ghr_x' } : { error: 'bad_verification_code' });
}
async function serverAnswer(req, res, url, body) {
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => ['origin', 'content-type'].includes(k)));
  const action = url.split('/').pop();
  const a = await answer(new Request(url, { method: req.method, headers, ...(body && { body }) }), action, appEnv, githubForServer);
  if (req.method === 'POST') appCalls.push(action);
  res.writeHead(a.status, Object.fromEntries(a.headers));
  res.end(await a.text());
}
const judging = new Map();
const chef = new CodeChefStandIn(() => now());
const cses = new CsesStandIn();
const gfg = new GfgStandIn();
/** CodeChef's submit page: it posts the code, then asks for the verdict until it is there. */
const CHEF_PAGE = `<!doctype html><title>CodeChef stand-in</title><script>
async function submit(code) {
  const { upid } = await (await fetch('/api/ide/submit', { method: 'POST', body: code })).json();
  for (;;) { await new Promise(r => setTimeout(r, 1000)); const c = await (await fetch('/api/ide/submit?solution_id=' + upid)).json(); if (c.result_code !== 'wait') return upid; }
}</script>`;
const PAGE = `<!doctype html><title>LeetCode stand-in</title><script>
async function submit(slug, base = '/problems/') {
  const r = await fetch(base + slug + '/submit/', { method: 'POST' }); const { submission_id } = await r.json();
  for (;;) { const c = await (await fetch('/submissions/detail/' + submission_id + '/check/')).json(); if (c.state === 'SUCCESS') return submission_id; await new Promise(r => setTimeout(r, 300)); }
}</script>`;

const server = createServer({ key: readFileSync(join(dir, 'key')), cert: readFileSync(join(dir, 'crt')) }, (req, res) => {
  const chunks = [];
  req
    .on('data', (c) => chunks.push(c))
    .on('end', () => {
      const url = `https://${req.headers.host.replace(/:\d+$/, '')}${req.url}`;
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const json = (body, status = 200, headers = {}) => {
        res.writeHead(status, { 'content-type': 'application/json', ...cors, ...headers });
        res.end(status === 204 ? undefined : JSON.stringify(body));
      };
      if (byApp && url.startsWith(`${GITHUB_APP.server}/`)) return void serverAnswer(req, res, url, Buffer.concat(chunks).toString());
      if (url.startsWith('https://github.com/login/oauth/authorize')) {
        authorize = new URL(url).searchParams;
        const back = new URLSearchParams({ state: authorize.get('state'), ...(refuse ? { error: 'access_denied' } : { code: 'good' }) });
        res.writeHead(302, { location: `${authorize.get('redirect_uri')}?${back}` });
        return void res.end();
      }
      if (req.method === 'OPTIONS') return json({});
      if (url.startsWith(`${GITHUB_APP.server}/`)) return json({ error: 'not_configured' }, 503);
      let m;
      if (url.startsWith('https://www.codechef.com/')) return chefAnswer(req, res, url, Buffer.concat(chunks).toString(), json);
      if (/^https:\/\/(cses\.fi|\w+\.geeksforgeeks\.org)\//.test(url)) {
        if (/\/submit\/result\/$/.test(url)) return json({ status: 'SUCCESS' });
        if (url.startsWith('https://www.geeksforgeeks.org/')) {
          const to = gfg.copies[url.split('/')[4]]?.to;
          res.writeHead(to ? 308 : 200, { 'content-type': 'text/html', ...(to && { location: `/problems/${to}/1` }) });
          return void res.end('<!doctype html><title>GeeksforGeeks stand-in</title>');
        }
        const r = (url.startsWith('https://cses.fi/') ? cses : gfg).handle(url, { body: Buffer.concat(chunks).toString() });
        if (!r.html) return json(r.body, r.status);
        res.writeHead(r.status, { 'content-type': 'text/html' });
        return void res.end(r.html);
      }
      if ((m = /\/problems\/([^/]+)\/submit\/$/.exec(url))) {
        const id = nextId++;
        w.subs.push({ id, ts: now(), slug: m[1], status: 'Pending', pending: true });
        judging.set(id, Date.now() + 1200);
        setTimeout(
          () =>
            Object.assign(
              w.subs.find((s) => s.id === id),
              { status: 'Accepted', pending: false },
            ),
          1200,
        );
        return json({ submission_id: id });
      }
      if ((m = /\/submissions\/detail\/(\d+)\/check\/$/.exec(url)))
        return json({ state: Date.now() > judging.get(Number(m[1])) ? 'SUCCESS' : 'PENDING' });
      if (offline) return void req.socket.destroy();
      if (url.startsWith('https://leetcode.com/') && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return void res.end(PAGE);
      }
      const text = Buffer.concat(chunks).toString();
      const body = !text ? undefined : req.headers['content-type']?.includes('form') ? text : JSON.parse(text);
      const r = w.handle(req.method, url, req.headers, body);
      json(r.body, r.status, r.headers);
    });
});
function chefAnswer(req, res, url, text, json) {
  const page = (html) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(html);
  };
  const u = new URL(url);
  if (u.pathname === '/submit') return page(CHEF_PAGE);
  if (u.pathname === '/api/ide/submit' && req.method === 'POST') {
    const id = nextId++;
    chef.add(id, text, 'running');
    setTimeout(() => (chef.subs.find((s) => s.id === id).result = 'accepted'), 3000);
    return json({ status: 'OK', upid: String(id) });
  }
  if (u.pathname === '/api/ide/submit') {
    const s = chef.subs.find((x) => x.id === Number(u.searchParams.get('solution_id')));
    return json({ upid: String(s.id), result_code: s.result === 'running' ? 'wait' : 'accepted' });
  }
  const r = chef.handle(url);
  return r.html ? page(r.html) : json(r.body, r.status);
}
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const extension = join(dir, 'extension');
cpSync(resolve('build/chrome-mv3'), extension, { recursive: true });
{
  // No one is there to answer the browser's access question.
  const manifest = JSON.parse(readFileSync(join(extension, 'manifest.json'), 'utf8'));
  manifest.host_permissions.push(
    'https://github.com/*',
    'https://www.codechef.com/*',
    'https://cses.fi/*',
    'https://*.geeksforgeeks.org/*',
  );
  manifest.optional_host_permissions = [];
  writeFileSync(join(extension, 'manifest.json'), JSON.stringify(manifest));
}
const ctx = await chromium.launchPersistentContext(join(dir, 'profile'), {
  executablePath: process.env.CHROME ?? '/usr/bin/chromium',
  // The browser's own new headless mode: the old one has no extensions.
  headless: false,
  viewport: { width: 900, height: 1000 },
  ignoreHTTPSErrors: true,
  args: [
    '--headless=new',
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
    '--no-proxy-server',
    '--ignore-certificate-errors',
    '--no-sandbox',
    `--host-resolver-rules=MAP leetcode.com:443 127.0.0.1:${port}, MAP api.github.com:443 127.0.0.1:${port}, MAP solvecommit.vercel.app:443 127.0.0.1:${port}, MAP github.com:443 127.0.0.1:${port}, MAP www.codechef.com:443 127.0.0.1:${port}, MAP cses.fi:443 127.0.0.1:${port}, MAP *.geeksforgeeks.org:443 127.0.0.1:${port}`,
  ],
});

async function until(what, ok, seconds = 20) {
  const end = Date.now() + seconds * 1000;
  while (!(await ok())) {
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 150));
  }
  console.log(`ok  ${what}`);
}
const arrived = (id) => () => Object.values(w.saved()).includes(id);
const savedCount = () => Object.keys(w.saved()).length;
const shot = async (p, name, fullPage = true) => {
  if (!shots) return;
  await p.bringToFront();
  await p.screenshot({ path: join(shots, `${name}.png`), fullPage });
};

/** The same picture in both themes. */
const both = async (p, name) => {
  for (const colorScheme of ['dark', 'light']) {
    await p.emulateMedia({ colorScheme });
    await p.waitForTimeout(300);
    await shot(p, `${name}-${colorScheme}`);
  }
  await p.emulateMedia({ colorScheme: 'dark' });
};

const problems = [];
const watch = (p) =>
  p
    .on('pageerror', (e) => problems.push(e.message))
    .on('console', (m) => {
      if (m.type() === 'error' && p.url().startsWith('chrome-extension')) problems.push(m.text());
    });
ctx.on('page', watch);
ctx.pages().forEach(watch);
try {
  await until('the welcome page opens by itself after install', () => ctx.pages().some((p) => p.url().includes('/options.html')));
  const setup = ctx.pages().find((p) => p.url().includes('/options.html'));
  const base = setup.url().replace(/\/options\.html.*$/, '');

  await (wizard ? checkWizard : platforms ? checkPlatforms : byApp ? checkApp : checkSync)(setup, base);
  // A dropped or refused request is logged by the browser itself. Anything else is ours.
  assert.deepEqual(
    problems.filter((p) => !/Failed to load resource/.test(p)),
    [],
  );
  console.log('All browser checks passed.');
} catch (e) {
  const p = ctx.pages().find((x) => x.url().endsWith('/popup.html'));
  console.log(
    'state when it failed:',
    await p
      ?.evaluate(async () => {
        const c = globalThis.chrome;
        const { state } = await c.storage.local.get('state');
        return JSON.stringify({
          ...state,
          accepted: Object.keys(state?.accepted ?? {}).length,
          questions: 0,
          fetched: 0,
          alarms: await c.alarms.getAll(),
          now: Date.now(),
        });
      })
      .catch(String),
    savedCount(),
    w.log.slice(-6),
  );
  throw e;
} finally {
  await ctx.close();
  server.close();
}

async function checkPlatforms(setup, base) {
  cses.add(501, '1068', now() - 86400 * 5);
  cses.add(502, '1192', now() - 86400 * 4);
  gfg.add('701889', 'missing-number-in-array1416', 'Missing in Array', 'Easy', now() - 86400 * 3);
  // One of a course, which GeeksforGeeks doesn't show. It holds nothing up.
  gfg.add('705555', 'course-only', 'Course Only', 'Easy', now() - 86400 * 6);
  gfg.refuses['course-only'] = { status: 403, body: { error: { code: 403, message: 'Permission Denied.' } } };
  // A retired one: its page redirects to a public copy, and the old submission is listed there.
  gfg.add('878194', 'old-name', 'Old Name', 'Basic', now() - 86400 * 8);
  gfg.copies['old-name'] = { to: 'new-name', keeps: true };
  gfg.add('700001', 'start-here', 'Start Here', 'Basic', now() - 86400 * 7);
  gfg.courses['start-here'] = { batch: 'cpp-basics', track: 'intro' };
  chef.add(10, 'BEAUTY_SUM');
  chef.add(11, 'WORDLE', 'accepted', '/practice/course/strings/STRINGS/problems/WORDLE');
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 384, height: 600 });
  await popup.goto(`${base}/popup.html`);
  await popup.evaluate(
    (token) =>
      globalThis.chrome.storage.local.set({
        config: {
          version: 2,
          setupDone: true,
          token,
          auth: { kind: 'token', login: 'theTyai' },
          repo: 'theTyai/GrindStuck',
          timeZone: 'Asia/Kolkata',
          importSince: 0,
          leetcode: { enabled: false },
          codechef: { enabled: true, handle: 'chef', importSince: 0 },
          cses: { enabled: true, importSince: 0 },
          geeksforgeeks: { enabled: true, handle: 'grinder', importSince: 0 },
          prefs: { readme: true },
        },
      }),
    w.token,
  );
  await popup.reload();
  await popup.click('#sync');
  const has = (code) => () => Object.keys(w.files()).some((f) => f.includes(`/${code}-`));
  await until('CodeChef: older solves, one from a course, are saved', () => has('BEAUTY_SUM')() && has('WORDLE')(), 60);
  await until('the popup is done', async () => (await popup.textContent('[data-site=codechef] .count')) === '2 of 2', 20);
  await until('CSES and GeeksforGeeks: older solves are saved', () => has('1068')() && has('1192')() && has('701889')(), 60);
  await until('and all is well', async () => (await popup.textContent('#status')) === 'Synced', 20);
  assert.match(w.files()['README.md'], /\| \[CSES\]\(cses\) \| 2 \|/);
  const onboarded = (yes) =>
    popup.evaluate(async (onboarded) => {
      const { config } = await globalThis.chrome.storage.local.get('config');
      await globalThis.chrome.storage.local.set({ config: { ...config, onboarded } });
    }, yes);
  await onboarded(false);
  await setup.goto(`${base}/options.html`);
  await setup.reload();
  await until('the import: one problem GeeksforGeeks refuses is named, not red', () => setup.isVisible('[data-step=upload].done'), 10);
  assert.ok(has('878194')(), 'a retired problem is read where its page redirects to');
  assert.match(await setup.textContent('[data-step=upload]'), /6 of 7.*1 problem couldn't be read/);
  assert.equal(await setup.locator('.progress .bad').count(), 0);
  await both(setup, 'import-refused');
  await onboarded(true);
  await setup.reload();
  await until(
    'the dashboard says which one, and what was answered',
    async () => /Course Only.*Permission Denied/.test(await setup.textContent('main')),
    10,
  );
  assert.match(await setup.textContent('details.course'), /\(1\).*Start Here/);
  await setup.click('details.course summary');
  await both(setup, 'dashboard-refused');
  const course = await ctx.newPage();
  await course.goto('https://www.geeksforgeeks.org/batch/cpp-basics/track/intro/problem/start-here');
  await course.evaluate(
    `fetch('https://practiceapi.geeksforgeeks.org/api/latest/problems/start-here/submissions/user/?batch_slug=cpp-basics&track_slug=intro', { mode: 'no-cors' }).then(() => 1)`,
  );
  await until('GeeksforGeeks: opened in its course, that problem is saved too', has('700001'), 60);
  await until('and it is no longer listed', async () => (await setup.locator('details.course').count()) === 0, 20);
  await course.close();
  await both(popup, 'popup-platforms');
  const page = await ctx.newPage();
  await page.goto('https://www.codechef.com/submit');
  await page.evaluate(`submit('FLOW001')`);
  const verdict = Date.now();
  await until('a new solve is saved after its verdict', has('FLOW001'), 60);
  console.log(`    ${Math.round((Date.now() - verdict) / 1000)} seconds after the verdict`);
  const nudges = () => popup.evaluate(async () => (await globalThis.chrome.storage.local.get('nudges')).nudges.codechef.length);
  await until('nothing is left waiting', async () => (await nudges()) === 0);

  // CSES: the browser is sent to the submission's page, which is still being judged.
  cses.add(503, '1068', now(), { status: 'TESTING', result: '--' });
  await page.goto('https://cses.fi/problemset/result/503/');
  await new Promise((r) => setTimeout(r, 9000));
  Object.assign(cses.subs.at(-1), { status: 'READY', result: 'ACCEPTED' });
  await until('CSES: solved again, saved once judged', () => Object.values(w.saved()).includes(503), 60);

  await page.goto('https://www.geeksforgeeks.org/problems/x/1');
  gfg.add('702000', 'reverse-a-string', 'Reverse a String', 'Easy', now());
  await page.evaluate(
    `fetch('https://practiceapiorigin.geeksforgeeks.org/api/latest/problems/submission/submit/result/', { method: 'POST' }).then(() => 1)`,
  );
  await until('GeeksforGeeks: a new solve is saved', has('702000'), 60);

  // The switches. One that was never set up leads to its settings.
  await until('at rest', async () => (await popup.textContent('#status')) === 'Synced', 40);
  await popup.click('#switch-cses');
  await until('CSES is off', async () => popup.isVisible('[data-site=cses].off'));
  cses.log = [];
  await popup.click('#sync');
  await until('synced without it', async () => (await popup.textContent('#status')) === 'Synced', 40);
  await new Promise((r) => setTimeout(r, 1500));
  assert.deepEqual(cses.log, [], 'CSES is not asked while it is off');
  cses.add(504, '1193', now());
  await popup.click('#switch-cses');
  await until('on again: what was solved meanwhile is saved', has('1193'), 40);
  await setup.goto(`${base}/options.html#dashboard`);
  await until('the dashboard lists all three', async () => (await setup.locator('#platforms li').count()) === 3);
  await setup.setViewportSize({ width: 1280, height: 860 });
  await both(setup, 'dashboard-platforms');
  await setup.goto(`${base}/options.html#settings/sync`);
  await setup.uncheck('#readme');
  await until('the summary is taken out of the README', () => w.files()['README.md'] === '# GrindStuck\n', 20);
  await both(setup, 'settings-platforms');

  // Usernames are written in the popup.
  await popup.bringToFront();
  await popup.click('#switch-codeforces');
  await until('Codeforces was never set up: the popup asks for the username', () => popup.isVisible('#handle-codeforces'));
  await popup.fill('#handle-codeforces', 'no spaces');
  await popup.press('#handle-codeforces', 'Enter');
  await until('one that cannot be right is explained', async () => /username/.test(await popup.textContent('.handle-form .bad')));
  await both(popup, 'popup-handle');
  await popup.click('[data-site=geeksforgeeks] .handle');
  await popup.fill('#handle-geeksforgeeks', 'typo');
  await popup.click('.handle-form button');
  await until(
    'another username: its record starts again',
    async () => /Is "typo" the right/.test(await popup.textContent('#platforms')),
    30,
  );
  await popup.click('[data-site=geeksforgeeks] .handle');
  await popup.fill('#handle-geeksforgeeks', 'grinder');
  await popup.click('.handle-form button');
  await until(
    'and the right one again: nothing is lost',
    async () => (await popup.textContent('[data-site=geeksforgeeks] .count')) === '4 of 5',
    30,
  );

  // The theme: the system's until one is picked, then the same everywhere, also after a restart of the page.
  const theme = (p) => p.evaluate('document.documentElement.dataset.theme');
  await popup.emulateMedia({ colorScheme: 'light' });
  await until('the theme follows the system', async () => (await theme(popup)) === 'light', 5);
  await popup.click('#theme');
  assert.equal(await theme(popup), 'dark');
  await until('picked in the popup, the page follows', async () => (await theme(setup)) === 'dark');
  await popup.reload();
  assert.equal(await theme(popup), 'dark');
  await setup.goto(`${base}/options.html#settings/look`);
  await setup.check('#theme-light', { force: true });
  await until('picked in Settings, the popup follows', async () => (await theme(popup)) === 'light');
}

function stepNow(page) {
  return page.textContent('#steps [aria-current]');
}

async function checkApp(setup, base) {
  appEnv.ALLOWED_EXTENSION_IDS = new URL(base).host;
  for (let i = 1; i <= 3; i++) w.subs.push({ id: i, ts: now() - 86400 * (8 - i), slug: `problem-${i}`, status: 'Accepted' });
  await shot(setup, 'app-welcome');
  refuse = true;
  await setup.click('#sign-in');
  await until('a refusal is explained', async () => (await setup.textContent('.problem')).length > 10);
  await until('back on the first step', async () => (await stepNow(setup)) === 'Welcome', 5);
  assert.deepEqual(appCalls, []);
  refuse = false;
  await setup.click('#sign-in');
  await until('one click: signed in, and the repositories are listed', () => setup.isVisible('[data-repo="theTyai/GrindStuck"]'), 40);
  assert.equal(authorize.get('client_id'), GITHUB_APP.clientId);
  assert.equal(await stepNow(setup), 'Setup');
  const auth = async () => (await setup.evaluate('chrome.storage.local.get("config")')).config.auth;
  assert.equal((await auth()).kind, 'app');
  await until(
    'the only repository is picked already',
    async () => (await setup.getAttribute('[data-repo="theTyai/GrindStuck"]', 'aria-pressed')) === 'true',
  );
  await both(setup, 'app-repos');
  // The token runs out during setup.
  await setup.evaluate(
    `chrome.storage.local.get('config').then(({ config }) => chrome.storage.local.set({ config: { ...config, auth: { ...config.auth, expiresAt: 1 } } }))`,
  );
  await setup.click('#platforms-save');
  await until('the token is renewed and the history imported', () => setup.isVisible('.finished'), 60);
  assert.deepEqual(appCalls, ['token', 'refresh']);
  assert.ok((await auth()).expiresAt > now());
  await setup.goto(`${base}/options.html#settings/account`);
  await setup.click('#logout');
  await setup.click('dialog .main');
  await until('logged out, and the token is withdrawn', async () => appCalls.includes('revoke') && setup.isVisible('.field-of-days'));
  assert.equal(await stepNow(setup), 'Welcome');
}

async function checkWizard(setup, base) {
  for (let i = 1; i <= 6; i++) w.subs.push({ id: i, ts: now() - 86400 * (8 - i), slug: `problem-${i}`, status: 'Accepted' });
  w.device.answers = [{ error: 'authorization_pending' }];
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 384, height: 600 });
  await popup.goto(`${base}/popup.html`);
  await until('popup invites to set up', () => popup.isVisible('#welcome'));
  await popup.uncheck('#pick-leetcode', { force: true });
  await popup.check('#pick-leetcode', { force: true });
  await popup.check('#pick-cses', { force: true });
  await both(popup, 'popup-welcome');
  await setup.bringToFront();
  await setup.setViewportSize({ width: 1280, height: 860 });
  await both(setup, '1-welcome');

  // --- Signing in ---
  const github = () => ctx.pages().find((p) => p.url().startsWith('https://github.com/login/device'));
  await setup.click('#sign-in');
  await until('GitHub opens for the code', () => github());
  assert.equal(w.device.clientId, GITHUB_CLIENT_ID);
  await setup.bringToFront();
  assert.equal(await setup.textContent('#code'), 'WDJB-MJHT');
  await shot(setup, '2-code');
  assert.equal(await stepNow(setup), 'GitHub');
  await setup.click('.code-box button:not(.main)');
  await until('cancelled at once, ready to try again', () => setup.isVisible('#sign-in'), 3);
  assert.equal(await stepNow(setup), 'Welcome');
  await github().close();
  w.device.answers = [{ error: 'access_denied' }];
  await setup.click('#sign-in');
  await until('a refusal is explained', async () => (await setup.textContent('.problem')).length > 10, 20);
  await shot(setup, '2-refused');
  await github()?.close();
  w.device.answers = [];
  await setup.bringToFront();
  await setup.click('#sign-in');
  await until('approved: the repositories are listed', () => setup.isVisible('[data-repo="theTyai/GrindStuck"]'), 30);
  assert.equal(await setup.textContent('#who'), 'theTyai');
  assert.equal(await setup.locator('.repos button').count(), 2, 'only repos that can be written to');

  // --- The repo ---
  await setup.fill('#repo-search', 'grind');
  assert.equal(await setup.locator('.repos button').count(), 1);
  await setup.click('[data-repo="theTyai/GrindStuck"]');
  await until('what is in it is said before it is used', async () =>
    /empty|no solutions|fresh|nothing/i.test(await setup.textContent('.about')),
  );
  await setup.click('[role=tab]:nth-child(2)');
  await setup.fill('#repo-name', 'GrindStuck');
  await setup.click('#pane-new .main');
  await until('a name that is taken is explained', async () => /already/.test(await setup.textContent('.narrow > .problem')));
  await setup.fill('#repo-name', 'my-solutions');
  await shot(setup, '3-new');
  await setup.click('#pane-new .main');
  await until('a new repo is made and picked', () => setup.isVisible('[data-repo="theTyai/my-solutions"][aria-pressed=true]'), 20);
  assert.equal(w.repo, 'theTyai/my-solutions');

  // --- Platforms ---
  assert(await setup.isChecked('#on-cses'), 'what was picked in the popup is switched on');
  await setup.uncheck('#on-cses');
  await setup.check('#on-codeforces');
  await setup.click('#platforms-save');
  await until(
    'a missing handle is explained, with the cursor in it',
    async () =>
      /Codeforces handle/.test(await setup.textContent('.platform-form .problem')) &&
      (await setup.evaluate('document.activeElement.id')) === 'cf-handle',
  );
  await both(setup, '4-platforms');
  await setup.fill('#cf-handle', 'grinder');
  await setup.click('.under summary');
  await setup.fill('#cf-key', 'abc');
  await setup.click('#platforms-save');
  await until('half an API key is explained', async () => (await setup.evaluate('document.activeElement.id')) === 'cf-secret');
  await setup.uncheck('#on-codeforces');

  // --- The import, interrupted once ---
  await setup.click('#platforms-save');
  await until('one press saves the repository and the platforms', () => setup.isVisible('.progress'), 20);
  offline = true;
  await until(
    'offline: the import waits and says why',
    async () => /Waiting for a connection|Can't reach/.test(await setup.textContent('main')),
    30,
  );
  await shot(setup, '4-offline');
  offline = false;
  await setup.click('.narrow .main');
  await until('six solutions are being imported', () => savedCount() >= 1, 60);
  await both(setup, '4-import');
  await until('all imported, the website too: finished by itself', () => setup.isVisible('.finished'), 60);
  assert.equal(savedCount(), 6);
  await shot(setup, '5-done');
  const files = w.files();
  assert.match(files['site/package.json'], /solvecommit-site/);
  assert.equal(JSON.parse(files['solvecommit.json']).github, 'theTyai', 'the website belongs to who signed in');
  assert.match(files['site/DEPLOY.md'], /theTyai\/my-solutions/);
  const added = Object.keys(files).filter((p) => !/^(README\.md$|solvecommit\.json$|leetcode\/|site\/)/.test(p));
  assert.deepEqual(added, [], 'nothing else is added to the repo');
  assert.match(files['README.md'], /\| \[LeetCode\]\(leetcode\) \| 6 \|/, 'the README has the summary');
  const commits = w.history().length;

  // --- Deploying ---
  await popup.bringToFront();
  await until('the popup offers to deploy', () => popup.isVisible('#deploy'));
  await shot(popup, 'popup-ok', false);
  await setup.bringToFront();
  await setup.click('#deploy');
  await until('the deploy guide opens', () => setup.isVisible('.checklist'));
  await setup.check('#step-import');
  await setup.check('#step-root');
  await until('the checklist counts', async () => /2 of 5/.test(await setup.textContent('.count')));
  await setup.fill('#site-url', 'nope');
  await setup.click('#address-form button');
  await until('a wrong address is explained', async () => /full address/.test(await setup.textContent('#address-form .problem')));
  await setup.fill('#site-url', 'my-solutions.vercel.app');
  await setup.click('#address-form button');
  await until('address saved, step ticked', () => setup.isChecked('#step-address'));
  await shot(setup, '6-deploy');
  await setup.reload();
  assert(await setup.isChecked('#step-root'), 'the checklist is remembered');

  // --- The dashboard ---
  w.deployed = 'success';
  await setup.click('#nav a[href="#dashboard"]');
  await until('the dashboard says Synced', async () => (await setup.textContent('.status')) === 'Synced');
  await until('and how the website is doing', async () => /my-solutions\.vercel\.app/.test(await setup.textContent('#portfolio')));
  await until('with the last deployment', async () => /ago|just now/.test(await setup.textContent('#portfolio')));
  assert.equal(await setup.locator('#latest li a').count(), 6);
  assert.equal(await setup.getAttribute('#open-repo', 'href'), 'https://github.com/theTyai/my-solutions');
  await both(setup, '7-dashboard');
  const page = await ctx.newPage();
  await page.goto('https://leetcode.com/problems/two-sum/');
  const id = nextId;
  await page.evaluate(`submit('two-sum')`);
  await until('a new solve is saved', arrived(id), 45);
  await until('and shows up on the dashboard', async () => /Two Sum/.test(await setup.textContent('#latest')), 10);
  assert.equal(w.history().length, commits + 1, 'one commit for it');
  await page.close();

  // --- Settings ---
  await setup.bringToFront();
  await setup.click('#nav a[href="#settings"]');
  await until('settings open', () => setup.isVisible('#s-account'));
  await shot(setup, '8-settings');
  await setup.uncheck('#auto');
  await until(
    'automatic sync is off',
    async () => (await setup.evaluate('chrome.storage.local.get("config")')).config.prefs.auto === false,
  );
  await setup.check('#auto');
  await setup.click('#edit-profile');
  await until(
    'the profile form shows what is in the repo',
    async () => (await setup.inputValue('#profile-github').catch(() => '')) === 'theTyai',
  );
  await setup.fill('#profile-name', 'Ada Lovelace');
  await setup.fill('#profile-website', 'nope');
  await setup.click('#profile-save');
  await until(
    'a wrong address is explained, with the cursor in it',
    async () => (await setup.evaluate('document.activeElement.id')) === 'profile-website',
  );
  await setup.fill('#profile-website', 'ada.dev');
  await setup.click('#profile-save');
  await until('profile saved', () => /Ada Lovelace/.test(w.files()['solvecommit.json']));
  w.outsideCommit('site/src/styles.css', 'mine');
  await setup.click('#site-update');
  await until('a changed website file: asked first', () => setup.isVisible('#site-replace'));
  assert.equal(await setup.textContent('.paths'), 'site/src/styles.css');
  await shot(setup, '8-site-ask');
  await setup.click('#site-keep');
  assert.equal(w.files()['site/src/styles.css'], 'mine');
  await setup.click('#site-update');
  await setup.click('#site-replace');
  await until('replaced once agreed', () => w.files()['site/src/styles.css'] !== 'mine');

  // --- Another repo: everything goes there, and the old one stays as it is ---
  const old = w.repo;
  const before = w.main;
  await setup.click('#change-repo');
  await setup.click('#s-repo [role=tab]:nth-child(2)');
  await setup.fill('#repo-name', 'second');
  await setup.click('#pane-new .main');
  await until('switching asks first', () => setup.isVisible('dialog'));
  await shot(setup, '8-switch');
  await setup.click('dialog .main, dialog button:first-of-type');
  await until('the history is imported into the new repo', () => w.repo === 'theTyai/second' && savedCount() === 7, 90);
  await until('and the website', () => Boolean(w.files()['site/package.json']), 30);
  assert.deepEqual([w.kept.repo, w.kept.main], [old, before], 'the old repo is untouched');
  await until(
    'the dashboard or the last screen follows',
    async () => (await setup.isVisible('.finished')) || setup.isVisible('.dashboard'),
    20,
  );

  await setup.setViewportSize({ width: 390, height: 800 });
  for (const route of ['dashboard', 'settings', 'deploy', 'help', 'done']) {
    await setup.goto(`${base}/options.html#${route}`);
    await setup.waitForTimeout(400);
    assert(await setup.evaluate('document.documentElement.scrollWidth <= innerWidth'), `no sideways scrolling: ${route}`);
    await shot(setup, `phone-${route}`);
  }

  // --- Stopping in the middle ---
  await setup.setViewportSize({ width: 1280, height: 860 });
  await setup.goto(`${base}/options.html#settings/account`);
  for (let i = 11; i <= 22; i++) w.subs.push({ id: i, ts: now(), slug: `problem-${i}`, status: 'Accepted' });
  const read = w.leetDetails;
  await popup.click('#sync');
  await until('a sync with twelve new solves is under way', () => w.leetDetails >= read + 2);
  await setup.click('#disconnect');
  await until('disconnecting asks first', () => setup.isVisible('dialog'));
  await setup.click('dialog .main, dialog button:first-of-type');
  await until('disconnected', async () => !(await setup.evaluate('chrome.storage.local.get("config")')).config.token);
  await new Promise((r) => setTimeout(r, 1500));
  const requests = w.log.length;
  const pushed = savedCount();
  assert(pushed < 7 + 12, 'stopped before the end');
  await new Promise((r) => setTimeout(r, 12_000));
  assert.equal(w.log.length, requests, 'no request after disconnecting');
  console.log('ok  disconnecting stops a running sync');
  await until('the popup says so', () => popup.isVisible('#welcome'));
  assert(!JSON.stringify(await setup.evaluate('chrome.storage.local.get()')).includes(w.token), 'the token is gone from storage');
  await shot(setup, '9-disconnected');

  await setup.click('#sign-in');
  await until('signing in again: settings kept, the rest is pushed', () => savedCount() === 19, 90);
  await setup.goto(`${base}/options.html#settings/account`);
  await setup.click('#logout');
  await setup.click('dialog .main, dialog button:first-of-type');
  await until('logged out: the first screen', async () => (await setup.isVisible('.field-of-days')) && setup.isVisible('#sign-in'), 20);
  await new Promise((r) => setTimeout(r, 1500));
  const { config } = await setup.evaluate('chrome.storage.local.get()');
  assert(!config?.token && !config?.repo, 'nothing is left on this computer');
}

async function checkSync(setup, base) {
  // Older history: 17 problems, most solved more than once. Only the latest of each is kept.
  for (let i = 1; i <= 40; i++)
    w.subs.push({
      id: i,
      ts: now() - 86400 * (42 - i),
      slug: `problem-${(i % 17) + 1}`,
      status: i % 5 ? 'Accepted' : 'Wrong Answer',
      lang: i % 4 === 3 ? 'postgresql' : 'cpp',
    });
  const older = new Set(w.subs.filter((s) => s.status === 'Accepted').map((s) => s.slug)).size;

  // Someone who used 1.3 with a token, and chose not to import what is older.
  await setup.evaluate(
    async ([token, since]) => {
      await globalThis.chrome.storage.local.set({
        config: {
          version: 2,
          setupDone: true,
          token,
          auth: { kind: 'token', login: 'theTyai' },
          repo: 'theTyai/GrindStuck',
          timeZone: 'Asia/Kolkata',
          importSince: since,
          leetcode: { enabled: true },
        },
      });
    },
    [w.token, now()],
  );
  await setup.reload();
  await until('settings of 1.3: straight to the dashboard', () => setup.isVisible('.dashboard'));
  await setup.click('#sync');
  await until(
    'older solves are found and offered, not pushed',
    async () => (await setup.textContent('#platforms')).includes(`Import ${older} older problems`) && !savedCount(),
    30,
  );
  assert.equal(
    Object.keys(w.files()).some((p) => p.startsWith('site/')),
    false,
    'the website is not added unasked',
  );
  await shot(setup, 'dashboard-1.3');

  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 384, height: 600 });
  await popup.goto(`${base}/popup.html`);
  await shot(popup, 'popup-before', false);

  const page = await ctx.newPage();
  await page.goto('https://leetcode.com/problems/two-sum/');
  let id = nextId;
  void page.evaluate(`submit('two-sum')`).catch(() => {});
  await until('submission reached LeetCode', () => nextId > id);
  await page.close();
  await until('tab closed straight after Submit: still pushed', arrived(id), 45);

  const second = await ctx.newPage();
  await second.goto('https://leetcode.com/problems/two-sum/');
  await second.evaluate(`history.pushState({}, '', '/problems/house-robber/')`);
  id = nextId;
  await second.evaluate(`submit('house-robber')`);
  await until('next problem opened without a reload: pushed', arrived(id), 45);

  const contestId = nextId;
  await second.evaluate(`submit('valid-arrangement-of-pairs', '/contest/api/weekly-contest-999/problems/')`);
  await until(
    'contest solve is held, and the popup says so',
    async () => /1 problem held until the contest ends/.test((await popup.textContent('#platforms')) ?? ''),
    45,
  );
  assert(!arrived(contestId)());

  offline = true;
  id = nextId;
  await second.evaluate(`submit('min-cost-climbing-stairs')`);
  await until('offline: the popup explains', async () => /Can't reach/.test((await popup.textContent('#platforms')) ?? ''), 45);
  await shot(popup, 'popup-offline', false);
  offline = false;
  await popup.click('#sync');
  await until('back online: pushed', arrived(id), 30);

  await popup.click('.import');
  await until('import started', () => savedCount() >= 3 + 3, 40);
  await shot(popup, 'popup-importing', false);
  const cdp = await ctx.newCDPSession(popup);
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.stopAllWorkers');
  const frozen = savedCount();
  await until('extension killed mid-import: finishes on its own', () => savedCount() === older + 3, 140);
  assert(frozen < older + 3);

  // Every commit names its problems, one line each: "746. Min Cost Climbing Stairs [C++]".
  const named = w
    .history()
    .slice(1)
    .map((c) => c.message.match(/^\d+\. .+ \[.+\]$/gm) ?? []);
  assert(
    named.every((n) => n.length >= 1 && n.length <= 5),
    'at most 5 problems per commit',
  );
  assert.equal(named.flat().length, older + 3, 'every problem committed once');
  assert.equal(new Set(named.flat()).size, older + 3, 'none doubled');
  for (const title of ['1. Two Sum', '198. House Robber', '746. Min Cost'])
    assert(
      named.some((n) => n.length === 1 && n[0].startsWith(title)),
      `${title}: a new solve has its own commit`,
    );
  console.log('ok  new solves have their own commit, older ones at most 5 per commit, none doubled');
  await until(
    'popup counts problems on both sides',
    async () => (await popup.textContent('.count')) === `${older + 3} of ${older + 4}` && !(await popup.isDisabled('#sync')),
  );
  assert(!(await popup.isVisible('#site')), 'no site link without an address');
  await shot(popup, 'popup-done', false);

  // Settings and history as 1.1 stored them, then a restart of the extension.
  await popup.evaluate(async (good) => {
    const { config } = await globalThis.chrome.storage.local.get('config');
    const { repo, timeZone, importSince, username } = config;
    await globalThis.chrome.storage.local.set({ config: { repo, token: good, timeZone, importSince, username } });
  }, w.token);
  await popup.reload();
  await until(
    '1.1 settings: no setup again, still syncing',
    async () => (await popup.isVisible('#sync')) && !(await popup.isVisible('#welcome')),
  );
  id = nextId;
  await second.evaluate(`submit('duplicate-emails')`);
  await until('1.1 settings: the next solve is pushed', arrived(id), 45);

  w.token = 'github_pat_new';
  await popup.click('#sync');
  await until(
    'token expired: the popup offers to reconnect',
    async () => (await popup.textContent('#platforms')).includes('Sign in again'),
    30,
  );
  await shot(popup, 'popup-expired', false);
  await setup.bringToFront();
  await until('the page says that the sign-in ended', async () => /again/.test((await setup.textContent('h1')) ?? ''), 20);
  await shot(setup, 'ended');
  w.device.answers = [];
  await setup.click('#sign-in');
  await until('signed in again: back on the dashboard', () => setup.isVisible('.dashboard'), 30);
  await until(
    'reconnected: syncing again, nothing lost',
    async () =>
      !(await popup.textContent('#platforms')).includes('Sign in again') &&
      (await popup.textContent('.count')) === `${older + 4} of ${older + 5}`,
    45,
  );
}
