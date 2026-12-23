import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { changelog } from '../lib/changelog';
import { canSignIn, GITHUB_SCOPES } from '../lib/config';
import { requestCode, waitForToken } from '../lib/device';
import { GitHub } from '../lib/github';
import { migrateConfig } from '../lib/migrate';
import { cleanProfile, loadProfile, saveProfile } from '../lib/profile';
import { listRepos, openRepo, parseRepo, parseSiteUrl } from '../lib/repos';
import { addSite, SITE_FILES } from '../lib/site';
import { emptyState } from '../lib/state';
import { strings, text } from '../lib/strings';
import { latestPushes, overall, platformView } from '../lib/views';
import { World } from './world';

let w, hub, clock, slept;
const now = () => clock;
const sleep = async (ms) => {
  slept.push(ms);
  clock += ms / 1000;
};
beforeEach(() => {
  w = new World();
  clock = 1_800_000_000;
  slept = [];
  hub = new GitHub(w.fetch, now, w.repo, w.token, 'oauth');
});

describe('Connect GitHub (device flow)', () => {
  const code = () => requestCode(w.fetch, now, 'client');

  it('asks for a code with the client id and the one scope it needs', async () => {
    expect(await code()).toEqual({
      userCode: 'WDJB-MJHT',
      url: 'https://github.com/login/device',
      deviceCode: 'dev',
      interval: 5,
      expiresAt: clock + 900,
    });
    expect(w.device).toMatchObject({ clientId: 'client', scope: GITHUB_SCOPES });
    expect(GITHUB_SCOPES).toBe('public_repo');
  });

  it('waits while approval is pending, and slows down when told to', async () => {
    w.device.answers = [
      { error: 'authorization_pending' },
      { error: 'slow_down', interval: 10 },
      { error: 'authorization_pending' },
      { access_token: 'gho_x', scope: 'public_repo' },
    ];
    expect(await waitForToken(w.fetch, now, sleep, await code())).toEqual({ token: 'gho_x', scopes: ['public_repo'] });
    expect(slept).toEqual([5000, 5000, 10000, 10000]);
  });

  it('survives a dropped connection while waiting', async () => {
    const c = await code();
    let drops = 2;
    w.intercept = () => {
      if (drops-- > 0) throw new Error('offline');
    };
    expect((await waitForToken(w.fetch, now, sleep, c)).token).toBe(w.token);
  });

  it('explains a refusal, an expired code and a broken app', async () => {
    const c = await code();
    w.device.answers = [{ error: 'access_denied' }];
    await expect(waitForToken(w.fetch, now, sleep, c)).rejects.toThrow(strings.signIn.denied);
    w.device.answers = [{ error: 'expired_token' }];
    await expect(waitForToken(w.fetch, now, sleep, c)).rejects.toThrow(strings.signIn.expired);
    w.device.answers = [{ error: 'device_flow_disabled' }];
    await expect(waitForToken(w.fetch, now, sleep, c)).rejects.toThrow(strings.signIn.unavailable);
    w.intercept = () => ({ status: 404, body: { error: 'Not Found' } });
    await expect(code()).rejects.toThrow(strings.signIn.unavailable);
  });

  it('stops asking once the code has run out, or the person cancels', async () => {
    const c = await code();
    w.device.answers = [{ error: 'authorization_pending' }];
    await expect(waitForToken(w.fetch, now, sleep, c)).rejects.toThrow(strings.signIn.expired);
    expect(w.device.asked).toBe(180);
    const stop = new AbortController();
    stop.abort();
    await expect(waitForToken(w.fetch, now, sleep, { ...c, expiresAt: clock + 900 }, { signal: stop.signal })).rejects.toMatchObject({
      kind: 'cancelled',
    });
    expect(w.device.asked).toBe(180);
  });

  it('never sends people anywhere but GitHub', async () => {
    w.intercept = () => ({ status: 200, body: { device_code: 'd', user_code: 'A', verification_uri: 'https://evil.example/' } });
    expect((await code()).url).toBe('https://github.com/login/device');
  });

  it('is hidden until the client id is filled in', () => {
    expect(canSignIn('REPLACE_WITH_OAUTH_CLIENT_ID')).toBe(false);
    expect(canSignIn('Ov23liAbCdEf')).toBe(true);
  });

  it('explains a revoked sign-in differently from an expired token', async () => {
    const old = (kind) => new GitHub(w.fetch, now, w.repo, 'revoked', kind).me();
    await expect(old('oauth')).rejects.toMatchObject({ kind: 'github-auth', message: strings.github.signInEnded });
    await expect(old('token')).rejects.toMatchObject({ kind: 'github-auth', message: strings.github.tokenEnded });
  });
});

