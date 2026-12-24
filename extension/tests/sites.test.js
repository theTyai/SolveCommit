import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CodeChef, parseRows, parseTime, placeOf, readProject } from '../lib/codechef';
import { Codeforces, languageKey, signedQuery } from '../lib/codeforces';
import { GitHub } from '../lib/github';
import { LeetCode } from '../lib/leetcode';
import { emptyState } from '../lib/state';
import { runSync, sortOut } from '../lib/sync';
import { CodeChefStandIn } from './chef';
import { World } from './world';

const T0 = Date.UTC(2026, 11, 14, 20, 40) / 1000;
const KEY = { handle: 'grinder', key: 'k123', secret: 's456' };
let w, clock;

/** Codeforces' API as far as the extension uses it, checking signatures the way the real one does. */
class CodeforcesStandIn {
  subs = [];
  phases = { 1352: 'FINISHED', 2000: 'FINISHED' };
  calls = [];
  handle(url) {
    const u = new URL(url);
    const method = u.pathname.replace('/api/', '');
    const params = Object.fromEntries(u.searchParams);
    this.calls.push(method);
    const fail = (comment) => ({ status: 400, body: { status: 'FAILED', comment } });
    if (method === 'contest.list')
      return { status: 200, body: { status: 'OK', result: Object.entries(this.phases).map(([id, phase]) => ({ id: Number(id), phase })) } };
    if (params.apiKey !== undefined) {
      const { apiSig, ...rest } = params;
      if (rest.apiKey !== KEY.key) return fail('apiKey: Incorrect API key');
      const rand = apiSig.slice(0, 6);
      const toSign = `${rand}/${method}?${Object.entries(rest)
        .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1))
        .map(([k, v]) => `${k}=${v}`)
        .join('&')}#${KEY.secret}`;
      if (apiSig.slice(6) !== createHash('sha512').update(toSign).digest('hex')) return fail('apiSig: Incorrect signature');
    }
    if (method === 'user.status') {
      if (params.handle !== KEY.handle && params.handle !== 'someone') return fail(`handle: User with handle ${params.handle} not found`);
      if (params.includeSources === 'true' && (params.apiKey === undefined || params.handle !== KEY.handle))
        return fail('includeSources: You can only include sources for your own submissions');
      const all = [...this.subs].sort((a, b) => b.id - a.id);
      const from = Number(params.from ?? 1) - 1;
      const list = all.slice(from, from + Number(params.count ?? all.length)).map((s) => {
        const { source, ...rest } = s;
        return params.includeSources === 'true' ? { ...rest, source } : rest;
      });
      return { status: 200, body: { status: 'OK', result: list } };
    }
    return fail(`no ${method} in the stand-in`);
  }
  add(id, contestId, index, name, extra = {}) {
    this.subs.push({
      id,
      contestId,
      creationTimeSeconds: T0 + id,
      verdict: 'OK',
      programmingLanguage: 'GNU G++20 13.2 (64 bit, winlibs)',
      timeConsumedMillis: 46,
      memoryConsumedBytes: 102400,
      source: `// cf ${id}\n`,
      problem: { contestId, index, name, type: 'PROGRAMMING', rating: 800, tags: ['math', 'implementation'] },
      author: { participantType: 'PRACTICE' },
      ...extra,
    });
  }
}

let cf, cc;
const fetcher = async (input, init) => {
  const url = String(input);
  const host = new URL(url).host;
  if (host === 'codeforces.com' || host === 'www.codechef.com') {
    const r = (host === 'codeforces.com' ? cf : cc).handle(url);
    const res = new Response(r.html ?? JSON.stringify(r.body), {
      status: r.status,
      headers: { 'content-type': r.html ? 'text/html' : 'application/json' },
    });
    return Object.defineProperty(res, 'url', { value: r.url ?? url });
  }
  return w.fetch(input, init);
};

beforeEach(() => {
  w = new World();
  cf = new CodeforcesStandIn();
  cc = new CodeChefStandIn((id) => T0 + id);
  clock = T0 + 3600;
});

