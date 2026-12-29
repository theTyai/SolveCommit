import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { changelog } from '../lib/changelog';
import { challengeFor, freshConfig, mustRenew, revoke, signInWithApp } from '../lib/auth';
import { GITHUB_SCOPES, usesApp } from '../lib/config';
import { requestCode, waitForToken } from '../lib/device';
import { GitHub } from '../lib/github';
import { migrateConfig } from '../lib/migrate';
import { cleanProfile, loadProfile, saveProfile } from '../lib/profile';
import { checkPortfolio, ensurePortfolio, lastDeployment, personFrom, SITE_FILES, updatePortfolio } from '../lib/portfolio';
import { createRepo, listRepos, lookInside, openRepo, parseRepo, parseSiteUrl } from '../lib/repos';
import versions from '../lib/site-versions.json';
import { emptyState } from '../lib/state';
import { strings, text } from '../lib/strings';
import { activityText, calendar, importProgress, latestPushes, overall, platformView } from '../lib/views';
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

describe('Continue with GitHub (device flow)', () => {
  const code = () => requestCode(w.fetch, now, { clientId: 'client' });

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

  it('explains a revoked sign-in differently from an expired token', async () => {
    const old = (kind) => new GitHub(w.fetch, now, w.repo, 'revoked', kind).me();
    await expect(old('oauth')).rejects.toMatchObject({ kind: 'github-auth', message: strings.github.signInEnded });
    await expect(old('token')).rejects.toMatchObject({ kind: 'github-auth', message: strings.github.tokenEnded });
  });
});