describe('the repo', () => {
  it('lists only repos that can be written to', async () => {
    expect(await listRepos(hub)).toEqual(['theTyai/GrindStuck']);
  });

  it('starts an empty repo with a README', async () => {
    w.empty = true;
    await openRepo(hub);
    expect(w.log).toContain('PUT api.github.com/repos/theTyai/GrindStuck/contents/README.md');
  });

  it('reads a repo from a name or an address', () => {
    expect(parseRepo(' https://github.com/me/my.repo.git/ ')).toBe('me/my.repo');
    expect(parseRepo('me/repo')).toBe('me/repo');
    expect(parseRepo('repo')).toBeNull();
    expect(parseRepo('https://example.com/me/repo')).toBeNull();
  });
});

describe('adding the portfolio site', () => {
  beforeEach(() => {
    w.repo = 'me/solutions';
    hub = new GitHub(w.fetch, now, w.repo, w.token, 'oauth');
  });
  const app = Object.keys(SITE_FILES);

  it('adds it in one commit, exactly as it is in the extension, with its license and a guide, and nothing else', async () => {
    const before = w.files();
    expect(await addSite(hub)).toEqual({ state: 'added' });
    const { ...after } = w.files();
    for (const p of app) expect(after[p]).toBe(SITE_FILES[p]);
    expect(app).toEqual(
      expect.arrayContaining(['site/LICENSE', 'site/package.json', 'site/index.html', 'site/src/App.jsx', 'site/vercel.json']),
    );
    expect(app.filter((p) => /node_modules|dist|public/.test(p))).toEqual([]);
    expect(after['site/DEPLOY.md']).toContain('import `me/solutions`');
    expect(Object.keys(after).sort()).toEqual([...Object.keys(before), ...app, 'site/DEPLOY.md'].sort());
    for (const p of Object.keys(before)) expect(after[p]).toBe(before[p]);
    expect(w.history()).toHaveLength(2);
    expect(w.history().at(-1)).toMatchObject({ message: strings.site.commit, author: { name: 'theTyai' } });
  });

  it('does nothing when that version is there already', async () => {
    await addSite(hub);
    w.outsideCommit('leetcode/0001-two-sum/meta.json', '{}');
    const { main } = w;
    expect(await addSite(hub)).toEqual({ state: 'same' });
    expect(w.main).toBe(main);
  });

  it('is named SolveCommit everywhere, and is safe to pack on any computer', () => {
    const all = Object.values(SITE_FILES).join('\n');
    expect(all).not.toMatch(/grind.?(stuck|sync)/i);
    expect(all).not.toContain('\r');
    expect(SITE_FILES['site/index.html']).toContain('<title>SolveCommit</title>');
  });

  it('updates a site that was added by an older version, once the person agrees', async () => {
    for (const p of app) w.outsideCommit(p, p === 'site/src/App.jsx' ? 'GrindStuck' : SITE_FILES[p]);
    const answer = await addSite(hub);
    expect(answer).toMatchObject({ state: 'ask', replace: ['site/src/App.jsx'], add: 1 });
    await addSite(hub, answer.seen);
    expect(w.files()['site/src/App.jsx']).toBe(SITE_FILES['site/src/App.jsx']);
    expect(await addSite(hub)).toEqual({ state: 'same' });
  });

  it('asks before replacing anything, then replaces only those files', async () => {
    w.outsideCommit('site/package.json', 'mine');
    w.outsideCommit('site/my-page.html', 'mine too');
    const { main } = w;
    const answer = await addSite(hub);
    expect(answer).toMatchObject({ state: 'ask', replace: ['site/package.json'], add: app.length });
    expect(w.main).toBe(main);
    expect(await addSite(hub, answer.seen)).toMatchObject({ state: 'added' });
    expect(w.files()['site/package.json']).toBe(SITE_FILES['site/package.json']);
    expect(w.files()['site/my-page.html']).toBe('mine too');
  });

  it('asks again when a file changed after it was shown', async () => {
    w.outsideCommit('site/package.json', 'mine');
    const { seen } = await addSite(hub);
    w.outsideCommit('site/package.json', 'mine, newer');
    expect(await addSite(hub, seen)).toMatchObject({ state: 'ask' });
    expect(w.files()['site/package.json']).toBe('mine, newer');
  });

  it('keeps a solution that was pushed in the meantime', async () => {
    let once = true;
    w.intercept = (method) => {
      if (method === 'PATCH' && once) {
        once = false;
        w.outsideCommit('leetcode/0001-two-sum/solution.cpp', 'new');
      }
    };
    await addSite(hub);
    expect(w.files()).toMatchObject({
      'leetcode/0001-two-sum/solution.cpp': 'new',
      'site/package.json': SITE_FILES['site/package.json'],
    });
  });

  it('writes nothing when the repo is read-only', async () => {
    const { main } = w;
    w.canWrite = false;
    await expect(addSite(hub)).rejects.toMatchObject({ kind: 'repo' });
    expect(w.main).toBe(main);
  });
});

