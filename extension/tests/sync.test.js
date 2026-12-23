import { beforeEach, describe, expect, it } from 'vitest';
import { releaseTime } from '../lib/contest';
import { GitHub } from '../lib/github';
import { LeetCode } from '../lib/leetcode';
import { runSync, sameTarget, sortOut } from '../lib/sync';
import { emptyState } from '../lib/state';
import { World } from './world';

const T0 = Date.UTC(2026, 11, 14, 20, 40) / 1000; // Monday, 15 Dec 02:25 in Kathmandu
let w, state, config, clock, holds;

beforeEach(() => {
  w = new World();
  state = emptyState();
  config = { repo: 'theTyai/GrindStuck', token: w.token, timeZone: 'Asia/Kathmandu', importSince: 0 };
  clock = T0 + 3600;
  holds = {};
});

const run = (opts = {}) => {
  const now = () => clock;
  const s = opts.state ?? state;
  const c = opts.config ?? config;
  return runSync({
    leet: new LeetCode(w.fetch, now),
    hub: new GitHub(w.fetch, now, c.repo, c.token),
    config: c,
    state: s,
    holds,
    save: opts.save ?? (async () => void JSON.stringify(s)),
    saveConfig: async () => {},
    stopped: opts.stopped,
    now,
    sleep: async () => {},
  });
};
const add = (id, slug = 'two-sum', status = 'Accepted', extra = {}) => w.subs.push({ id, ts: T0 + id, slug, status, ...extra });
const counts = () => sortOut(state, config, holds, clock).counts;

