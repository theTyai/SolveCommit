import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CodeChef, parseRows, parseTime } from '../lib/codechef';
import { Codeforces, languageKey, signedQuery } from '../lib/codeforces';
import { GitHub } from '../lib/github';
import { LeetCode } from '../lib/leetcode';
import { emptyState } from '../lib/state';
import { runSync, sortOut } from '../lib/sync';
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

/** CodeChef's pages as far as the extension reads them. Solution links only show for your own submissions while signed in. */
class CodeChefStandIn {
  subs = [];
  signedIn = true;
  running = [];
  perPage = 3;
  /** How many of the next requests are answered with "slow down". */
  limited = 0;
  waits = [];
  handle(url) {
    const u = new URL(url);
    if (this.limited > 0) {
      this.limited--;
      return { status: 429, body: {} };
    }
    const ok = (body) => ({ status: 200, body });
    if (u.pathname === '/recent/user') {
      if (u.searchParams.get('user_handle') !== 'chef') return ok({ max_page: 0, content: null });
      const all = [...this.subs].sort((a, b) => b.id - a.id);
      const pages = Math.max(1, Math.ceil(all.length / this.perPage));
      const page = Math.min(Number(u.searchParams.get('page')), pages - 1);
      const rows = all.slice(page * this.perPage, (page + 1) * this.perPage).map((s) => {
        const link = this.signedIn
          ? `<a  class = 'centered' href='/viewsolution/${s.id}' target='_blank'>View</a>`
          : "<a class='disabled'>View</a>";
        const path = s.contest === 'PRACTICE' ? `/problems/${s.code}` : `/${s.contest}/problems/${s.code}`;
        return `<tr ><td  title='10:02 PM 15/12/26'><span class='tooltips'></span></td><td  title='${s.code}'><a href='${path}' title='' target='_blank'>${s.code}</a></td><td  title='(100)'><span title='${s.result}'style='display: flex;'></span></td><td  title='C++'>C++</td><td class="centered" title='View'>${link}</td></tr>`;
      });
      return ok({
        max_page: pages,
        content: `<table class="dataTable"><thead><tr><th>Time</th></tr></thead><tbody>${rows.join('')}</tbody></table>`,
      });
    }
    let m;
    if ((m = /^\/api\/contests\/([A-Z0-9]+)\/problems\/(\w+)$/.exec(u.pathname))) {
      if (m[1] === 'PRACTICE' && this.running.some((c) => this.subs.some((s) => s.code === m[2] && s.contest.startsWith(c.code))))
        return ok({ status: 'error' });
      return ok({
        status: 'success',
        problem_code: m[2],
        problem_name: m[2] === 'BEAUTY_SUM' ? 'Beauty Sum' : `Problem ${m[2]}`,
        difficulty_rating: '1402',
        problem_author: 'setter_9',
        user_tags: ['Greedy', 'setter_9'],
        computed_tags: ['Algorithms'],
      });
    }
    const s = (m = /\/api\/submission-(details|code)\/(\d+)$/.exec(u.pathname)) && this.subs.find((x) => x.id === Number(m[2]));
    if (m && (!s || !this.signedIn)) return { status: 404, body: { status: 'error', message: 'Submission Not Found' } };
    if (m && m[1] === 'details')
      return ok({
        status: 'success',
        data: {
          other_details: {
            submissionId: String(s.id),
            problemCode: s.code,
            submissionDate: (T0 + s.id) * 1000,
            languageShortName: 'C++',
            submissionMemory: '6.9M',
            submissionTime: '0.91',
            difficultyRating: '1402',
          },
        },
      });
    if (m)
      return ok({
        status: 'success',
        data: { code: `// chef ${s.id}`, language: { short_name: 'C++', extension: 'cpp', full_name: 'C++ 17' } },
      });
    if (u.pathname === '/api/list/contests/all')
      return ok({
        status: 'success',
        present_contests: this.running.map((c) => ({ contest_code: c.code, contest_end_date_iso: new Date(c.end * 1000).toISOString() })),
      });
    return { status: 404, body: { status: 'error' } };
  }
  add(id, code, result = 'accepted', contest = 'PRACTICE') {
    this.subs.push({ id, code, result, contest });
  }
}

let cf, cc;
const fetcher = async (input, init) => {
  const url = String(input);
  const host = new URL(url).host;
  if (host === 'codeforces.com' || host === 'www.codechef.com') {
    const r = (host === 'codeforces.com' ? cf : cc).handle(url);
    return new Response(JSON.stringify(r.body), { status: r.status });
  }
  return w.fetch(input, init);
};

beforeEach(() => {
  w = new World();
  cf = new CodeforcesStandIn();
  cc = new CodeChefStandIn();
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
    cc.add(15, 'MINIMIZESIN', 'accepted', 'COOK144A');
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
    cc.signedIn = false;
    const state = siteState();
    await run('codechef', state);
    expect(state.error).toMatchObject({ kind: 'signin', message: expect.stringMatching(/Sign in to CodeChef in this browser as "chef"/) });
    cc.signedIn = true;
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
    cc.running = [{ code: 'START270', end: clock + 3600 }];
    cc.add(20, 'LIVE1', 'accepted', 'START270A');
    const state = siteState();
    const next = await run('codechef', state);
    expect(paths('codechef/')).toEqual([]);
    expect(counts(state).held).toBe(1);
    expect(next).toBe(clock + 3600 + 600);
    cc.running = [];
    clock = next;
    await run('codechef', state);
    expect(paths('codechef/LIVE1').length).toBe(3);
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