describe('the profile', () => {
  beforeEach(() => {
    hub = new GitHub(w.fetch, now, w.repo, w.token, 'oauth');
  });

  it('takes usernames or the address of a profile, and leaves empty fields out', () => {
    expect(
      cleanProfile({
        name: '  Ada   Lovelace ',
        bio: '',
        leetcode: 'https://leetcode.com/u/ada_l/',
        codeforces: 'codeforces.com/profile/ada.l',
        codechef: 'https://www.codechef.com/users/ada',
        github: 'https://github.com/ada?tab=repositories',
        x: '@ada',
        linkedin: 'linkedin.com/in/ada?utm_source=share',
        website: 'ada.dev',
      }),
    ).toEqual({
      name: 'Ada Lovelace',
      leetcode: 'ada_l',
      codeforces: 'ada.l',
      codechef: 'ada',
      github: 'ada',
      linkedin: 'https://linkedin.com/in/ada',
      x: 'ada',
      website: 'https://ada.dev/',
    });
  });

  it('says which field is wrong', () => {
    const wrong = {
      leetcode: 'a b',
      codeforces: 'https://evil.com/x',
      github: '-x',
      linkedin: 'https://notlinkedin.com/in/x',
      website: 'javascript:alert(1)',
      avatar: 'http://x.y/z.png',
    };
    for (const [field, value] of Object.entries(wrong)) {
      let error;
      try {
        cleanProfile({ [field]: value });
      } catch (e) {
        error = e;
      }
      expect(error).toMatchObject({ name: field, message: strings.profile.bad[field] });
    }
  });

  it('saves in one commit, only when something changed, and keeps what was added by hand', async () => {
    const before = w.files();
    expect(await loadProfile(hub)).toBeNull();
    expect(await saveProfile(hub, { name: 'Ada', x: 'ada' })).toBe(true);
    expect(w.files()).toEqual({ ...before, 'solvecommit.json': '{\n  "name": "Ada",\n  "x": "ada"\n}\n' });
    expect(w.history().at(-1).message).toBe('Update my profile');
    const { main } = w;
    expect(await saveProfile(hub, { name: 'Ada', x: 'ada' })).toBe(false);
    expect(w.main).toBe(main);
    w.outsideCommit('solvecommit.json', '{"name":"Ada","x":"ada","note":"mine"}');
    await saveProfile(hub, { name: 'Ada L' });
    expect(await loadProfile(hub)).toEqual({ name: 'Ada L', note: 'mine' });
  });

  it('a file that is not valid JSON is replaced on saving', async () => {
    w.outsideCommit('solvecommit.json', '{ broken');
    expect(await loadProfile(hub)).toBeNull();
    await saveProfile(hub, { name: 'Ada' });
    expect(await loadProfile(hub)).toEqual({ name: 'Ada' });
  });
});

describe('the site link', () => {
  it('takes the address of your site, https only', () => {
    expect(parseSiteUrl(' grind-stuck.vercel.app ')).toBe('https://grind-stuck.vercel.app/');
    expect(parseSiteUrl('https://me.dev/log')).toBe('https://me.dev/log');
    for (const bad of ['', 'nope', 'http://me.dev', 'javascript:alert(1)', 'https://a:b@me.dev']) expect(parseSiteUrl(bad)).toBeNull();
  });
});

describe('updating from an older version', () => {
  const v10 = { repo: 'theTyai/GrindStuck', token: 'github_pat_x', timeZone: 'Asia/Kolkata', importSince: 0, username: 'grinder' };

  it('1.0 settings keep working without setting up again', () => {
    expect(migrateConfig(v10)).toEqual({ ...v10, version: 2, leetcode: { enabled: true }, auth: { kind: 'token' }, setupDone: true });
  });

  it('1.1 settings keep every platform, key and import date', () => {
    const v11 = {
      ...v10,
      importSince: 5,
      leetcode: { enabled: false },
      codeforces: { enabled: true, handle: 'cf', key: 'k', secret: 's', importSince: 7, username: 'cf' },
      codechef: { enabled: true, handle: 'chef', importSince: 0 },
    };
    expect(migrateConfig(v11)).toEqual({ ...v11, version: 2, auth: { kind: 'token' }, setupDone: true });
  });

  it('leaves current settings and a fresh install alone', () => {
    const current = migrateConfig(v10);
    expect(migrateConfig(current)).toBe(current);
    expect(migrateConfig(undefined)).toBeUndefined();
  });
});