const siteState = () => ({ ...emptyState(), holds: {} });
const run = (site, state, conf = {}) => {
  const now = () => clock;
  const sleep = async () => {};
  const src =
    site === 'codeforces'
      ? new Codeforces(fetcher, now, { ...KEY, ...conf }, sleep)
      : new CodeChef(fetcher, now, { handle: 'chef', ...conf }, sleep);
  const config = {
    repo: 'theTyai/GrindStuck',
    token: w.token,
    timeZone: 'Asia/Kathmandu',
    importSince: conf.importSince ?? 0,
    username: conf.username,
  };
  return runSync({
    src,
    nudges: conf.nudges,
    hub: new GitHub(fetcher, now, config.repo, config.token),
    config,
    state,
    holds: state.holds,
    save: async () => {},
    saveConfig: async () => {},
    now,
    sleep,
  });
};
const counts = (state) => sortOut(state, { importSince: 0 }, state.holds, clock, (_t, k, h) => h[k] ?? 0).counts;
const paths = (prefix) =>
  Object.keys(w.files())
    .filter((p) => p.startsWith(prefix))
    .sort();

describe('Codeforces', () => {
  it('signs requests the way the API documentation describes', () => {
    const { toSign } = signedQuery('contest.hacks', { contestId: 566, apiKey: 'xxx', time: 1797965980 }, 'yyy', '123456');
    expect(toSign).toBe('123456/contest.hacks?apiKey=xxx&contestId=566&time=1797965980#yyy');
  });

  it('keeps the latest accepted solution of each problem under codeforces/, and leaves gym and failed ones out', async () => {
    const state = siteState();
    cf.add(1, 1352, 'A', 'Sum of Round Numbers');
    cf.add(2, 1352, 'A', 'Sum of Round Numbers', { verdict: 'WRONG_ANSWER' });
    cf.add(3, 1352, 'A', 'Sum of Round Numbers', { programmingLanguage: 'PyPy 3-64', source: 'print(3)' });
    cf.add(4, 100001, 'B', 'Gym Problem');
    cf.add(5, 2000, 'C1', 'Hard Version (easy)', { problem: { contestId: 2000, index: 'C1', name: 'Hard Version (easy)', tags: [] } });
    await run('codeforces', state);
    expect(state.error).toBeNull();
    expect(paths('codeforces/')).toEqual([
      'codeforces/1352A-sum-of-round-numbers/README.md',
      'codeforces/1352A-sum-of-round-numbers/meta.json',
      'codeforces/1352A-sum-of-round-numbers/solution.py',
      'codeforces/2000C1-hard-version-easy/README.md',
      'codeforces/2000C1-hard-version-easy/meta.json',
      'codeforces/2000C1-hard-version-easy/solution.cpp',
    ]);
    const files = w.files();
    expect(files['codeforces/1352A-sum-of-round-numbers/solution.py']).toBe('print(3)\n');
    expect(JSON.parse(files['codeforces/1352A-sum-of-round-numbers/meta.json'])).toMatchObject({
      platform: 'codeforces',
      problem: '1352A',
      contestId: 1352,
      index: 'A',
      title: 'Sum of Round Numbers',
      rating: 800,
      url: 'https://codeforces.com/problemset/problem/1352/A',
      file: 'solution.py',
      topics: [
        { name: 'math', slug: 'math' },
        { name: 'implementation', slug: 'implementation' },
      ],
      latest: { id: 3, langName: 'PyPy 3-64', runtimeMs: 46, memory: '100 KB', memoryBytes: 102400 },
      solves: [{ id: 1 }, { id: 3 }],
    });
    expect(JSON.parse(files['codeforces/2000C1-hard-version-easy/meta.json']).rating).toBeNull();
    expect(files['codeforces/1352A-sum-of-round-numbers/README.md']).toContain(
      '[Open on Codeforces](https://codeforces.com/problemset/problem/1352/A)',
    );
    expect(w.history().map((c) => c.message.split('\n')[0])).toContain('Codeforces 1352A. Sum of Round Numbers [PyPy 3-64]');
    expect(counts(state)).toMatchObject({ leetcode: 2, github: 2, waiting: 0 });
    // Nothing is pushed twice, also when the record is read back from the repo.
    const before = w.history().length;
    await run('codeforces', state);
    await run('codeforces', siteState());
    expect(w.history().length).toBe(before);
  });

  it('a wrong key, a wrong secret or another account is explained, and nothing is pushed', async () => {
    cf.add(1, 1352, 'A', 'Sum of Round Numbers');
    let state = siteState();
    await run('codeforces', state, { key: 'nope' });
    expect(state.error).toMatchObject({ kind: 'setup', message: expect.stringMatching(/does not accept the API key/) });
    state = siteState();
    await run('codeforces', state, { secret: 'nope' });
    expect(state.error?.kind).toBe('setup');
    state = siteState();
    await run('codeforces', state, { handle: 'someone' });
    expect(state.error?.kind).toBe('wrong-account');
    state = siteState();
    await run('codeforces', state, { handle: 'ghost' });
    expect(state.error?.message).toMatch(/no Codeforces account called "ghost"/);
    expect(paths('codeforces/')).toEqual([]);
  });

  it('holds a contest solve until the contest is FINISHED, system tests included', async () => {
    const state = siteState();
    cf.phases[2100] = 'CODING';
    cf.add(1, 2100, 'A', 'Live Problem', { author: { participantType: 'CONTESTANT' } });
    cf.add(2, 1352, 'A', 'Sum of Round Numbers');
    const next = await run('codeforces', state);
    expect(paths('codeforces/2100')).toEqual([]);
    expect(paths('codeforces/1352A').length).toBe(3);
    expect(counts(state)).toMatchObject({ held: 1 });
    expect(next).toBe(clock + 20 * 60);
    cf.phases[2100] = 'SYSTEM_TEST';
    clock = next;
    await run('codeforces', state);
    expect(paths('codeforces/2100')).toEqual([]);
    cf.phases[2100] = 'FINISHED';
    clock += 20 * 60;
    await run('codeforces', state);
    expect(paths('codeforces/2100A-live-problem').length).toBe(3);
    expect(state.holds).toEqual({});
  });

  it("a Codeforces problem never stops LeetCode, and the two never touch each other's folders", async () => {
    cf.add(1, 1352, 'A', 'Sum of Round Numbers');
    const cfState = siteState();
    await run('codeforces', cfState, { key: 'nope' });
    expect(cfState.error).not.toBeNull();
    w.subs.push({ id: 7, ts: T0 + 7, slug: 'two-sum', status: 'Accepted' });
    const lc = emptyState();
    const now = () => clock;
    await runSync({
      leet: new LeetCode(w.fetch, now),
      hub: new GitHub(w.fetch, now, 'theTyai/GrindStuck', w.token),
      config: { repo: 'theTyai/GrindStuck', token: w.token, timeZone: 'Asia/Kathmandu', importSince: 0 },
      state: lc,
      holds: {},
      save: async () => {},
      saveConfig: async () => {},
      now,
      sleep: async () => {},
    });
    expect(lc.error).toBeNull();
    expect(w.saved()['two-sum']).toBe(7);
    await run('codeforces', cfState);
    expect(cfState.error).toBeNull();
    expect(paths('leetcode/')).toEqual([
      'leetcode/0001-two-sum/README.md',
      'leetcode/0001-two-sum/meta.json',
      'leetcode/0001-two-sum/solution.cpp',
    ]);
    expect(paths('codeforces/').length).toBe(3);
  });

  it('older solves wait for the import button', async () => {
    cf.add(1, 1352, 'A', 'Sum of Round Numbers');
    cf.add(5000, 2000, 'C1', 'Newer');
    const state = siteState();
    await run('codeforces', state, { importSince: T0 + 100 });
    expect(paths('codeforces/').map((p) => p.split('/')[1])).toEqual(['2000C1-newer', '2000C1-newer', '2000C1-newer']);
    expect(sortOut(state, { importSince: T0 + 100 }, state.holds, clock, (_t, k, h) => h[k] ?? 0).counts.older).toBe(1);
    await run('codeforces', state, { importSince: 0 });
    expect(paths('codeforces/1352A').length).toBe(3);
  });

  it("reads a long history in pages and finds code that was not in this run's reading", async () => {
    for (let i = 1; i <= 230; i++) cf.add(i, 1352, 'A', 'Sum of Round Numbers', { verdict: i === 7 ? 'OK' : 'WRONG_ANSWER' });
    const state = siteState();
    await run('codeforces', state);
    expect(JSON.parse(w.files()['codeforces/1352A-sum-of-round-numbers/meta.json']).latest.id).toBe(7);
    expect(cf.calls.filter((c) => c === 'user.status').length).toBe(1 + 3);
    const src = new Codeforces(
      fetcher,
      () => clock,
      KEY,
      async () => {},
    );
    const solve = await src.solve(7, state.questions['codeforces:1352A']);
    expect(solve.code).toBe('// cf 7\n');
  });

  it('names the file after the language', () => {
    expect(
      [
        'GNU G++17 7.3.0',
        'GNU C11',
        'Python 3',
        'PyPy 3-64',
        'Java 21',
        'Kotlin 2.2',
        'C# 10',
        'Rust 2021',
        'Go',
        'JavaScript V8',
        'Node.js 15.8.0',
        'Haskell',
        'Delphi 7',
        'Ruby 3',
        'D',
        'Mystery 1',
      ].map(languageKey),
    ).toEqual([
      'cpp',
      'c',
      'python3',
      'python3',
      'java',
      'kotlin',
      'csharp',
      'rust',
      'golang',
      'javascript',
      'javascript',
      'haskell',
      'pascal',
      'ruby',
      'd',
      'unknown',
    ]);
  });
});