describe('what ends up in the repo', () => {
  it('saves code and stats under the number shown on LeetCode, and leaves old files alone', async () => {
    add(1, 'min-cost-climbing-stairs');
    await run();
    const files = w.files();
    expect(Object.keys(files).sort()).toEqual([
      '0747-min-cost-climbing-stairs/README.md',
      'README.md',
      'leetcode/0746-min-cost-climbing-stairs/README.md',
      'leetcode/0746-min-cost-climbing-stairs/meta.json',
      'leetcode/0746-min-cost-climbing-stairs/solution.cpp',
    ]);
    expect(files['leetcode/0746-min-cost-climbing-stairs/solution.cpp']).toContain('// solution 1');
    expect(files['leetcode/0746-min-cost-climbing-stairs/README.md']).toContain('https://leetcode.com/problems/min-cost-climbing-stairs/');
    expect(JSON.parse(files['leetcode/0746-min-cost-climbing-stairs/meta.json'])).toMatchObject({
      number: 746,
      difficulty: 'Easy',
      acceptance: 69,
      file: 'solution.cpp',
      latest: { id: 1, solvedAt: '2026-12-14T20:40:01Z', runtimeMs: 3, runtimeBeats: 71.23, memoryBeats: 40.33 },
      solves: [{ id: 1 }],
    });
    const commit = w.history().at(-1);
    expect(commit.author).toEqual({ name: 'theTyai', email: '42+theTyai@users.noreply.github.com', date: '2026-12-15T02:25:01+05:45' });
    expect(commit.message).toBe('746. Min Cost Climbing Stairs [C++]\n\nTime 3 ms (beats 71.23%), Memory 17.7 MB (beats 40.33%)');
  });

  it('keeps only the latest accepted solution of a problem, and ignores failed attempts', async () => {
    add(1);
    add(2, 'two-sum', 'Wrong Answer');
    add(3);
    add(4, 'two-sum', 'Accepted', { lang: 'python3', code: 'print(4)' });
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 4 });
    const files = w.files();
    expect(
      Object.keys(files)
        .filter((p) => p.startsWith('leetcode/'))
        .sort(),
    ).toEqual(['leetcode/0001-two-sum/README.md', 'leetcode/0001-two-sum/meta.json', 'leetcode/0001-two-sum/solution.py']);
    expect(JSON.parse(files['leetcode/0001-two-sum/meta.json']).solves.map((s) => s.id)).toEqual([1, 3, 4]);
    expect(w.history()).toHaveLength(2);
  });

  it('replaces the solution when solved again, also in another language', async () => {
    add(1);
    await run();
    add(2, 'two-sum', 'Accepted', { lang: 'python3', code: 'print(2)' });
    await run();
    const files = w.files();
    expect(files['leetcode/0001-two-sum/solution.cpp']).toBeUndefined();
    expect(files['leetcode/0001-two-sum/solution.py']).toBe('print(2)\n');
    expect(JSON.parse(files['leetcode/0001-two-sum/meta.json'])).toMatchObject({
      file: 'solution.py',
      latest: { id: 2, lang: 'python3' },
      solves: [{ id: 1 }, { id: 2 }],
    });
    expect(w.history()).toHaveLength(3);
  });

  it('saves PostgreSQL as .sql and languages it has never heard of as .txt', async () => {
    add(1, 'duplicate-emails', 'Accepted', { lang: 'postgresql' });
    add(2, 'two-sum', 'Accepted', { lang: 'zig', code: 'const ü = "नमस्ते";' });
    await run();
    expect(w.files()['leetcode/0182-duplicate-emails/solution.sql']).toBeDefined();
    expect(w.files()['leetcode/0001-two-sum/solution.txt']).toBe('const ü = "नमस्ते";\n');
  });

  it('keeps extra fields added to meta.json by hand, including non-English text', async () => {
    add(1);
    await run();
    const path = 'leetcode/0001-two-sum/meta.json';
    const edited = { ...JSON.parse(w.files()[path]), note: 'याद राख्नु' };
    w.outsideCommit(path, JSON.stringify(edited));
    add(2);
    await run();
    expect(JSON.parse(w.files()[path])).toMatchObject({ note: 'याद राख्नु', latest: { id: 2 }, solves: [{ id: 1 }, { id: 2 }] });
  });

  it('accepts a LeetHub-era folder without submission ids, until the problem is solved again', async () => {
    const leethub = {
      schema: 1,
      number: 198,
      slug: 'house-robber',
      file: 'solution.cpp',
      latest: { id: null, solvedAt: new Date((T0 + 30) * 1000).toISOString() },
      solves: [{ id: null, solvedAt: new Date((T0 + 30) * 1000).toISOString() }],
    };
    w.outsideCommit('leetcode/0198-house-robber/meta.json', JSON.stringify(leethub));
    w.outsideCommit('leetcode/0198-house-robber/solution.cpp', 'old');
    add(10, 'house-robber'); // judged a few seconds before LeetHub committed it
    await run();
    expect(w.history()).toHaveLength(3);
    expect(counts()).toMatchObject({ leetcode: 1, github: 1 });
    clock += 86400;
    w.subs.push({ id: 11, ts: clock - 60, slug: 'house-robber', status: 'Accepted' });
    await run();
    const meta = JSON.parse(w.files()['leetcode/0198-house-robber/meta.json']);
    expect(meta.latest.id).toBe(11);
    expect(meta.solves.map((s) => s.id)).toEqual([10, 11]);
  });

  it('moves a problem saved under the wrong number', async () => {
    w.outsideCommit(
      'leetcode/0747-min-cost-climbing-stairs/meta.json',
      JSON.stringify({ slug: 'min-cost-climbing-stairs', note: 'kept', latest: { id: null, solvedAt: '2020-01-01T00:00:00Z' } }),
    );
    w.outsideCommit('leetcode/0747-min-cost-climbing-stairs/solution.cpp', 'old');
    add(1, 'min-cost-climbing-stairs');
    await run();
    const paths = Object.keys(w.files()).filter((p) => p.startsWith('leetcode/'));
    expect(paths.sort()).toEqual([
      'leetcode/0746-min-cost-climbing-stairs/README.md',
      'leetcode/0746-min-cost-climbing-stairs/meta.json',
      'leetcode/0746-min-cost-climbing-stairs/solution.cpp',
    ]);
    expect(JSON.parse(w.files()['leetcode/0746-min-cost-climbing-stairs/meta.json']).note).toBe('kept');
  });
});