describe('Continue with GitHub (GitHub App)', () => {
  const site = { clientId: 'Iv23x', slug: 'solvecommit', server: 'https://server.example/api/github' };
  const REDIRECT = 'https://abc.chromiumapp.org/';
  let asked, answers;
  const server = async (url, init) => {
    asked.push([url, JSON.parse(init.body)]);
    const a = answers.shift();
    if (a instanceof Error) throw a;
    return new Response(JSON.stringify(a.body ?? a), { status: a.status ?? 200 });
  };
  /** The browser's sign-in window. `reply` turns GitHub's address into the one it comes back to. */
  const identity = (reply) => ({ getRedirectURL: () => REDIRECT, launchWebAuthFlow: async ({ url }) => reply(new URL(url).searchParams) });
  const approve = (p) => `${REDIRECT}?code=c0de&state=${p.get('state')}`;
  beforeEach(() => {
    asked = [];
    answers = [{ access_token: 'ghu_1', expires_in: 28800, refresh_token: 'ghr_1' }];
  });

  it('comes back with a token, protected by state and PKCE', async () => {
    let opened;
    const grant = await signInWithApp(
      identity((p) => ((opened = p), approve(p))),
      server,
      now,
      site,
    );
    expect(grant).toEqual({ token: 'ghu_1', scopes: [], expiresAt: clock + 28800, refreshToken: 'ghr_1' });
    const [url, body] = asked[0];
    expect(url).toBe('https://server.example/api/github/token');
    expect(body).toMatchObject({ code: 'c0de', redirect_uri: REDIRECT });
    expect(opened.get('code_challenge')).toBe(await challengeFor(body.code_verifier));
    expect(opened.get('code_challenge_method')).toBe('S256');
    expect(body.code_verifier.length).toBeGreaterThanOrEqual(43);
    // The example from RFC 7636.
    expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('explains a closed window, a refusal, an answer that is not ours, and a server that is down', async () => {
    const run = (reply) => signInWithApp(identity(reply), server, now, site);
    const closed = () => {
      throw new Error('The user did not approve access.');
    };
    await expect(run(closed)).rejects.toThrow(strings.signIn.closed);
    await expect(run((p) => `${REDIRECT}?error=access_denied&state=${p.get('state')}`)).rejects.toThrow(strings.signIn.denied);
    await expect(run(() => `${REDIRECT}?code=evil&state=other`)).rejects.toThrow(strings.signIn.mismatch);
    expect(asked).toEqual([]);
    answers = [{ status: 503, body: { error: 'not_configured' } }, new Error('offline'), { error: 'bad_verification_code' }];
    await expect(run(approve)).rejects.toMatchObject({ kind: 'network' });
    await expect(run(approve)).rejects.toMatchObject({ kind: 'network' });
    await expect(run(approve)).rejects.toThrow(strings.signIn.unavailable);
  });

  it('is off until the App is filled in', () => {
    expect(usesApp({ clientId: '', slug: '' })).toBe(false);
    expect(usesApp(site)).toBe(true);
  });

  describe('keeping the token fresh', () => {
    let config;
    const memory = {
      loadConfig: async () => config,
      updateConfig: async (change) => (config = { ...config, ...change(config) }),
    };
    const locks = {
      last: Promise.resolve(),
      request(_name, work) {
        return (this.last = this.last.then(work, work));
      },
    };
    beforeEach(() => {
      config = { token: 'ghu_old', repo: 'me/x', auth: { kind: 'app', login: 'me', expiresAt: clock + 60, refreshToken: 'ghr_old' } };
      answers = [{ access_token: 'ghu_new', expires_in: 28800, refresh_token: 'ghr_new' }];
    });

    it('renews one that is running out, once, however many ask', async () => {
      const both = await Promise.all([freshConfig(memory, server, now, locks), freshConfig(memory, server, now, locks)]);
      expect(both.map((c) => c.token)).toEqual(['ghu_new', 'ghu_new']);
      expect(asked).toHaveLength(1);
      expect(asked[0][1]).toEqual({ refresh_token: 'ghr_old' });
      expect(config.auth).toEqual({ kind: 'app', login: 'me', expiresAt: clock + 28800, refreshToken: 'ghr_new' });
    });

    it('leaves a fresh token, and one that never ends, alone', async () => {
      expect(mustRenew({ expiresAt: clock + 7200, refreshToken: 'r' }, clock)).toBe(false);
      expect(mustRenew({ kind: 'oauth' }, clock)).toBe(false);
      config.auth = { kind: 'token' };
      expect((await freshConfig(memory, server, now, locks)).token).toBe('ghu_old');
      expect(asked).toEqual([]);
    });

    it('asks to sign in again when GitHub refuses, and keeps the token when the server is down', async () => {
      answers = [{ status: 502, body: { error: 'x' } }, { error: 'bad_refresh_token' }];
      await expect(freshConfig(memory, server, now, locks)).rejects.toMatchObject({ kind: 'network' });
      await expect(freshConfig(memory, server, now, locks)).rejects.toMatchObject({ kind: 'github-auth' });
      expect(config.token).toBe('ghu_old');
    });

    it('stays signed out when that happened meanwhile', async () => {
      const slow = async (...args) => {
        config = { ...config, token: '' };
        return server(...args);
      };
      expect((await freshConfig(memory, slow, now, locks)).token).toBe('');
    });

    it('renews a device-flow token without a server', async () => {
      config.auth.kind = 'oauth';
      let url;
      const github = async (u, init) => ((url = u), expect(init.body).toContain('grant_type=refresh_token'), Response.json(answers[0]));
      expect((await freshConfig(memory, github, now, locks)).token).toBe('ghu_new');
      expect(url).toBe('https://github.com/login/oauth/access_token');
    });

    it('withdraws the token on signing out, where it can', async () => {
      answers = [{ revoked: true }, new Error('offline')];
      expect(await revoke(server, config)).toBe(true);
      expect(await revoke(server, config)).toBe(false);
      expect(await revoke(server, { token: 'x', auth: { kind: 'oauth' } })).toBe(false);
      expect(asked).toHaveLength(2);
    });
  });
});

describe('the repo', () => {
  it('lists only repos that can be written to, newest first, with what helps to choose', async () => {
    const list = await listRepos(hub);
    expect(list.map((r) => r.fullName)).toEqual(['theTyai/GrindStuck', 'theTyai/notes']);
    expect(list[0]).toMatchObject({ owner: 'theTyai', name: 'GrindStuck', private: false, branch: 'main', description: 'My solutions' });
  });

  it('with the GitHub App, lists the repos it was given', async () => {
    expect((await listRepos(hub, 'app')).map((r) => r.fullName)).toEqual(['theTyai/GrindStuck']);
    expect(w.log).not.toContain('GET api.github.com/user/repos');
  });

  it('makes a new one that can be used at once', async () => {
    const made = await createRepo(hub, { name: ' my solutions! ', isPrivate: true });
    expect(made).toMatchObject({ fullName: 'theTyai/my-solutions-', private: true });
    const there = new GitHub(w.fetch, now, made.fullName, w.token, 'oauth');
    await openRepo(there);
    expect(await lookInside(there)).toEqual({
      solutions: { leetcode: 0, codeforces: 0, codechef: 0, cses: 0, geeksforgeeks: 0 },
      total: 0,
      site: false,
    });
  });

  it('explains a name that is missing or taken, and a sign-in that may not make repos', async () => {
    await expect(createRepo(hub, { name: ' ' })).rejects.toThrow(strings.repo.nameMissing);
    await expect(createRepo(hub, { name: 'GrindStuck' })).rejects.toThrow(strings.repo.nameTaken('GrindStuck'));
    w.canCreate = false;
    await expect(createRepo(hub, { name: 'new' })).rejects.toMatchObject({ kind: 'cannot-create' });
    w.token = 'other';
    await expect(createRepo(hub, { name: 'new' })).rejects.toMatchObject({ kind: 'github-auth' });
  });

  it('says what is in a repo already', async () => {
    w.outsideCommit('leetcode/0001-two-sum/meta.json', '{}');
    w.outsideCommit('codechef/FLOW001-add/meta.json', '{}');
    w.outsideCommit('site/index.html', 'x');
    expect(await lookInside(hub)).toMatchObject({ total: 2, site: true, solutions: { leetcode: 1, codeforces: 0, codechef: 1 } });
  });

  it('refuses an archived one before anything is written', async () => {
    w.card = () => ({ full_name: w.repo, default_branch: 'main', archived: true });
    await expect(openRepo(hub)).rejects.toThrow(strings.github.archived(w.repo));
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

describe('the portfolio website in the repo', () => {
  const person = { name: 'Ada', github: 'ada' };
  const app = Object.keys(SITE_FILES);
  beforeEach(() => {
    w.repo = 'me/solutions';
    hub = new GitHub(w.fetch, now, w.repo, w.token, 'oauth');
  });

  it('is added in one commit with its license, its guides and the profile, and nothing else', async () => {
    const before = w.files();
    expect(await ensurePortfolio(hub, person)).toEqual({ state: 'added', mine: [] });
    const after = w.files();
    for (const p of app) expect(after[p]).toBe(SITE_FILES[p]);
    expect(app).toEqual(
      expect.arrayContaining(
        ['LICENSE', 'README.md', 'package.json', 'package-lock.json', 'index.html', 'src/App.jsx', 'vercel.json'].map((f) => `site/${f}`),
      ),
    );
    expect(app.filter((p) => /node_modules|dist|public\/data/.test(p))).toEqual([]);
    expect(after['site/DEPLOY.md']).toContain('Import `me/solutions`');
    expect(JSON.parse(after['solvecommit.json'])).toEqual(person);
    expect(Object.keys(after).sort()).toEqual([...Object.keys(before), ...app, 'site/DEPLOY.md', 'solvecommit.json'].sort());
    for (const p of Object.keys(before)) expect(after[p]).toBe(before[p]);
    expect(w.history()).toHaveLength(2);
    expect(w.history().at(-1)).toMatchObject({ message: strings.site.commit, author: { name: 'theTyai' } });
  });

  it('does nothing the second time, and keeps a profile that is there', async () => {
    w.outsideCommit('solvecommit.json', '{"name":"Mine"}');
    await ensurePortfolio(hub, person);
    expect(w.files()['solvecommit.json']).toBe('{"name":"Mine"}');
    w.outsideCommit('leetcode/0001-two-sum/meta.json', '{}');
    const { main } = w;
    expect(await ensurePortfolio(hub, person)).toEqual({ state: 'current', mine: [] });
    expect(await updatePortfolio(hub)).toEqual({ state: 'current' });
    expect(w.main).toBe(main);
  });

  it('is not written over a site folder of the person, or over their changes', async () => {
    w.outsideCommit('site/my-page.html', 'mine');
    expect(await ensurePortfolio(hub)).toEqual({ state: 'custom', mine: [] });
    expect(w.files()['site/package.json']).toBeUndefined();
    expect(await checkPortfolio(hub)).toMatchObject({ state: 'custom' });
    expect(await updatePortfolio(hub)).toMatchObject({ state: 'ask', add: app.length + 1 });
  });

  /** The website as version 1 put it there. */
  const oldSite = () => {
    // The oldest version is listed last. Blobs the extension knows by their sha only. The stand-in stores them under that sha.
    for (const [path, shas] of Object.entries(versions)) {
      const now = SITE_FILES[path];
      const same =
        now !== undefined &&
        shas.at(-1) ===
          createHash('sha1')
            .update(`blob ${Buffer.byteLength(now)}\0${now}`)
            .digest('hex');
      if (same) {
        w.outsideCommit(path, now);
        continue;
      }
      w.outsideCommit(path, `old ${path}`);
      const t = new Map(w.trees.get(w.commits.get(w.main).tree));
      w.blobs.set(shas.at(-1), `old ${path}`);
      t.set(path, shas.at(-1));
      w.main = w.addCommit({ message: 'old', tree: w.addTree(t), parents: [w.main], author: { date: path } });
    }
  };

  it('an earlier version nobody changed is updated without questions, once asked to', async () => {
    oldSite();
    expect(await ensurePortfolio(hub)).toEqual({ state: 'outdated', mine: [] });
    expect(w.files()['site/src/App.jsx']).toBe('old site/src/App.jsx');
    expect(await updatePortfolio(hub)).toEqual({ state: 'updated' });
    for (const p of app) expect(w.files()[p]).toBe(SITE_FILES[p]);
    expect(await checkPortfolio(hub)).toMatchObject({ state: 'current' });
  });

  it('files the person changed are only replaced after asking, and asked about again if they change', async () => {
    oldSite();
    w.outsideCommit('site/src/styles.css', 'my colours');
    w.outsideCommit('site/extra.txt', 'mine');
    const answer = await updatePortfolio(hub);
    expect(answer).toMatchObject({ state: 'ask', mine: ['site/src/styles.css'] });
    expect(w.files()['site/src/App.jsx']).toBe('old site/src/App.jsx');
    w.outsideCommit('site/src/styles.css', 'my newer colours');
    expect(await updatePortfolio(hub, answer.seen)).toMatchObject({ state: 'ask' });
    expect(await updatePortfolio(hub, (await updatePortfolio(hub)).seen)).toEqual({ state: 'updated' });
    expect(w.files()).toMatchObject({ 'site/src/styles.css': SITE_FILES['site/src/styles.css'], 'site/extra.txt': 'mine' });
  });

  it('is named SolveCommit everywhere, and is safe to pack on any computer', () => {
    const all = Object.values(SITE_FILES).join('\n');
    expect(all).not.toMatch(/grind.?(stuck|sync)|theTyai\/(?!SolveCommit)/i);
    expect(all).not.toContain('\r');
  });

  it('keeps a solution that was pushed in the meantime', async () => {
    let once = true;
    w.intercept = (method) => {
      if (method === 'PATCH' && once) {
        once = false;
        w.outsideCommit('leetcode/0001-two-sum/solution.cpp', 'new');
      }
    };
    await ensurePortfolio(hub);
    expect(w.files()).toMatchObject({ 'leetcode/0001-two-sum/solution.cpp': 'new', 'site/package.json': SITE_FILES['site/package.json'] });
  });

  it('writes nothing when the repo is read-only', async () => {
    const { main } = w;
    w.canWrite = false;
    await expect(ensurePortfolio(hub)).rejects.toMatchObject({ kind: 'repo' });
    expect(w.main).toBe(main);
  });

  it('takes the profile from the account that is signed in', () => {
    const config = {
      username: 'lc',
      auth: { login: 'ada', name: 'Ada Lovelace' },
      codeforces: { enabled: true, handle: 'cf' },
      codechef: { enabled: false, handle: 'cc' },
    };
    expect(personFrom(config)).toEqual({ name: 'Ada Lovelace', leetcode: 'lc', codeforces: 'cf', github: 'ada' });
    expect(personFrom({ auth: {} })).toBeNull();
  });

  it('reads how the last deployment went, and shrugs when it cannot', async () => {
    expect(await lastDeployment(hub)).toBeNull();
    for (const [said, state] of [
      ['success', 'live'],
      ['failure', 'failed'],
      ['in_progress', 'building'],
    ]) {
      w.deployed = said;
      expect(await lastDeployment(hub)).toMatchObject({ state });
    }
    w.token = 'other';
    expect(await lastDeployment(hub)).toBeNull();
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
        cses: 'https://cses.fi/user/77/',
        geeksforgeeks: 'https://www.geeksforgeeks.org/user/ada/',
        goal: '30',
      }),
    ).toEqual({
      cses: '77',
      geeksforgeeks: 'ada',
      goal: 30,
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
      cses: 'grinder',
      goal: '0',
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
    expect(migrateConfig(v10)).toEqual({
      ...v10,
      version: 3,
      leetcode: { enabled: true },
      auth: { kind: 'token' },
      setupDone: true,
      onboarded: true,
      site: { state: 'off' },
    });
  });

  it('1.1 settings keep every platform, key and import date', () => {
    const v11 = {
      ...v10,
      importSince: 5,
      leetcode: { enabled: false },
      codeforces: { enabled: true, handle: 'cf', key: 'k', secret: 's', importSince: 7, username: 'cf' },
      codechef: { enabled: true, handle: 'chef', importSince: 0 },
    };
    expect(migrateConfig(v11)).toEqual({
      ...v11,
      version: 3,
      auth: { kind: 'token' },
      setupDone: true,
      onboarded: true,
      site: { state: 'off' },
    });
  });

  it('1.4 settings keep the sign-in, the site and its address', () => {
    const v14 = {
      ...v10,
      version: 2,
      setupDone: true,
      auth: { kind: 'oauth', login: 'me' },
      leetcode: { enabled: true },
      siteUrl: 'https://a.b/',
    };
    const { version, siteAdded, ...same } = { ...v14, siteAdded: true };
    expect([version, siteAdded]).toEqual([2, true]);
    expect(migrateConfig({ ...v14, siteAdded: true })).toEqual({ ...same, version: 3, onboarded: true, site: { state: 'check' } });
    expect(migrateConfig({ ...v14, setupDone: false })).toMatchObject({ onboarded: false, setupDone: false });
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
    expect(fix('github-auth').href).toBe('/options.html#connect');
    expect(fix('repo').href).toBe('/options.html#settings/repo');
    expect(fix('setup', 'codeforces').href).toBe('/options.html#settings/platforms');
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
    expect([[view(saved)], [view({ running: true, heartbeat: clock })], [view(solved)], [bad]].map((v) => overall(v).status)).toEqual([
      'Synced',
      'Syncing',
      'Pending',
      'Failed',
    ]);
  });

  it('a dropped connection is waiting, not a failure', () => {
    const v = view({ error: { kind: 'network', message: "Can't reach GitHub.", nextAt: clock + 60, step: 's', at: clock } });
    expect(overall([v]).status).toBe('Pending');
    expect(v.text).toBe("Can't reach GitHub.");
  });

  it('shows the first import step by step', () => {
    const config = { repo: 'me/x', auth: { login: 'me' }, site: { state: 'pending' } };
    const tones = (views, c = config) => importProgress(c, views).steps.map((x) => x.tone);
    const reading = view({ running: true, heartbeat: clock, fullScanDone: false, step: 'Reading' });
    expect(tones([reading])).toEqual(['done', 'done', 'busy', 'todo', 'todo']);
    expect(tones([view({ ...solved, running: true, heartbeat: clock })])).toEqual(['done', 'done', 'done', 'busy', 'todo']);
    const signedOut = view({
      fullScanDone: false,
      error: { kind: 'leetcode-signin', message: 'Sign in', nextAt: clock, step: 's', at: clock },
    });
    expect(importProgress(config, [signedOut])).toMatchObject({ done: false, stuck: true });
    expect(tones([view(saved)])).toEqual(['done', 'done', 'done', 'done', 'busy']);
    expect(importProgress({ ...config, site: { state: 'current' } }, [view(saved)])).toMatchObject({ done: true, saved: 1, total: 1 });
    // One solution that fails doesn't look like success.
    const failing = view({ ...solved, failures: { 1: { tries: 1, nextAt: clock + 60, message: 'm' } } });
    expect(importProgress(config, [failing])).toMatchObject({ done: false, failed: 1 });
  });

  it('counts each problem once a day in the calendar, up to today', () => {
    const at = (id, ts, slug) => ({ [id]: { ts, slug, title: slug } });
    const accepted = { ...at(1, clock, 'a'), ...at(2, clock - 5, 'a'), ...at(3, clock, 'b'), ...at(4, clock - 86400, 'a') };
    const days = calendar([{ site: 'leetcode', state: { accepted } }], clock).flat();
    expect(days.at(-1)).toEqual({ day: '2027-01-15', n: 2 });
    expect(days.at(-2).n).toBe(1);
    expect(days.length).toBeGreaterThan(175);
  });

  it('puts what happened into words', () => {
    expect(activityText({ kind: 'pushed', site: 'codechef', n: 1, title: 'AB' })).toBe('Saved AB from CodeChef');
    expect(activityText({ kind: 'pushed', site: 'leetcode', n: 5 })).toBe('Saved 5 problems from LeetCode');
    expect(activityText({ kind: 'repo', title: 'me/x' })).toBe('Now saving to me/x');
  });
});

describe('text and packaging', () => {
  it('every data-t in the pages has its text', () => {
    for (const page of ['popup', 'options']) {
      const html = readFileSync(`entrypoints/${page}/index.html`, 'utf8');
      const keys = [...html.matchAll(/data-t="([^"]+)"/g)].map((m) => m[1]);
      expect(keys.length).toBeGreaterThan(0);
      for (const key of keys) expect(() => text(key)).not.toThrow();
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const [, id] of html.matchAll(/\s(?:for|aria-describedby|aria-labelledby)="([^"]+)"/g)) expect(ids).toContain(id);
    }
  });

  it('the changelog in the extension starts with this version', () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(changelog[0].version).toBe(version);
    expect(readFileSync('CHANGELOG.md', 'utf8')).toContain(`## ${version}`);
  });
});