describe('what the popup says', () => {
  const view = (change = {}, site = 'leetcode') =>
    platformView(site, { ...emptyState(), fullScanDone: true, lastOk: clock, ...change }, { now: clock, clock: () => '3:00 PM' });
  const solved = { accepted: { 1: { ts: 1, slug: 'two-sum', title: 'Two Sum' } } };
  const saved = { ...solved, repo: { 'two-sum': { folder: 'x', id: 1, ts: 1 } } };

  it('up to date, still to push, and nothing solved yet', () => {
    expect(view(saved)).toMatchObject({ tone: 'ok', text: 'Up to date.', counts: { leetcode: 1, github: 1 } });
    expect(view(solved)).toMatchObject({ tone: 'wait', text: '1 problem still to push.' });
    expect(view({}, 'codechef').text).toBe('No accepted solves on CodeChef yet.');
  });

  it('being told to slow down is a wait, not a fault', () => {
    const v = view({ error: { kind: 'rate', message: 'CodeChef asked us to slow down.', nextAt: clock + 60, step: 'x', at: clock } });
    expect(v).toMatchObject({ tone: 'wait', text: 'CodeChef asked us to slow down. Trying again at 3:00 PM.', detail: '' });
  });

  it('offers the button that fixes the problem', () => {
    const fix = (kind, site) => view({ error: { kind, message: 'm', nextAt: clock, step: 's', at: clock } }, site).fix;
    expect(fix('github-auth').href).toBe('/setup.html#connect');
    expect(fix('repo').href).toBe('/setup.html#repo');
    expect(fix('setup', 'codeforces').href).toBe('/setup.html#platforms');
    expect(fix('leetcode-signin').href).toMatch(/^https:\/\/leetcode\.com\//);
    expect(fix('signin', 'codechef').href).toMatch(/^https:\/\/www\.codechef\.com\//);
    expect(fix('network')).toBeNull();
  });

  it('lists the latest pushes of all platforms, not only of the first', () => {
    const push = (id, at) => ({ id, at });
    const lists = [[push(1, 90), push(2, 50), push(3, 40), push(4, 30), push(5, 20)], [push(6, 95), push(7, 45)], [{ id: 8 }]];
    expect(latestPushes(lists.map((recent) => ({ state: { recent } }))).map((r) => r.id)).toEqual([6, 1, 2, 7, 3]);
  });

  it('notices a sync the browser stopped', () => {
    expect(view({ running: true, heartbeat: clock - 500, step: 'Reading' })).toMatchObject({
      tone: 'bad',
      running: false,
      text: strings.status.stalled,
    });
  });

  it('sums the platforms up in one line, worst first', () => {
    const bad = view({ error: { kind: 'other', message: 'm', nextAt: clock, step: 's', at: clock } });
    expect(overall([view(saved), bad]).tone).toBe('bad');
    expect(overall([view(saved), view({ running: true, heartbeat: clock })]).tone).toBe('busy');
    expect(overall([view(saved), view(solved)]).text).toBe('1 problem still to push.');
    expect(overall([view(saved), view(saved)]).text).toBe('2 problems saved on GitHub.');
  });
});

describe('text and packaging', () => {
  it('every data-t in the pages has its text', () => {
    for (const page of ['popup', 'setup']) {
      const html = readFileSync(`entrypoints/${page}/index.html`, 'utf8');
      const keys = [...html.matchAll(/data-t="([^"]+)"/g)].map((m) => m[1]);
      expect(keys.length).toBeGreaterThan(3);
      for (const key of keys) expect(() => text(key)).not.toThrow();
    }
  });

  it('every id is used once per page, and every label and description points at something', () => {
    for (const page of ['popup', 'setup']) {
      const html = readFileSync(`entrypoints/${page}/index.html`, 'utf8');
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const [, id] of html.matchAll(/\s(?:for|aria-controls|aria-describedby|aria-labelledby|list)="([^"]+)"/g))
        expect(ids).toContain(id);
    }
  });

  it('the changelog in the extension starts with this version', () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(changelog[0].version).toBe(version);
    expect(readFileSync('CHANGELOG.md', 'utf8')).toContain(`## ${version}`);
  });
});
