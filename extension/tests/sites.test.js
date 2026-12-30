import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CodeChef, parseRows, parseTime, placeOf, readProject } from '../lib/codechef';
import { Codeforces, languageKey, signedQuery } from '../lib/codeforces';
import { Cses, parseList, parseResult, parseResults, parseTime as csesTime, userOf } from '../lib/cses';
import { countSolved, summary, withSummary } from '../lib/format';
import { courseFromUrl, GeeksforGeeks, reopenCourses } from '../lib/gfg';
import { GitHub } from '../lib/github';
import { LeetCode } from '../lib/leetcode';
import { emptyState } from '../lib/state';
import { runSync, sortOut } from '../lib/sync';
import { importProgress, platformView } from '../lib/views';
import { CodeChefStandIn } from './chef';
import { CsesStandIn, GfgStandIn } from './newer';
import { World } from './world';

const T0 = Date.UTC(2026, 11, 14, 20, 40) / 1000;
const KEY = { handle: 'grinder', key: 'k123', secret: 's456' };
let w, clock;

/** Codeforces' API as far as the extension uses it, checking signatures the way the real one does. */
class CodeforcesStandIn {
  subs = [];
  phases = { 1352: 'FINISHED', 2000: 'FINISHED' };
  calls = [];
  /** What a submission's page answers with, instead of the code. */
  wall = null;
  handle(url) {
    const u = new URL(url);
    const page = /^\/contest\/(\d+)\/submission\/(\d+)$/.exec(u.pathname);
    if (page) {
      this.calls.push('page');
      const s = this.subs.find((x) => x.id === Number(page[2]) && x.contestId === Number(page[1]));
      return (
        this.wall ?? {
          status: 200,
          html: `<pre id="program-source-text" class="prettyprint lang-cpp">${s.source.replaceAll('<', '&lt;')}</pre>`,
        }
      );
    }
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

let cf, cc, cs, gg;
/** Every platform checks for a person. */
let wall = false;
const fetcher = async (input, init) => {
  const url = String(input);
  const host = new URL(url).host;
  const site = {
    'codeforces.com': cf,
    'www.codechef.com': cc,
    'cses.fi': cs,
    'practiceapi.geeksforgeeks.org': gg,
    'practiceapiorigin.geeksforgeeks.org': gg,
    'www.geeksforgeeks.org': gg,
  }[host];
  if (site) {
    const r = wall ? { status: 403, html: '<title>Just a moment...</title>' } : site.handle(url, init);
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
  cs = new CsesStandIn();
  gg = new GfgStandIn();
  wall = false;
  clock = T0 + 3600;
});

const siteState = () => ({ ...emptyState(), holds: {} });
const run = (site, state, conf = {}, courses = {}) => {
  const now = () => clock;
  const sleep = async () => {};
  const [Reader, own] = {
    codeforces: [Codeforces, KEY],
    codechef: [CodeChef, { handle: 'chef' }],
    cses: [Cses, {}],
    geeksforgeeks: [GeeksforGeeks, { handle: 'grinder' }],
  }[site];
  const src = new Reader(fetcher, now, { ...own, ...conf }, sleep);
  src.courses = courses;
  const hub = new GitHub(fetcher, now, 'theTyai/GrindStuck', w.token);
  hub.summary = conf.summary ?? null;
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
    waiting: conf.waiting,
    hub,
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

describe('Codeforces without an API key', () => {
  const bare = { key: '', secret: '' };

  it('reads the code from the submission page', async () => {
    const state = siteState();
    cf.add(1, 1352, 'A', 'Sum of Round Numbers', { source: '#include <vector>\r\nint main() {}\r\n' });
    cf.add(2, 1352, 'A', 'Sum of Round Numbers', { verdict: 'WRONG_ANSWER' });
    await run('codeforces', state, bare);
    expect(state.error).toBeNull();
    expect(w.files()['codeforces/1352A-sum-of-round-numbers/solution.cpp']).toBe('#include <vector>\nint main() {}\n');
    expect(cf.calls.filter((c) => c === 'page').length).toBe(1);
    const before = cf.calls.length;
    await run('codeforces', state, bare);
    expect(cf.calls.slice(before)).not.toContain('page');
  });

  it('a check for a person, a missing sign-in and a "slow down" each say so, and nothing is lost', async () => {
    cf.add(1, 1352, 'A', 'Sum of Round Numbers');
    const state = siteState();
    cf.wall = { status: 403, html: 'Just a moment...' };
    await run('codeforces', state, bare);
    expect(state.error).toMatchObject({ kind: 'blocked', message: expect.stringMatching(/Open one of your submissions/) });
    cf.wall = { status: 200, html: '<form id="enterForm">', url: 'https://codeforces.com/enter?back=%2F' };
    await run('codeforces', state, bare);
    expect(state.error).toMatchObject({ kind: 'signin', message: expect.stringMatching(/Sign in to Codeforces/) });
    cf.wall = { status: 200, html: 'front page', url: 'https://codeforces.com/' };
    await run('codeforces', state, bare);
    expect(state.error.kind).toBe('rate');
    cf.wall = null;
    await run('codeforces', state, bare);
    expect(counts(state)).toMatchObject({ github: 1, waiting: 0 });
  });

  it('a handle that does not exist is explained', async () => {
    const state = siteState();
    await run('codeforces', state, { ...bare, handle: 'ghost' });
    expect(state.error?.message).toMatch(/no Codeforces account called "ghost"/);
  });
});

describe('CSES', () => {
  it('reads its pages: who is signed in, the list, and times in Finland', () => {
    const { html } = cs.handle('https://cses.fi/problemset/list/');
    expect(userOf(html)).toBe('grinder');
    expect(userOf('<a class="account" href="/login">Login</a>')).toBe('');
    expect(userOf('<h1>Something else</h1>')).toBeNull();
    expect(parseList(html).map((t) => [t.id, t.title, t.section, t.solved])[2]).toEqual([
      '1192',
      'Counting Rooms',
      'Graph Algorithms',
      false,
    ]);
    expect(csesTime('2026-12-15 02:10:38')).toBe(Date.UTC(2026, 11, 15, 0, 10, 38) / 1000);
    expect(csesTime('2026-07-15 02:10:38')).toBe(Date.UTC(2026, 6, 14, 23, 10, 38) / 1000);
    expect(csesTime('2026-07-15 02:10:38 +0300')).toBe(Date.UTC(2026, 6, 14, 23, 10, 38) / 1000);
    expect(parseResults('<a href="/problemset/result/5/">x<span class="task-score icon zero"></span></a>')).toEqual([]);
  });

  it('saves every solved problem with its latest accepted code, then only looks at new ones', async () => {
    const state = siteState();
    cs.add(10, '1068', T0 - 9 * 86400);
    cs.add(11, '1068', T0 - 8 * 86400, { code: 'if (a < b && c > d) {}' });
    cs.add(12, '1068', T0 - 7 * 86400, { result: 'WRONG ANSWER' });
    cs.add(13, '1192', T0 - 5 * 86400, { language: 'Python3 (PyPy3)' });
    cs.add(14, '1083', T0 - 4 * 86400, { result: 'WRONG ANSWER' });
    await run('cses', state);
    expect(state.error).toBeNull();
    const files = w.files();
    expect(files['cses/1068-weird-algorithm/solution.cpp']).toBe('if (a < b && c > d) {}\n');
    expect(files['cses/1192-counting-rooms/solution.py']).toContain('// cses 13');
    expect(paths('cses/1083')).toEqual([]);
    expect(JSON.parse(files['cses/1068-weird-algorithm/meta.json'])).toMatchObject({
      platform: 'cses',
      problem: '1068',
      url: 'https://cses.fi/problemset/task/1068',
      topics: [{ name: 'Introductory Problems' }],
      latest: { id: 11, langName: 'C++17', runtime: '0.12 s', runtimeMs: 120 },
      solves: [{ id: 10 }, { id: 11 }],
    });
    cs.log = [];
    await run('cses', state);
    expect(cs.log).toEqual(['/problemset/list/']);
    cs.add(9, '1193', T0 - 20 * 86400); // solved long ago on another computer, with a lower number
    await run('cses', state);
    expect(counts(state)).toMatchObject({ leetcode: 3, github: 3 });
  });

  it('finds an accepted submission that the problem page no longer lists', async () => {
    const state = siteState();
    cs.add(1, '1068', T0);
    for (let id = 2; id < 8; id++) cs.add(id, '1068', T0 + id, { result: 'WRONG ANSWER' });
    await run('cses', state);
    expect(w.saved()['weird-algorithm']).toBe(1);
  });

  it('a problem solved again is saved from its page, once judged, and never someone else’s', async () => {
    const state = siteState();
    cs.add(1, '1068', T0);
    await run('cses', state);
    cs.add(2, '1068', T0 + 60, { status: 'TESTING 3/10', result: '--' });
    cs.add(3, '1083', T0 + 70, { sender: 'student' });
    cs.subs.find((s) => s.id === 3).task = '1068';
    const waiting = [];
    const next = await run('cses', state, { nudges: [2, 3], waiting });
    expect([waiting, next]).toEqual([[2], clock + 30]);
    expect(w.saved()['weird-algorithm']).toBe(1);
    Object.assign(
      cs.subs.find((s) => s.id === 2),
      { status: 'READY', result: 'ACCEPTED' },
    );
    await run('cses', state, { nudges: [2] });
    expect(w.saved()['weird-algorithm']).toBe(2);
  });

  it('still reads pages whose markup changed a little', () => {
    expect(userOf('<a href="/user/77">grinder</a> <span>-</span> <a href="/logout">Logout</a>')).toBe('grinder');
    expect(userOf('<nav><a href="/login">Login</a></nav>')).toBe('');
    const list = `<h3 class="x">Graphs</h3><ul><li class="task new"><a class="t" href="https://cses.fi/problemset/task/1192/">Counting Rooms</a><span class="icon task-score full"></span></li></ul>`;
    expect(parseList(list)).toEqual([{ id: '1192', title: 'Counting Rooms', section: 'Graphs', solved: true }]);
    cs.add(5, '1068', T0, { code: 'a < b' });
    const { html } = cs.handle('https://cses.fi/problemset/result/5/');
    expect(parseResult(html.replace(' class="prettyprint linenums resize-horizontal"', '')).code).toBe('a < b');
  });

  it('signed out, as someone else, or with a changed site: it says so', async () => {
    cs.add(1, '1068', T0);
    let state = siteState();
    cs.user = '';
    await run('cses', state);
    expect(state.error).toMatchObject({ kind: 'signin', message: expect.stringMatching(/Sign in to CSES/) });
    cs.user = 'grinder';
    await run('cses', state, { username: 'other' });
    expect(state.error.kind).toBe('wrong-account');
    cs.broken = true;
    state = siteState();
    await run('cses', state);
    expect(state.error.message).toMatch(/changed its site/);
  });
});

describe('GeeksforGeeks', () => {
  it('saves what the solved list names, with difficulty, topics and the time in India', async () => {
    const state = siteState();
    gg.add('701889', 'missing-number-in-array1416', 'Missing in Array', 'Easy', T0 - 86400 * 3);
    gg.add('700050', 'old-one', 'Old One', 'School', 0);
    await run('geeksforgeeks', state);
    expect(state.error).toBeNull();
    const files = w.files();
    expect(files['geeksforgeeks/701889-missing-in-array/solution.cpp']).toBe('class Solution {} // gfg 701889\n');
    expect(JSON.parse(files['geeksforgeeks/701889-missing-in-array/meta.json'])).toMatchObject({
      platform: 'geeksforgeeks',
      difficulty: 'Medium',
      url: 'https://www.geeksforgeeks.org/problems/missing-number-in-array1416/1',
      topics: [{ name: 'Arrays' }, { name: 'Searching' }],
      latest: { solvedAt: new Date((T0 - 86400 * 3) * 1000).toISOString().replace('.000Z', 'Z'), langName: 'C++' },
    });
    expect(files['geeksforgeeks/701889-missing-in-array/README.md']).toContain('Medium · Arrays, Searching');
    // Without a time in the list, the submission's own time is used.
    expect(JSON.parse(files['geeksforgeeks/700050-old-one/meta.json']).latest.solvedAt).toMatch(/^2026-12-/);
    const before = w.history().length;
    await run('geeksforgeeks', state);
    await run('geeksforgeeks', siteState());
    expect(w.history().length).toBe(before);
  });

  it('signed out, as someone else, or with a changed site: it says so and saves nothing', async () => {
    gg.add('701889', 'missing', 'Missing', 'Easy', T0);
    let state = siteState();
    gg.signedIn = false;
    await run('geeksforgeeks', state);
    expect(state.error).toMatchObject({ kind: 'signin', message: expect.stringMatching(/Sign in to GeeksforGeeks/) });
    gg.signedIn = true;
    gg.problems[0].owner = 'someone';
    await run('geeksforgeeks', state);
    expect(state.error.message).toMatch(/signed in to GeeksforGeeks as "someone"/);
    gg.broken = true;
    state = siteState();
    await run('geeksforgeeks', state);
    expect(state.error.message).toMatch(/changed its site/);
    expect(paths('geeksforgeeks/')).toEqual([]);
  });
});

describe('when a platform is having a bad day', () => {
  const add = () => gg.add('701889', 'missing', 'Missing', 'Easy', T0);
  const saved = () => paths('geeksforgeeks/').length === 3;

  it('GeeksforGeeks: a short outage, a host that is down, a moved list or another shape changes nothing', async () => {
    for (const trouble of [{ outages: 2 }, { down: 'practiceapi' }, { moved: true }, { plain: true }]) {
      w = new World();
      gg = Object.assign(new GfgStandIn(), trouble);
      add();
      const state = siteState();
      await run('geeksforgeeks', state);
      expect([trouble, state.error, state.failures, saved()]).toEqual([trouble, null, {}, true]);
    }
  });

  it('a long outage is said, and made up for later', async () => {
    add();
    gg.outages = 1e9;
    const state = siteState();
    await run('geeksforgeeks', state);
    expect(state.error).toMatchObject({ kind: 'network', message: expect.stringMatching(/GeeksforGeeks answered with error 502/) });
    gg.outages = 0;
    await run('geeksforgeeks', state);
    expect([state.error, saved()]).toEqual([null, true]);
  });

  // Seen by Yash on 30 December 2026: the import stood still at 97 %, with "GeeksforGeeks refused to answer".
  const denied = { status: 403, body: { error: { code: 403, message: 'Permission Denied.' } } };
  const many = (n) => {
    for (let i = 1; i <= n; i++) gg.add(String(700000 + i), `p${i}`, `Problem ${i}`, 'Easy', T0 - 86400 * (40 - i));
  };
  const savedCount = () => Object.keys(w.files()).filter((p) => /^geeksforgeeks\/.*meta\.json$/.test(p)).length;

  it('GeeksforGeeks: one problem it won’t show is left out, and all others are saved', async () => {
    many(12);
    gg.refuses.p1 = denied;
    const state = siteState();
    const next = await run('geeksforgeeks', state);
    expect([state.error, savedCount()]).toEqual([null, 11]);
    const [failure] = Object.values(state.failures);
    expect(failure.message).toMatch(/"Permission Denied\."/);
    // Later, not at once, and only that one.
    expect(next).toBeGreaterThanOrEqual(clock + 300);
    const view = platformView('geeksforgeeks', state, { now: clock, clock: String });
    expect(view).toMatchObject({ tone: 'ok', text: expect.stringMatching(/1 problem couldn't be read/) });
    expect(view.fix.href).toBe('https://www.geeksforgeeks.org/problems/p1/1');
    expect(importProgress({ repo: 'a/b', site: { state: 'current' } }, [view])).toMatchObject({ done: true, stuck: false });
    gg.log = [];
    await run('geeksforgeeks', state);
    expect(gg.log).toEqual(['/api/vr/user/problems/submissions/']);
    gg.refuses = {};
    clock += 90000;
    await run('geeksforgeeks', state);
    expect([savedCount(), state.failures]).toEqual([12, {}]);
  });

  it('GeeksforGeeks: refusing one after the other, it is asked no more for now, and what it did show is saved', async () => {
    many(30);
    for (let i = 3; i <= 30; i++) gg.refuses[`p${i}`] = denied;
    const state = siteState();
    await run('geeksforgeeks', state);
    expect(savedCount()).toBe(2);
    expect(gg.log.filter((p) => p.endsWith('/submissions/user/')).length).toBe(7);
    expect(state.error).toMatchObject({ kind: 'refused', message: expect.stringMatching(/"Permission Denied\."/) });
    const view = platformView('geeksforgeeks', state, { now: clock, clock: String });
    expect(view.fix.href).toMatch(/^https:\/\/www\.geeksforgeeks\.org\//);
    // Another platform's upload isn't marked red for it.
    const { steps } = importProgress({ repo: 'a/b' }, [view]);
    expect(steps.find((s) => s.id === 'geeksforgeeks').tone).toBe('bad');
    expect(steps.find((s) => s.id === 'upload').tone).not.toBe('bad');
  });

  it('GeeksforGeeks: problems of a course are settled, not missing, and not asked for again', async () => {
    many(23);
    for (let i = 1; i <= 9; i++) gg.courses[`p${i}`] = { batch: 'cpp-basics', track: 'intro' };
    const state = siteState();
    expect(await run('geeksforgeeks', state)).toBe(0);
    expect([state.error, savedCount()]).toEqual([null, 14]);
    const view = platformView('geeksforgeeks', state, { now: clock, clock: String });
    expect(view).toMatchObject({ tone: 'ok', notes: [], fix: null, text: expect.stringMatching(/access to 9 problems/) });
    expect(view.counts).toMatchObject({ github: 14, leetcode: 14, failed: 0, unread: 0, course: 9 });
    expect(view.course[0]).toMatchObject({ title: 'Problem 1', url: 'https://www.geeksforgeeks.org/problems/p1/1' });
    expect(importProgress({ repo: 'a/b', site: { state: 'current' } }, [view])).toMatchObject({ done: true, stuck: false, total: 14 });
    clock += 30 * 86400;
    gg.log = [];
    await run('geeksforgeeks', state);
    expect(gg.log).toEqual(['/api/vr/user/problems/submissions/']);
    // Solved again: that is a new solve, and looked at.
    gg.problems[0].ts = clock - 60;
    await run('geeksforgeeks', state);
    expect(gg.log).toContain('/api/latest/problems/p1/submissions/user/');
    expect(sortOut(state, { importSince: 0 }, {}, clock).counts.course).toBe(9);
  });

  // Yash, 30 December 2026, 2.2.1: with only refused problems left, the platform turned red and was tried again every minute.
  it('GeeksforGeeks: with only refused problems left it never turns red, run after run', async () => {
    many(23);
    for (let i = 1; i <= 9; i++) gg.courses[`p${i}`] = { batch: 'b', track: 't' };
    let state = siteState();
    // What 2.2.1 left behind: 14 saved, the refused ones marked to be tried again, and the platform stopped.
    await run('geeksforgeeks', state);
    for (const f of Object.values(state.failures)) {
      Object.assign(f, { tries: 1, nextAt: 0, refused: true, unread: true });
      delete f.course;
    }
    state.error = { kind: 'refused', message: 'x', tries: 1, nextAt: clock, step: '', at: clock };
    const asked = () => gg.log.filter((p) => /\/latest\//.test(p)).length;
    for (const what of ['first run', 'next run', 'restart', 'Sync now']) {
      if (what === 'restart') state = JSON.parse(JSON.stringify(state));
      if (what === 'Sync now') for (const f of Object.values(state.failures)) f.nextAt = 0;
      gg.log = [];
      const next = await run('geeksforgeeks', state);
      expect([what, state.error, next, savedCount()]).toEqual([what, null, 0, 14]);
      expect(platformView('geeksforgeeks', state, { now: clock, clock: String }).tone).toBe('ok');
      if (what !== 'first run') expect(asked()).toBe(0);
      clock += 60;
    }
    gg.add('800000', 'fresh', 'Fresh', 'Easy', clock - 30);
    await run('geeksforgeeks', state);
    expect([state.error, savedCount()]).toEqual([null, 15]);
  });

  it('GeeksforGeeks: once its course was seen, a problem is read the way the course page reads it', async () => {
    many(3);
    gg.courses = { p1: { batch: 'cpp-basics', track: 'intro' }, p2: { batch: 'other', track: 'x' } };
    const state = siteState();
    await run('geeksforgeeks', state);
    expect(savedCount()).toBe(1);
    const seen = courseFromUrl(
      'https://practiceapi.geeksforgeeks.org/api/latest/problems/p1/hints/?batch_slug=cpp-basics&track_slug=intro',
    );
    expect(seen).toEqual({ path: 'p1', batch: 'cpp-basics', track: 'intro' });
    // The second one is another course: GeeksforGeeks says no there too, and that is that.
    const courses = { p1: seen, p2: { batch: 'cpp-basics', track: 'intro' } };
    reopenCourses(state, courses);
    await run('geeksforgeeks', state, {}, courses);
    expect(savedCount()).toBe(2);
    expect(sortOut(state, { importSince: 0 }, {}, clock).counts).toMatchObject({ course: 1, github: 2 });
    gg.log = [];
    reopenCourses(state, courses);
    await run('geeksforgeeks', state, {}, courses);
    expect(gg.log.length).toBe(1);
  });

  // Yash's nine, as the site had them on 30 December 2026: their pages redirect to a public copy, several to the same one.
  it('GeeksforGeeks: a retired problem is read at the address its page redirects to', async () => {
    many(4);
    gg.copies = { p1: { to: 'while-loop', keeps: true }, p2: { to: 'while-loop', keeps: true }, p3: { to: 'start-coding-1' } };
    // Another solve on the copy itself must not be taken for the old one.
    gg.add('704474', 'start-coding-1', 'Start Coding', 'Basic', T0 - 50);
    const state = siteState();
    await run('geeksforgeeks', state);
    const code = (n) => Object.entries(w.files()).find(([p]) => p.includes(`/${n}-`) && /\.cpp$/.test(p))?.[1];
    expect(state.error).toBeNull();
    expect(code(700001)).toContain('gfg 700001');
    expect(code(700002)).toContain('gfg 700002');
    expect(code(700003)).toBeUndefined();
    expect(code(704474)).toContain('gfg 704474');
    const view = platformView('geeksforgeeks', state, { now: clock, clock: String });
    expect([view.tone, view.course.length]).toEqual(['ok', 1]);
    expect(view.course[0].why).toMatch(/moved/);
    // Looked for once, not on every sync.
    gg.log = [];
    reopenCourses(state, {});
    await run('geeksforgeeks', state);
    expect(gg.log.length).toBe(1);
  });

  it('GeeksforGeeks: what 2.2.2 set aside is looked at once more', async () => {
    many(2);
    gg.copies = { p1: { to: 'p1-new', keeps: true } };
    const state = siteState();
    await run('geeksforgeeks', { ...state });
    const id = Number(Object.keys(state.accepted)[0]);
    state.failures[id] = { tries: 1, nextAt: 0, message: 'm', unread: true, refused: true, course: true };
    reopenCourses(state, {});
    expect(state.failures[id].course).toBe(false);
  });

  it('GeeksforGeeks: only a course page names a course', () => {
    const at = (rest) => courseFromUrl(`https://practiceapiorigin.geeksforgeeks.org/api/latest/problems/${rest}`);
    expect(at('p1/?track_slug=x')).toBeNull();
    expect(at('p1/')).toBeNull();
    expect(at('submission/submit/result/?batch_slug=b&track_slug=t')).toBeNull();
    expect(at('submissions/123/?batch_slug=b')).toBeNull();
    expect(at('p1/submissions/user/?batch_slug=b')).toEqual({ path: 'p1', batch: 'b', track: '' });
  });

  it('GeeksforGeeks: each refusal says what it is', async () => {
    const say = async (answer) => {
      many(1);
      gg.refuses.p1 = answer;
      const state = siteState();
      await run('geeksforgeeks', state);
      return state.error;
    };
    expect(await say({ status: 403, body: { error: { message: 'Session Expired' } } })).toMatchObject({ kind: 'signin' });
    expect(await say({ status: 401, body: {} })).toMatchObject({ kind: 'signin' });
  });

  it('GeeksforGeeks: an error page for one problem leaves out that one, two in a row stop it', async () => {
    const page = { status: 403, html: '<h1>403 Forbidden</h1>' };
    many(6);
    gg.refuses = { p2: page };
    let state = siteState();
    await run('geeksforgeeks', state);
    expect([state.error, savedCount()]).toEqual([null, 5]);
    gg.refuses = Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`p${i}`, page]));
    w = new World();
    gg.log = [];
    state = siteState();
    await run('geeksforgeeks', state);
    expect(state.error).toMatchObject({ kind: 'refused', message: expect.stringMatching(/error 403/) });
    expect(gg.log.filter((p) => p.endsWith('/submissions/user/')).length).toBe(2);
  });

  it('CodeChef: a short outage changes nothing', async () => {
    cc.add(1, 'BEAUTY_SUM');
    const real = cc.handle.bind(cc);
    let outages = 2;
    cc.handle = (url) => (outages-- > 0 ? { status: 503, body: {} } : real(url));
    const state = siteState();
    await run('codechef', state);
    expect([state.error, paths('codechef/').length]).toEqual([null, 3]);
  });

  it('a check for a person is never passed: it is explained, with a link to the site', async () => {
    wall = true;
    for (const site of ['cses', 'geeksforgeeks']) {
      const state = siteState();
      await run(site, state);
      expect(state.error).toMatchObject({ kind: 'blocked', message: expect.stringMatching(/check that a person is there/) });
      expect(platformView(site, state, { now: clock, clock: String }).fix.href).toMatch(/^https:\/\/(cses\.fi|www\.geeksforgeeks\.org)\//);
    }
  });

  it('nothing found under a username asks whether it is the right one', () => {
    const state = { ...siteState(), lastOk: clock, fullScanDone: true };
    expect(platformView('geeksforgeeks', state, { handle: 'typo', now: clock, clock: String }).text).toMatch(
      /Is "typo" the right username/,
    );
    expect(platformView('cses', state, { now: clock, clock: String }).text).toBe('No accepted solves on CSES yet.');
  });
});

describe('the summary in the README', () => {
  const block = summary({ leetcode: 2, cses: 1 }, 'https://me.dev/');

  it('counts folders, and keeps everything the person wrote', () => {
    expect(
      countSolved(['leetcode/0001-two-sum/meta.json', 'leetcode/0001-two-sum/solution.py', 'cses/1068-x/meta.json', 'a/meta.json']),
    ).toEqual({
      leetcode: 1,
      cses: 1,
    });
    expect(block).toContain('| **Total** | **3** |');
    expect(block).toContain('[See them on my portfolio](https://me.dev/)');
    const mine = '# Me\n\nHello.\n';
    const once = withSummary(mine, block);
    expect(once.startsWith('# Me\n\nHello.\n\n<!-- solvecommit:start -->')).toBe(true);
    expect(withSummary(once, block)).toBe(once);
    expect(withSummary(once, '')).toBe(mine);
    const around = `Above\n\n${block}\n\nBelow\n`;
    expect(withSummary(around, summary({ cses: 9 }))).toMatch(/^Above\n\n<!--[\s\S]*\*\*9\*\*[\s\S]*-->\n\nBelow\n$/);
    expect(withSummary(around, '')).toBe('Above\n\nBelow\n');
    expect(withSummary('a <!-- solvecommit:start --> b', block)).toBe('a <!-- solvecommit:start --> b');
  });

  it('goes up in the same commit as the solve, and only when asked for', async () => {
    cs.add(1, '1068', T0);
    await run('cses', siteState());
    expect(w.files()['README.md']).toBe('# GrindStuck\n');
    cs.add(2, '1192', T0 + 5);
    const before = w.history().length;
    await run('cses', siteState(), { summary: { siteUrl: '' } });
    expect(w.history().length).toBe(before + 1);
    expect(w.files()['README.md']).toMatch(/^# GrindStuck\n\n<!--[\s\S]*\| \[CSES\]\(cses\) \| 2 \|/);
    const hub = new GitHub(fetcher, () => clock, 'theTyai/GrindStuck', w.token);
    await hub.setSummary(false);
    expect(w.files()['README.md']).toBe('# GrindStuck\n');
  });
});
