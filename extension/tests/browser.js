/**
 * Runs the built extension in a real Chromium against the simulated LeetCode and GitHub.
 * `sync` (a token, syncing, being stopped, updating from 1.1) or `wizard` (Connect GitHub, your site's address),
 * or `codechef` (a submission there, saved as soon as its verdict is in) as the argument.
 * CHROME is the browser to use: Chromium or Edge, because Google Chrome no longer loads extensions this way. SHOTS is a folder for screenshots.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { GITHUB_CLIENT_ID } from '../lib/config';
import { CodeChefStandIn } from './chef';
import { World } from './world';

const dir = mkdtempSync(join(tmpdir(), 'grindstuck-'));
const shots = process.env.SHOTS;
const wizard = process.argv.includes('wizard');
const codechef = process.argv.includes('codechef');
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
const judging = new Map();
const chef = new CodeChefStandIn(() => now());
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
      if (req.method === 'OPTIONS') return json({});
      let m;
      if (url.startsWith('https://www.codechef.com/')) return chefAnswer(req, res, url, Buffer.concat(chunks).toString(), json);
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
if (wizard || codechef) {
  // No one is there to answer the browser's access question.
  const manifest = JSON.parse(readFileSync(join(extension, 'manifest.json'), 'utf8'));
  manifest.host_permissions.push('https://github.com/*', 'https://www.codechef.com/*');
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
    `--host-resolver-rules=MAP leetcode.com:443 127.0.0.1:${port}, MAP api.github.com:443 127.0.0.1:${port}, MAP github.com:443 127.0.0.1:${port}, MAP www.codechef.com:443 127.0.0.1:${port}`,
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
  await until('setup page opens by itself after install', () => ctx.pages().some((p) => p.url().endsWith('/setup.html')));
  const setup = ctx.pages().find((p) => p.url().endsWith('/setup.html'));
  const base = setup.url().replace(/\/setup\.html$/, '');

  await (wizard ? checkWizard : codechef ? checkCodeChef : checkSync)(setup, base);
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

async function checkCodeChef(setup, base) {
  chef.add(10, 'BEAUTY_SUM');
  chef.add(11, 'WORDLE', 'accepted', '/practice/course/strings/STRINGS/problems/WORDLE');
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 360, height: 560 });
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
        },
      }),
    w.token,
  );
  await popup.reload();
  await popup.click('#sync');
  const has = (code) => () => Object.keys(w.files()).some((f) => f.startsWith(`codechef/${code}-`));
  await until('older solves, one from a course, are saved', () => has('BEAUTY_SUM')() && has('WORDLE')(), 60);
  await until('the popup is done', async () => (await popup.textContent('.count')) === '2 of 2', 20);
  assert.ok(!(await popup.textContent('#platforms')).includes('experimental'));
  await shot(popup, 'popup-codechef', false);
  const page = await ctx.newPage();
  await page.goto('https://www.codechef.com/submit');
  await page.evaluate(`submit('FLOW001')`);
  const verdict = Date.now();
  await until('a new solve is saved after its verdict', has('FLOW001'), 60);
  console.log(`    ${Math.round((Date.now() - verdict) / 1000)} seconds after the verdict`);
  const nudges = () => popup.evaluate(async () => (await globalThis.chrome.storage.local.get('nudges')).nudges.length);
  await until('nothing is left waiting', async () => (await nudges()) === 0);
}

async function checkWizard(setup, base) {
  for (let i = 1; i <= 6; i++) w.subs.push({ id: i, ts: now() - 86400 * (8 - i), slug: `problem-${i}`, status: 'Accepted' });
  w.device.answers = [{ error: 'authorization_pending' }];
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 360, height: 560 });
  await popup.goto(`${base}/popup.html`);
  await until('popup invites to set up', () => popup.isVisible('#welcome'));
  await shot(popup, 'popup-welcome', false);
  await setup.bringToFront();
  await shot(setup, 'wizard-1');
  await setup.click('#sign-in-button');
  await until('the code is shown', async () => (await setup.textContent('#code')) === 'WDJB-MJHT');
  await shot(setup, 'wizard-1-code');
  assert.equal(w.device.clientId, GITHUB_CLIENT_ID);
  await setup.click('#code-cancel');
  await until('cancelled at once, ready to try again', () => setup.isEnabled('#sign-in-button'), 2);
  await setup.click('#sign-in-button');
  await until('a new code is shown', async () => (await setup.textContent('#code')) === 'WDJB-MJHT');
  const tab = ctx.waitForEvent('page');
  await setup.click('#code-open');
  await until('GitHub opens', async () => (await tab).url().startsWith('https://github.com/login/device'));
  await (await tab).close();
  w.device.answers = [];
  await until('approved: connected, and the repo step opens', () => setup.isVisible('#pick-form'), 30);
  await until('repos are suggested', async () => (await setup.locator('#repo-list option').count()) === 1);
  await shot(setup, 'wizard-2');

  await setup.fill('#repo-pick', 'theTyai/GrindStuck');
  await setup.click('#pick-form button');
  await until('the platforms step opens', () => setup.isVisible('#platforms-form'));
  await setup.check('#on-codeforces');
  await setup.click('#platforms-button');
  await until(
    'a missing handle is explained, with the cursor in it',
    async () =>
      /Codeforces handle/.test(await setup.textContent('#platforms .problem')) &&
      (await setup.evaluate('document.activeElement.id')) === 'cf-handle',
  );
  await shot(setup, 'wizard-4');
  await setup.uncheck('#on-codeforces');
  await setup.click('#platforms-button');
  await until('six older solves are offered', async () => (await setup.textContent('#history-rows')).includes('Import 6 problems'), 30);
  await shot(setup, 'wizard-5');
  await setup.click('#history-rows button');
  await until('imported', () => savedCount() === 6, 60);
  await until('all four steps done', async () => (await setup.textContent('#progress-text')) === '4 of 4 steps done', 20);
  await shot(setup, 'wizard-done');
  assert(
    Object.keys(w.files()).every((p) => !p.startsWith('site')),
    'the site is not added unasked',
  );
  await setup.click('#profile .head');
  await until('the profile form is filled in from what is known', async () => (await setup.inputValue('#profile-leetcode')) === w.user);
  assert.equal(await setup.inputValue('#profile-github'), 'theTyai');
  assert(!w.files()['solvecommit.json'], 'nothing is saved unasked');
  await setup.fill('#profile-name', 'Ada Lovelace');
  await setup.fill('#profile-bio', 'Solving one problem a day.');
  await setup.fill('#profile-website', 'nope');
  await setup.click('#profile-save');
  await until(
    'a wrong address is explained, with the cursor in it',
    async () => (await setup.evaluate('document.activeElement.id')) === 'profile-website',
  );
  await setup.fill('#profile-website', 'ada.dev');
  await setup.click('#profile-save');
  await until('profile saved', async () => /^Saved/.test(await setup.textContent('#profile-result')));
  assert.deepEqual(JSON.parse(w.files()['solvecommit.json']), {
    name: 'Ada Lovelace',
    bio: 'Solving one problem a day.',
    leetcode: w.user,
    github: 'theTyai',
    website: 'https://ada.dev/',
  });
  await shot(setup, 'profile-saved');
  w.outsideCommit('site/package.json', 'mine');
  await setup.click('#site .head');
  await setup.click('#site-add');
  await until('a site folder that is already there: asked first', () => setup.isVisible('#site-ask'));
  assert.equal(await setup.textContent('#site-files'), 'site/package.json');
  assert.equal(w.files()['site/package.json'], 'mine');
  await shot(setup, 'site-ask');
  await setup.click('#site-replace');
  await until('site added, and the Vercel steps are shown', () => setup.isVisible('#site-deploy'));
  assert.match(w.files()['site/package.json'], /solvecommit-site/);
  await shot(setup, 'site-added');
  await setup.fill('#site-url', 'nope');
  await setup.click('#site-form button');
  await until('a wrong site address is explained', async () => /full address/.test(await setup.textContent('#site .problem')));
  await setup.fill('#site-url', 'grind-stuck.vercel.app');
  await setup.click('#site-form button');
  await until('site address saved', async () => (await setup.textContent('#site .state')) === 'grind-stuck.vercel.app');
  const added = Object.keys(w.files()).filter((p) => !/^(README\.md$|solvecommit\.json$|0747-|leetcode\/|site\/)/.test(p));
  assert.deepEqual(added, [], 'only solutions are added to the repo');
  await popup.bringToFront();
  assert.equal(await popup.getAttribute('#site', 'href'), 'https://grind-stuck.vercel.app/');
  await shot(popup, 'popup-ok', false);
  await setup.bringToFront();
  await setup.setViewportSize({ width: 390, height: 800 });
  assert(await setup.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'no sideways scrolling on a narrow window');
  for (let i = 11; i <= 22; i++) w.subs.push({ id: i, ts: now(), slug: `problem-${i}`, status: 'Accepted' });
  const read = w.leetDetails;
  await setup.click('#connect .head');
  await popup.click('#sync');
  await until('a sync with twelve new solves is under way', () => w.leetDetails >= read + 2);
  await setup.click('#disconnect');
  await new Promise((r) => setTimeout(r, 1500));
  const requests = w.log.length;
  // Solves are pushed one by one as they are read, so the first may have arrived before the click.
  const pushed = savedCount();
  assert(pushed < 6 + 12, 'stopped before the end');
  await new Promise((r) => setTimeout(r, 12_000));
  assert.equal(w.log.length, requests, 'no request after disconnecting');
  assert.equal(savedCount(), pushed, 'nothing pushed after disconnecting');
  console.log('ok  disconnecting stops a running sync');
  await until('disconnected: the popup says so', () => popup.isVisible('#welcome'));
  assert(!JSON.stringify(await setup.evaluate('chrome.storage.local.get()')).includes(w.token), 'the token is gone from storage');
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

  // What 1.1 left behind is read as it is, and setup counts as done.
  await setup.click('#advanced summary');
  const token = '#token-form button';
  await setup.fill('#token', 'github_pat_wrong');
  await shot(setup, 'setup-token');
  await setup.click(token);
  await until('a wrong token is explained', async () => /no longer accepts/.test((await setup.textContent('#connect .problem')) ?? ''));
  await setup.fill('#token', w.token);
  await setup.click(token);
  await until('connected: the repo step opens', () => setup.isVisible('#pick-form'));
  await setup.fill('#repo-pick', 'https://github.com/theTyai/GrindStuck.git');
  await setup.click('#pick-form button');
  await until('repo chosen: the platforms step opens', () => setup.isVisible('#platforms-form'));
  assert.equal(savedCount(), 0);
  await setup.selectOption('#zone', { label: 'Asia/Kolkata' }).catch(() => setup.selectOption('#zone', { label: 'Asia/Calcutta' }));
  await setup.click('#platforms-button');
  await until(
    'setup finds older solves without pushing them',
    async () => (await setup.textContent('#history-rows')).includes(`Import ${older} problems`) && !savedCount(),
  );
  await shot(setup, 'setup-history');

  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 360, height: 560 });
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
    async () => (await popup.textContent('#platforms')).includes('Reconnect GitHub'),
    30,
  );
  await shot(popup, 'popup-expired', false);
  await setup.bringToFront();
  await setup.reload();
  await until('the setup page opens on step 1', () => setup.isVisible('#sign-in-button'));
  if (!(await setup.isVisible('#token'))) await setup.click('#advanced summary');
  await setup.fill('#token', w.token);
  await setup.click(token);
  await until(
    'reconnected: syncing again, nothing lost',
    async () =>
      !(await popup.textContent('#platforms')).includes('Reconnect') &&
      (await popup.textContent('.count')) === `${older + 4} of ${older + 5}`,
    45,
  );
}