describe('nothing is missed, nothing is doubled', () => {
  it('reads a long history and pushes each problem once', async () => {
    for (let i = 1; i <= 57; i++) add(i, i % 2 ? 'two-sum' : 'house-robber');
    await run();
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 57, 'house-robber': 56 });
    expect(w.history()).toHaveLength(3);
    expect(counts()).toMatchObject({ leetcode: 2, github: 2, waiting: 0 });
  });

  it('later runs read only the newest page, and only download meta.json files that changed', async () => {
    for (let i = 1; i <= 57; i++) add(i, 'two-sum', 'Wrong Answer');
    add(60, 'house-robber');
    await run();
    w.log = [];
    add(61);
    await run();
    expect(w.log.filter((l) => l.includes('leetcode')).length).toBe(4); // who am I, one page, question, code
    expect(w.log.filter((l) => l.includes('/git/blobs/')).length).toBe(0);
    expect(w.saved()).toEqual({ 'house-robber': 60, 'two-sum': 61 });
  });

  it('waits for a submission that is still being judged, even when a newer one is done', async () => {
    add(1);
    await run();
    clock = T0 + 10;
    w.subs.push({ id: 5, ts: T0 + 5, slug: 'house-robber', status: 'Pending', pending: true });
    add(6);
    const next = await run();
    expect(next).toBe(clock + 30);
    expect(w.saved()).toEqual({ 'two-sum': 6 });
    Object.assign(
      w.subs.find((s) => s.id === 5),
      { status: 'Accepted', pending: false },
    );
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 6, 'house-robber': 5 });
  });

  it('continues after being shut down at any save point', async () => {
    const slugs = ['two-sum', 'house-robber', 'duplicate-emails', 'min-cost-climbing-stairs', 'valid-arrangement-of-pairs'];
    for (let i = 1; i <= 45; i++) add(i, slugs[i % 5]);
    let disk = JSON.stringify(state);
    for (let stopAt = 1; stopAt <= 12; stopAt++) {
      const s = JSON.parse(disk);
      let saves = 0;
      await Promise.race([
        run({
          state: s,
          save: () => {
            disk = JSON.stringify(s);
            return ++saves >= stopAt ? new Promise(() => {}) : Promise.resolve();
          },
        }),
        new Promise((r) => setTimeout(r, 25)),
      ]);
    }
    state = JSON.parse(disk);
    await run();
    expect(Object.keys(w.saved())).toHaveLength(5);
    expect(w.history()).toHaveLength(6);
  });

  it('an import of older solves goes up with at most 5 problems per commit', async () => {
    clock = T0 + 3 * 86400;
    for (let i = 1; i <= 321; i++) add(i, `problem-${i}`);
    await run();
    expect(Object.keys(w.saved())).toHaveLength(321);
    const commits = w.history().slice(1);
    expect(commits).toHaveLength(65); // 64 of five and one of one
    expect(commits[0].message).toMatch(/^Add 5 problems from LeetCode\n\n5001\. Problem 1 \[C\+\+\]\n5002\. Problem 2 \[C\+\+\]/);
    expect(w.log.filter((l) => l.startsWith('PATCH'))).toHaveLength(65);
    expect(state.fetched).toEqual({});
    expect(counts()).toMatchObject({ leetcode: 321, github: 321, waiting: 0 });
    // A new solve after that is its own commit again, dated when it was solved.
    clock = T0 + 500;
    add(400, 'two-sum');
    await run();
    expect(w.history().at(-1).message).toMatch(/^1\. Two Sum \[C\+\+\]/);
  });

  it('a big import gets through even when Firefox stops the extension every few seconds', async () => {
    clock = T0 + 3 * 86400;
    for (let i = 1; i <= 120; i++) add(i, `problem-${i}`);
    let disk = JSON.stringify(state);
    // Firefox stops an idle background page: everything in memory is gone, only what was saved is left.
    // Each run here is stopped at its 15th save, in the middle of a batch as often as not.
    let stops = 0;
    while (Object.keys(w.saved()).length < 120 && stops < 60) {
      const s = JSON.parse(disk);
      let saves = 0;
      let stop;
      const stopped = new Promise((r) => (stop = r));
      await Promise.race([
        run({
          state: s,
          save: () => {
            disk = JSON.stringify(s);
            if (++saves < 15) return Promise.resolve();
            stop();
            return new Promise(() => {});
          },
        }),
        stopped,
      ]);
      stops++;
    }
    expect(Object.keys(w.saved())).toHaveLength(120);
    expect(stops).toBeLessThan(25);
    expect(w.leetDetails).toBeLessThanOrEqual(120 + stops); // at most the one read in flight is lost per stop
    expect(w.history()).toHaveLength(1 + 24);
    state = JSON.parse(disk);
    await run();
    expect(state.running).toBe(false);
    expect(state.fetched).toEqual({});
  });

  it('a new solve is on GitHub before the next one is read, and goes ahead of older ones', async () => {
    clock = T0 + 3 * 86400;
    for (let i = 1; i <= 7; i++) add(i, `problem-${i}`);
    for (const [id, slug] of [
      [100, 'two-sum'],
      [101, 'house-robber'],
    ])
      w.subs.push({ id, ts: clock - 60, slug, status: 'Accepted' });
    const order = [];
    w.intercept = (m, _u, body) => {
      if (body?.query?.includes('submissionDetails')) order.push('read');
      if (m === 'PATCH') order.push('commit');
    };
    await run();
    expect(order.join(' ')).toBe('read commit read commit read read read read read commit read read commit');
    const titles = w.history().map((c) => c.message.split('\n')[0]);
    expect(titles.slice(1)).toEqual([
      '1. Two Sum [C++]',
      '198. House Robber [C++]',
      'Add 5 problems from LeetCode',
      'Add 2 problems from LeetCode',
    ]);
  });

  it('makes the push smaller when GitHub times out, without reading anything twice', async () => {
    clock = T0 + 3 * 86400;
    for (let i = 1; i <= 10; i++) add(i, `problem-${i}`);
    w.intercept = (m, url, body) =>
      m === 'POST' && url.endsWith('/git/trees') && body.tree.length > 6
        ? { status: 422, body: { message: "Sorry, your request timed out. It's likely that your input was too large to process." } }
        : undefined;
    await run();
    expect(state.error).toBeNull();
    expect(Object.keys(w.saved())).toHaveLength(10);
    expect(w.history()).toHaveLength(1 + 5);
    expect(w.leetDetails).toBe(10);
  });

  it('GitHub too slow even for one problem: says so in plain words, keeps what was read, and gets through later', async () => {
    add(1);
    let asked = 0;
    w.intercept = (m, url) => {
      if (m !== 'POST' || !url.endsWith('/git/trees')) return undefined;
      asked++;
      return { status: 502, body: { message: 'Sorry, your request timed out.' } };
    };
    await run();
    expect(asked).toBe(3);
    expect(state.error).toMatchObject({ kind: 'network', step: 'Pushing 1 problem to GitHub (1 of 1)' });
    expect(state.error.message).toMatch(/^GitHub took too long/);
    w.intercept = () => {};
    await run();
    expect(w.leetDetails).toBe(1);
    expect(w.saved()).toEqual({ 'two-sum': 1 });
  });

  it('a push that arrived although GitHub timed out is not committed twice', async () => {
    add(1);
    let once = true;
    w.intercept = (m, _u, body) => {
      if (m !== 'PATCH' || !once) return undefined;
      once = false;
      w.main = body.sha;
      return { status: 504, body: { message: '' } };
    };
    await run();
    expect(state.error).toBeNull();
    expect(w.history()).toHaveLength(2);
    expect(counts()).toMatchObject({ github: 1, waiting: 0 });
  });

  it('starting over against a repo that has everything commits nothing', async () => {
    for (let i = 1; i <= 12; i++) add(i, `problem-${i}`);
    await run();
    const before = w.main;
    state = emptyState();
    await run();
    expect(w.main).toBe(before);
    expect(counts()).toMatchObject({ github: 12, waiting: 0 });
  });

  it('never writes or deletes anything outside leetcode/', async () => {
    const paths = [];
    w.intercept = (m, url, body) => {
      if (m === 'POST' && url.endsWith('/git/trees')) paths.push(...body.tree.map((t) => t.path));
    };
    w.outsideCommit(
      'leetcode/0747-min-cost-climbing-stairs/meta.json',
      JSON.stringify({ slug: 'min-cost-climbing-stairs', latest: { id: null, solvedAt: '2020-01-01T00:00:00Z' } }),
    );
    w.outsideCommit('problems/0746-min-cost-climbing-stairs/solution.cpp', 'old');
    add(1, 'min-cost-climbing-stairs');
    add(2, 'duplicate-emails', 'Accepted', { lang: 'postgresql' });
    for (let i = 3; i <= 30; i++) add(i, `problem-${i}`);
    await run();
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((p) => !p.startsWith('leetcode/'))).toEqual([]);
    expect(w.files()['problems/0746-min-cost-climbing-stairs/solution.cpp']).toBe('old');
  });

  it('recovers when GitHub accepted the push but the answer got lost', async () => {
    add(1);
    w.intercept = (m, _u, body) => {
      if (m === 'PATCH') {
        w.main = body.sha;
        throw new Error('connection lost');
      }
    };
    await run();
    expect(state.error?.kind).toBe('network');
    w.intercept = () => {};
    await run();
    expect(w.history()).toHaveLength(2);
    expect(state.error).toBeNull();
  });

  it('two browsers pushing at once both get through', async () => {
    add(1);
    add(2, 'house-robber');
    let once = false;
    w.intercept = (m) => {
      if (m === 'PATCH' && !once) {
        once = true;
        w.outsideCommit();
      }
    };
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 1, 'house-robber': 2 });
    expect(w.files()['notes.txt']).toBeDefined();
  });

  it('puts back a solution that was deleted from the repo', async () => {
    add(1);
    await run();
    w.main = w.history()[0].sha;
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 1 });
  });

  it('replaces a meta.json that is not valid JSON', async () => {
    add(1);
    await run();
    w.outsideCommit('leetcode/0001-two-sum/meta.json', '{ broken');
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 1 });
  });

  it('one broken submission does not block the rest', async () => {
    add(1, 'two-sum', 'Accepted', { broken: true });
    add(2, 'house-robber');
    const next = await run();
    expect(w.saved()).toEqual({ 'house-robber': 2 });
    expect(counts()).toMatchObject({ failed: 1 });
    w.subs[0].broken = false;
    clock = next;
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 1, 'house-robber': 2 });
    expect(state.failures).toEqual({});
  });
});