describe('CodeChef', () => {
  it('keeps the latest accepted solution of each problem under codechef/, read across pages', async () => {
    const state = siteState();
    cc.add(10, 'BEAUTY_SUM');
    cc.add(11, 'BEAUTY_SUM', 'wrong answer');
    cc.add(12, 'FLOW001', 'partially accepted');
    cc.add(13, 'FLOW001');
    cc.add(14, 'BEAUTY_SUM');
    cc.add(15, 'MINIMIZESIN', 'accepted', '/COOK144A/problems/MINIMIZESIN');
    cc.contests.COOK144A = { start: T0 - 7200, end: T0 - 60 };
    cc.add(16, 'TEST', 'wrong answer');
    await run('codechef', state);
    expect(state.error).toBeNull();
    expect(paths('codechef/')).toEqual([
      'codechef/BEAUTY_SUM-beauty-sum/README.md',
      'codechef/BEAUTY_SUM-beauty-sum/meta.json',
      'codechef/BEAUTY_SUM-beauty-sum/solution.cpp',
      'codechef/FLOW001-problem-flow001/README.md',
      'codechef/FLOW001-problem-flow001/meta.json',
      'codechef/FLOW001-problem-flow001/solution.cpp',
      'codechef/MINIMIZESIN-problem-minimizesin/README.md',
      'codechef/MINIMIZESIN-problem-minimizesin/meta.json',
      'codechef/MINIMIZESIN-problem-minimizesin/solution.cpp',
    ]);
    const meta = JSON.parse(w.files()['codechef/BEAUTY_SUM-beauty-sum/meta.json']);
    expect(meta).toMatchObject({
      platform: 'codechef',
      problem: 'BEAUTY_SUM',
      contest: 'PRACTICE',
      title: 'Beauty Sum',
      rating: 1402,
      url: 'https://www.codechef.com/problems/BEAUTY_SUM',
      topics: [
        { name: 'Greedy', slug: 'greedy' },
        { name: 'Algorithms', slug: 'algorithms' },
      ],
      latest: {
        id: 14,
        solvedAt: new Date((T0 + 14) * 1000).toISOString().replace('.000Z', 'Z'),
        langName: 'C++ 17',
        runtime: '0.91 s',
        runtimeMs: 910,
        memory: '6.9M',
      },
      solves: [{ id: 10 }, { id: 14 }],
    });
    expect(JSON.parse(w.files()['codechef/MINIMIZESIN-problem-minimizesin/meta.json']).contest).toBe('COOK144A');
    expect(w.files()['codechef/BEAUTY_SUM-beauty-sum/solution.cpp']).toBe('// chef 14\n');
    const before = w.history().length;
    await run('codechef', state);
    expect(w.history().length).toBe(before);
  });

  it('asks for a CodeChef sign-in when your own solution links are missing', async () => {
    cc.add(10, 'BEAUTY_SUM');
    cc.user = '';
    const state = siteState();
    await run('codechef', state);
    expect(state.error).toMatchObject({ kind: 'signin', message: expect.stringMatching(/Sign in to CodeChef in this browser as "chef"/) });
    cc.user = 'chef';
    await run('codechef', state);
    expect(state.error).toBeNull();
    expect(paths('codechef/').length).toBe(3);
  });

  it('waits and tries again by itself when CodeChef says slow down, and only gives up for a while after several tries', async () => {
    cc.add(10, 'BEAUTY_SUM');
    const state = siteState();
    cc.limited = 3;
    await run('codechef', state);
    expect(state.error).toBeNull();
    expect(paths('codechef/').length).toBe(3);
    cc.add(11, 'FLOW001');
    cc.limited = 4;
    const next = await run('codechef', state);
    expect(state.error).toMatchObject({ kind: 'rate' });
    expect(next).toBe(clock + 600);
    clock = next;
    await run('codechef', state);
    expect(state.error).toBeNull();
    expect(paths('codechef/FLOW001').length).toBe(3);
  });

  it('an unknown username is explained', async () => {
    const state = siteState();
    await run('codechef', state, { handle: 'nobody' });
    expect(state.error).toMatchObject({ kind: 'setup', message: expect.stringMatching(/no user called "nobody"/) });
  });

  it('holds a solve from a running contest until it ends', async () => {
    cc.contests.START270A = { start: clock - 3600, end: clock + 3600 };
    cc.add(20, 'LIVE1', 'accepted', '/START270A/problems/LIVE1');
    const state = siteState();
    const next = await run('codechef', state);
    expect(paths('codechef/')).toEqual([]);
    expect(counts(state).held).toBe(1);
    expect(next).toBe(clock + 3600 + 600);
    clock = next;
    await run('codechef', state);
    expect(paths('codechef/LIVE1').length).toBe(3);
  });

  it('follows a contest that is extended, and never holds one that runs for months', async () => {
    cc.contests.START270A = { start: clock - 3600, end: clock + 60 };
    cc.contests.OPENALLYEAR = { start: clock - 86400, end: clock + 300 * 86400 };
    cc.add(20, 'LIVE1', 'accepted', '/START270A/problems/LIVE1');
    cc.add(21, 'SLOW1', 'accepted', '/OPENALLYEAR/problems/SLOW1');
    const state = siteState();
    await run('codechef', state);
    expect(paths('codechef/SLOW1').length).toBe(3);
    clock += 61;
    cc.contests.START270A.end = clock + 1800;
    await run('codechef', state);
    clock += 900;
    expect(paths('codechef/LIVE1')).toEqual([]);
    expect(await run('codechef', state)).toBe(cc.contests.START270A.end + 600);
  });

  it('saves problems solved in a practice course, also those found only there', async () => {
    const project = '===FILENAME:Codechef.java===\r\nclass Codechef {}\r\n';
    cc.add(10, 'WORDLE', 'accepted', '/practice/course/strings/STRINGS/problems/WORDLE');
    cc.add(11, 'JAPROJPR09', 'accepted', '/practice/course/projects-java/JAPROJ02/problems/JAPROJPR09', { project });
    const state = siteState();
    await run('codechef', state);
    expect(state.error).toBeNull();
    const files = w.files();
    const wordle = JSON.parse(files['codechef/WORDLE-problem-wordle/meta.json']);
    expect(wordle).toMatchObject({ contest: 'PRACTICE', url: 'https://www.codechef.com/problems/WORDLE' });
    expect(wordle.topics.map((x) => x.name)).toEqual(['Greedy', 'Algorithms']);
    expect(files['codechef/JAPROJPR09-problem-japrojpr09/solution.java'].trim()).toBe('class Codechef {}');
    expect(JSON.parse(files['codechef/JAPROJPR09-problem-japrojpr09/meta.json'])).toMatchObject({
      url: 'https://www.codechef.com/practice/course/projects-java/JAPROJ02/problems/JAPROJPR09',
      rating: null,
      latest: { langName: 'Java' },
    });
  });

  it('reads the whole history once more after an update, and finds what the older version left out', async () => {
    for (let i = 10; i < 17; i++) cc.add(i, `P${i}`);
    const state = siteState();
    await run('codechef', state);
    delete state.accepted[11];
    delete state.historyVersion;
    const pages = () => cc.log.filter((p) => p === '/recent/user').length;
    const before = pages();
    await run('codechef', state);
    expect(pages() - before).toBe(3);
    expect(state.accepted[11]).toMatchObject({ slug: 'codechef:P11' });
    await run('codechef', state);
    expect(pages() - before).toBe(4);
  });

  it('notices hidden solutions among visible ones instead of leaving them out', async () => {
    cc.add(10, 'BEAUTY_SUM');
    cc.add(11, 'OLD1', 'accepted', '/COOK144A/problems/OLD1');
    cc.contests.COOK144A = { start: T0 - 7200, end: T0 - 60 };
    cc.user = '';
    const state = siteState();
    await run('codechef', state);
    expect(state.error).toMatchObject({ kind: 'signin' });
    cc.user = 'someone';
    await run('codechef', state);
    expect(state.error).toMatchObject({ kind: 'signin', message: expect.stringMatching(/as "someone".*say "chef"/) });
    cc.user = 'chef';
    await run('codechef', state);
    expect(state.error).toBeNull();
    expect(paths('codechef/').length).toBe(6);
  });

  it('asks for a sign-in when CodeChef refuses the code, without taking it for "slow down"', async () => {
    cc.add(10, 'BEAUTY_SUM');
    const state = siteState();
    const real = cc.handle.bind(cc);
    cc.handle = (url) => {
      if (url.includes('/problems/BEAUTY_SUM')) cc.user = '';
      return real(url);
    };
    await run('codechef', state);
    expect(state.error).toMatchObject({ kind: 'signin' });
    expect(cc.log.filter((p) => p.includes('submission-details')).length).toBe(1);
    cc.handle = real;
    cc.user = 'chef';
    await run('codechef', state);
    expect(state.error).toBeNull();
    expect(paths('codechef/').length).toBe(3);
  });

  it('stops with a message, and saves nothing, when the history has a shape it does not know', async () => {
    cc.add(10, 'BEAUTY_SUM');
    cc.broken = true;
    const state = siteState();
    await run('codechef', state);
    expect(state.error).toMatchObject({ kind: 'other', message: expect.stringMatching(/changed its site/) });
    expect(state.fullScanDone).toBe(false);
    expect(paths('codechef/')).toEqual([]);
    cc.broken = false;
    await run('codechef', state);
    expect(paths('codechef/').length).toBe(3);
  });

  it('someone without submissions is fine', async () => {
    const state = siteState();
    await run('codechef', state);
    expect(state.error).toBeNull();
  });

  it('a compile error is final, an unknown result waits', async () => {
    cc.add(10, 'BEAUTY_SUM', 'compilation error', undefined, {});
    const state = siteState();
    clock = parseTime('10:02 PM 15/12/26', 0) + 60;
    expect(await run('codechef', state)).toBe(0);
    cc.add(11, 'BEAUTY_SUM', 'running');
    expect(await run('codechef', state)).toBe(clock + 30);
    cc.subs[1].result = 'accepted';
    await run('codechef', state);
    expect(paths('codechef/').length).toBe(3);
  });

  it('saves a submission whose verdict was seen before the history shows it, once', async () => {
    cc.add(10, 'BEAUTY_SUM');
    const state = siteState();
    await run('codechef', state);
    cc.add(11, 'FLOW001');
    cc.add(12, 'WRONG1', 'wrong answer');
    cc.add(13, 'THEIRS', 'accepted', undefined, { owner: 'someone' });
    for (const id of [11, 12, 13]) cc.late.add(id);
    await run('codechef', state, { nudges: [11, 12, 13, 99] });
    expect(state.error).toBeNull();
    expect(paths('codechef/FLOW001').length).toBe(3);
    expect(paths('codechef/').length).toBe(6);
    const commits = w.history().length;
    cc.late.clear();
    cc.subs = cc.subs.filter((s) => s.id !== 13);
    await run('codechef', state);
    expect(w.history().length).toBe(commits);
  });

  it('knows where a problem was solved, and what a course project holds', () => {
    expect(placeOf('/problems/AB_1')).toEqual({ code: 'AB_1', contest: 'PRACTICE' });
    expect(placeOf('/START1A/problems/AB_1')).toEqual({ code: 'AB_1', contest: 'START1A' });
    expect(placeOf('/practice/course/strings/STRINGS/problems/WCC')).toMatchObject({ code: 'WCC', contest: 'PRACTICE', via: 'STRINGS' });
    expect(placeOf('/viewsolution/12')).toBeNull();
    expect(readProject('int main() {}')).toBeNull();
    const two = '===FILENAME:a.py===\nx\n===FILENAME:b.py===\ny\n';
    expect(readProject(two)).toEqual({ code: two, extension: 'py', name: 'Python' });
  });

  it('reads the times CodeChef shows (India time)', () => {
    expect(parseTime('10:02 PM 15/05/22', 0)).toBe(Date.UTC(2022, 4, 15, 16, 32) / 1000);
    expect(parseTime('12:30 AM 01/01/26', 0)).toBe(Date.UTC(2025, 11, 31, 19, 0) / 1000);
    expect(parseTime('5 min ago', 10000)).toBe(10000 - 300);
    expect(
      parseRows(
        "<tr ><td  title='x'></td><td><a href='/problems/AB_1' title=''>AB_1</a></td><td><span title='accepted'></span></td><td><a href='/viewsolution/42'>View</a></td></tr>",
        0,
      ),
    ).toEqual([{ id: 42, ts: 0, contest: 'PRACTICE', code: 'AB_1', result: 'accepted' }]);
  });
});