describe('problems are reported and then recovered from', () => {
  it('offline', async () => {
    add(1);
    w.intercept = () => {
      throw new TypeError('Failed to fetch');
    };
    const next = await run();
    expect(state.error?.kind).toBe('network');
    expect(next).toBe(clock + 60);
    w.intercept = () => {};
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 1 });
  });
  it('says which step failed, so a stuck sync never looks silent', async () => {
    add(1);
    w.intercept = (_m, url) => {
      if (url.includes('api.github.com')) throw new TypeError('Failed to fetch');
    };
    await run();
    expect(state.error).toMatchObject({ kind: 'network', step: 'Reading what is already in theTyai/GrindStuck', at: clock });
    expect(state.running).toBe(false);
    w.intercept = () => {};
    await run();
    expect(state.error).toBeNull();
    expect(state.step).toBe('');
  });
  it('signed out of LeetCode', async () => {
    add(1);
    w.user = null;
    await run();
    expect(state.error?.kind).toBe('leetcode-signin');
    w.user = 'grinder';
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 1 });
  });
  it("someone else's LeetCode account", async () => {
    await run();
    add(1);
    w.user = 'sibling';
    await run();
    expect(state.error?.kind).toBe('wrong-account');
    expect(w.saved()).toEqual({});
  });
  it('expired token, read-only token, unknown repo', async () => {
    add(1);
    config.token = 'old';
    await run();
    expect(state.error?.message).toMatch(/no longer accepts the token/);
    config.token = w.token;
    w.canWrite = false;
    await run();
    expect(state.error?.message).toMatch(/can't write/);
    await expect(new GitHub(w.fetch, () => clock, config.repo, config.token).checkWrite()).rejects.toThrow(/can't write/);
    await expect(new GitHub(w.fetch, () => clock, 'theTyai/Nope', config.token).checkWrite()).rejects.toThrow(/can't see/);
    w.canWrite = true;
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 1 });
  });
  it('stops when the person disconnects or changes the repo, and says nothing went wrong', async () => {
    for (let i = 1; i <= 4; i++) add(i, `problem-${i}`);
    // At every point where it can be stopped, nothing more is pushed and no error is left behind.
    for (let after = 0; after < 6; after++) {
      let checks = 0;
      await run({ state: emptyState(), stopped: () => checks++ >= after });
      expect(w.saved()).toEqual({});
    }
    let stopped = false;
    w.intercept = (m, u) => {
      if (stopped) throw new Error('stopped');
      if (m === 'POST' && u.includes('/git/commits')) stopped = true;
    };
    expect(await run({ stopped: () => stopped })).toBe(0);
    expect(state).toMatchObject({ error: null, running: false, step: '' });
    expect(w.saved()).toEqual({});
    w.intercept = () => {};
    await run();
    expect(Object.keys(w.saved())).toHaveLength(4);
  });
  it('knows which changes of the settings end a running sync', () => {
    const cf = { enabled: true, handle: 'me', key: 'k', secret: 's' };
    const a = { token: 't', repo: 'me/r', leetcode: { enabled: true }, codeforces: cf };
    expect(sameTarget(a, { ...a, importSince: 0, username: 'me', siteUrl: 'x' }, null)).toBe(true);
    expect(sameTarget(a, { ...a, token: '' }, null)).toBe(false);
    expect(sameTarget(a, { ...a, repo: 'me/other' }, 'codeforces')).toBe(false);
    expect(sameTarget(a, { ...a, leetcode: { enabled: false } }, null)).toBe(false);
    expect(sameTarget(a, { ...a, leetcode: { enabled: false } }, 'codeforces')).toBe(true);
    expect(sameTarget(a, { ...a, codeforces: { ...cf, handle: 'you' } }, 'codeforces')).toBe(false);
    expect(sameTarget(a, undefined, null)).toBe(false);
  });
  it('a deleted repo is not mistaken for an ended sign-in, and a renamed one is followed', async () => {
    const oauth = (repo) => new GitHub(w.fetch, () => clock, repo, w.token, 'oauth');
    await expect(oauth('theTyai/Nope').connect()).rejects.toMatchObject({ kind: 'repo' });
    w.canWrite = false;
    await expect(oauth(config.repo).checkWrite()).rejects.toMatchObject({ kind: 'repo' });
    w.canWrite = true;
    const hub = oauth('theTyai/OldName');
    w.intercept = (m, u) =>
      u.endsWith('/repos/theTyai/OldName')
        ? { status: 200, body: { full_name: 'theTyai/GrindStuck', default_branch: 'main', permissions: { push: true } } }
        : undefined;
    await hub.index({});
    expect(hub.repo).toBe('theTyai/GrindStuck');
  });
  it('GitHub rate limit waits exactly as long as asked', async () => {
    add(1);
    w.intercept = (m, u) =>
      m === 'POST' && u.includes('/git/trees')
        ? { status: 403, body: { message: 'secondary rate limit' }, headers: { 'retry-after': '900' } }
        : undefined;
    expect(await run()).toBe(clock + 900);
    expect(w.saved()).toEqual({});
  });
});

describe('older solves and contests', () => {
  it('leaves older solves alone until asked', async () => {
    add(1);
    add(2, 'two-sum', 'Accepted', { lang: 'python3' });
    add(3, 'house-robber');
    config.importSince = T0 + 100;
    add(200, 'duplicate-emails');
    await run();
    expect(w.saved()).toEqual({ 'duplicate-emails': 200 });
    expect(counts()).toMatchObject({ older: 2, leetcode: 3, github: 1 });
    config.importSince = 0;
    await run();
    // An import also keeps only the latest solution of each problem.
    expect(w.saved()).toEqual({ 'two-sum': 2, 'house-robber': 3, 'duplicate-emails': 200 });
    expect(w.files()['leetcode/0001-two-sum/solution.cpp']).toBeUndefined();
    expect(w.history()).toHaveLength(4);
  });
  it('holds contest solves until the contest is over', async () => {
    const sunday = Date.UTC(2026, 11, 20, 3, 0) / 1000;
    w.subs.push({ id: 9, ts: sunday, slug: 'two-sum', status: 'Accepted' });
    clock = sunday + 60;
    const next = await run();
    expect(w.saved()).toEqual({});
    expect(counts().held).toBe(1);
    expect(next).toBe(Date.UTC(2026, 11, 20, 4, 10) / 1000);
    clock = next;
    await run();
    expect(w.saved()).toEqual({ 'two-sum': 9 });
  });
  it('holds a problem submitted from a contest page at an unusual time', () => {
    expect(releaseTime(T0, 'two-sum', { 'two-sum': T0 + 500 })).toBe(T0 + 500);
    expect(releaseTime(T0 - 86400, 'two-sum', { 'two-sum': T0 + 500 })).toBe(0);
    expect(releaseTime(T0, 'house-robber', { 'two-sum': T0 + 500 })).toBe(0);
  });
});
