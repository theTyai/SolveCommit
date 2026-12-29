import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { codeforcesRating, readProfile, readSettings } from '../scripts/profile.mjs';
import { badgeOf, lately, languages, levelNames, levelsOf, platformCounts, platformRows, ratingRows, search, topicGroups, weekdays, years } from '../src/stats.js';
import { topicNames } from '../src/topics.js';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Builds the data of a made-up repo: { 'codeforces/1A-x': meta }. Returns its problems, or everything with `whole`. */
function build(folders, { profile, whole = false } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'site-'));
  for (const part of ['scripts', 'src', 'package.json']) cpSync(join(site, part), join(repo, 'site', part), { recursive: true });
  for (const [folder, meta] of Object.entries(folders)) {
    mkdirSync(join(repo, folder), { recursive: true });
    writeFileSync(join(repo, folder, 'meta.json'), typeof meta === 'string' ? meta : JSON.stringify(meta));
    writeFileSync(join(repo, folder, 'solution.cpp'), `// ${folder}\n`);
  }
  if (profile) writeFileSync(join(repo, 'solvecommit.json'), JSON.stringify(profile));
  execFileSync(process.execPath, [join(repo, 'site/scripts/build-data.mjs')], { env: { ...process.env, SITE_REPO: 'me/x', SITE_TIME_ZONE: '' }, stdio: 'pipe' });
  const data = JSON.parse(readFileSync(join(repo, 'site/public/data/index.json'), 'utf8'));
  return whole ? { ...data, out: join(repo, 'site/public') } : data.problems;
}
const solved = (...times) => ({ solves: times.map((solvedAt) => ({ solvedAt })) });

test('an empty repo builds', () => assert.deepEqual(build({}), []));

test('all three platforms, newest first, with days in UTC', () => {
  const all = build({
    'leetcode/0001-two-sum': { number: 1, slug: 'two-sum', title: 'Two Sum', difficulty: 'Easy', topics: [{ name: 'Array' }], ...solved('2026-12-17T23:59:00Z', '2026-12-18T00:01:00Z') },
    'codeforces/1296A-odd': { problem: '1296A', title: 'Odd', rating: 800, topics: [{ name: 'dp' }], ...solved('2026-12-20T01:00:00Z') },
    'codechef/ABC7-ab': { problem: 'ABC7', title: 'AB', rating: null, topics: [{ name: 'start233' }], ...solved('2026-12-19T01:00:00Z') },
  });
  assert.deepEqual(all.map((p) => p.id), ['codeforces:1296A', 'codechef:ABC7', 'leetcode:1']);
  assert.deepEqual(all.map((p) => p.url), ['https://codeforces.com/problemset/problem/1296/A', 'https://www.codechef.com/problems/ABC7', 'https://leetcode.com/problems/two-sum/']);
  assert.deepEqual(all.map((p) => p.rating ?? p.difficulty ?? null), [800, null, 'Easy']);
  assert.deepEqual(all[2].days, ['2026-12-17', '2026-12-18']);
  assert.equal(all[0].folder, 'codeforces/1296A-odd');
});

test('one platform on its own, and a broken meta.json is skipped', () => {
  assert.equal(build({ 'codechef/ABC7-ab': { problem: 'ABC7', ...solved('2026-12-19T01:00:00Z') }, 'codechef/BAD-x': '{' }).length, 1);
});

test("a problem carries its code and only what is known about it", () => {
  const latest = { ext: 'cpp', langName: 'C++', runtime: '0 ms', runtimeBeats: 100, memory: null };
  const data = build({ 'leetcode/0001-two-sum': { number: 1, title: 'Two Sum', difficulty: 'Easy', latest, ...solved('2026-12-17T10:00:00Z', '2026-12-18T10:00:00Z') } }, { whole: true });
  const [p] = data.problems;
  assert.deepEqual([p.runtime, p.runtimeBeats, 'memory' in p, 'contest' in p, p.solves], ['0 ms', 100, false, false, 2]);
  assert.equal(readFileSync(join(data.out, p.code), 'utf8'), '// leetcode/0001-two-sum\n');
  assert.equal(data.title, 'me');
});

test('the settings in solvecommit.json: title, time zone, and no code', () => {
  const site = { title: 'My solutions', showCode: false, timeZone: 'Asia/Kolkata' };
  const data = build({ 'leetcode/0001-two-sum': { number: 1, ...solved('2026-12-17T20:00:00Z') } }, { whole: true, profile: { name: 'Ada', site } });
  assert.deepEqual([data.title, data.timeZone, data.profile.name, data.problems[0].days], ['My solutions', 'Asia/Kolkata', 'Ada', ['2026-12-18']]);
  assert.equal(data.problems[0].code, undefined);
  assert.equal(existsSync(join(data.out, 'data/code/leetcode-1.txt')), false);
  const root = mkdtempSync(join(tmpdir(), 'site-'));
  writeFileSync(join(root, 'solvecommit.json'), JSON.stringify({ site: { timeZone: 'Mars/Base' } }));
  assert.deepEqual(readSettings(root), { title: '', showCode: true, timeZone: '' });
});

test('search, filters, sorting and the counts', () => {
  const problems = build({
    'leetcode/0001-two-sum': { number: 1, title: 'Two Sum', difficulty: 'Easy', topics: [{ name: 'Array' }], latest: { langName: 'C++' }, ...solved('2026-12-17T10:00:00Z') },
    'leetcode/0004-median': { number: 4, title: 'Median', difficulty: 'Hard', topics: [{ name: 'Array' }], latest: { langName: 'Python3' }, ...solved('2026-12-18T10:00:00Z') },
    'codeforces/71A-long-words': { problem: '71A', title: 'Long Words', rating: 800, topics: [{ name: 'strings' }], latest: { langName: 'C++20 (GCC 13-64)' }, ...solved('2026-12-21T10:00:00Z') },
  });
  const index = { problems, platform: null, levels: levelsOf(problems) };
  const ids = (query) => search(index, query).map((p) => p.id);
  assert.deepEqual(ids({}), ['codeforces:71A', 'leetcode:4', 'leetcode:1']);
  assert.deepEqual(ids({ text: 'sum two' }), ['leetcode:1']);
  assert.deepEqual(ids({ text: '71a' }), ['codeforces:71A']);
  assert.deepEqual(ids({ text: 'nothing' }), []);
  assert.deepEqual(ids({ level: 'Hard' }), ['leetcode:4']);
  assert.deepEqual(ids({ level: 'Under 1000' }), ['codeforces:71A']);
  assert.deepEqual(ids({ topic: 'Array', lang: 'C++' }), ['leetcode:1']);
  assert.deepEqual(ids({ sort: 'oldest' }), ['leetcode:1', 'leetcode:4', 'codeforces:71A']);
  assert.deepEqual(languages(index), [['C++', 2], ['Python', 1]]);
  assert.deepEqual(platformCounts(index).map((r) => r.count), [2, 1]);
  assert.equal(ratingRows(index).reduce((n, r) => n + r.count, 0), 1);
  assert.deepEqual(weekdays(index).filter((d) => d.count).map((d) => d.name), ['Monday', 'Thursday', 'Friday']);
});

test('CSES and GeeksforGeeks: sections as topics, words for difficulty, and none where there is none', () => {
  const problems = build({
    'cses/1068-weird-algorithm': { problem: '1068', title: 'Weird Algorithm', topics: [{ name: 'Introductory Problems' }], ...solved('2026-12-20T10:00:00Z') },
    'geeksforgeeks/703001-zero': { problem: '703001', title: 'Zero', path: 'zero12', difficulty: 'Basic', topics: [{ name: 'Mathematical' }, { name: 'Algorithms' }], ...solved('2026-12-21T10:00:00Z') },
    'codeforces/71A-long-words': { problem: '71A', title: 'Long Words', rating: 800, ...solved('2025-12-21T10:00:00Z') },
  });
  const index = { problems, today: '2026-12-22', levels: levelsOf(problems) };
  assert.deepEqual(problems.map((p) => [p.id, p.topics, p.difficulty ?? p.rating]), [['geeksforgeeks:703001', ['Math'], 'Basic'], ['cses:1068', ['Basics'], undefined], ['codeforces:71A', [], 800]]);
  assert.deepEqual(problems.map((p) => p.url), ['https://www.geeksforgeeks.org/problems/zero12/1', 'https://cses.fi/problemset/task/1068', 'https://codeforces.com/problemset/problem/71/A']);
  assert.deepEqual(problems.map((p) => badgeOf(p).label), ['Basic', '—', '800']);
  assert.deepEqual(index.levels.list.map((l) => l.name), ['Easy', 'Medium', 'Hard', 'Rated', 'Unrated']);
  assert.deepEqual(levelsOf(problems.filter((p) => p.platform === 'cses')).list.map((l) => l.name), ['Unrated']);
  assert.deepEqual(levelNames(index), ['Easy', 'Under 1000', 'Unrated']);
  assert.deepEqual(search(index, { level: 'Easy' }).map((p) => p.number), ['703001']);
  assert.deepEqual([years(index), search(index, { year: '2025' }).length], [['2026', '2025'], 1]);
  assert.deepEqual(platformRows(index).map((r) => [r.id, r.count, r.last]), [['codeforces', 1, '2025-12-21'], ['cses', 1, '2026-12-20'], ['geeksforgeeks', 1, '2026-12-21']]);
  assert.equal(topicGroups(index).at(-1).name, 'Other');
});

test('the last week and this month beside the last one, also in January', () => {
  const p = (...days) => ({ id: days.join(), platform: 'cses', topics: [], days });
  const problems = [p('2026-12-03'), p('2026-12-20'), p('2027-01-04'), p('2026-11-01', '2027-01-05')];
  const now = lately({ problems, today: '2027-01-05', levels: levelsOf(problems) });
  assert.deepEqual(now.week.map((d) => d.count), [0, 0, 0, 0, 0, 1, 1]);
  assert.equal(now.week[0].date, '2026-12-30');
  // Solved again is not new, and December counts only up to the 5th.
  assert.deepEqual([now.thisMonth, now.lastMonth], [1, 1]);
});

test('a monthly goal is a sensible number or left out', () => {
  assert.equal(profileOf({ name: 'Ada', goal: '30' }).goal, 30);
  for (const goal of ['', 'many', -1, 2.5, 99999]) assert.equal('goal' in profileOf({ name: 'Ada', goal }), false);
});

test('topics share one name, and contest codes are left out', () => {
  assert.deepEqual(topicNames('codeforces', ['dp', 'sortings', '*special', 'something new']), ['Dynamic Programming', 'Sorting', 'something new']);
  assert.deepEqual(topicNames('codechef', ['cakewalk', 'start233', 'binary-search', 'Mathematics', 'math']), ['Binary Search', 'Math']);
  assert.deepEqual(topicNames('leetcode', ['Trie']), ['Trie']);
});

/** A repo with this solvecommit.json. */
function profileOf(file, repo = 'me/x') {
  const root = mkdtempSync(join(tmpdir(), 'site-'));
  if (file) writeFileSync(join(root, 'solvecommit.json'), typeof file === 'string' ? file : JSON.stringify(file));
  return readProfile(root, repo);
}

test('without a profile the owner of the repo is shown', () => {
  const owner = { name: 'me', bio: '', avatar: 'https://github.com/me.png?size=160', codeforces: '', links: [{ id: 'github', label: 'GitHub', url: 'https://github.com/me' }] };
  assert.deepEqual(profileOf(null), owner);
  assert.deepEqual(profileOf('{ broken'), owner);
  assert.equal(profileOf(null, null), null);
});

test('a profile becomes links, and only safe ones', () => {
  const p = profileOf({ name: ' Ada ', leetcode: 'ada', codeforces: 'ada.l', website: 'javascript:alert(1)', linkedin: 'https://www.linkedin.com/in/ada', x: 'a b', avatar: 'http://x.y/z.png', bio: 5 });
  assert.equal(p.name, 'Ada');
  assert.equal(p.bio, '');
  assert.equal(p.avatar, 'https://github.com/me.png?size=160');
  assert.deepEqual(profileOf({ name: 'Ada', cses: '77', geeksforgeeks: 'ada' }).links.map((l) => l.url), ['https://cses.fi/user/77', 'https://www.geeksforgeeks.org/user/ada/', ]);
  assert.deepEqual(p.links.map((l) => l.url), ['https://leetcode.com/u/ada/', 'https://codeforces.com/profile/ada.l', 'https://www.linkedin.com/in/ada']);
});

test('the Codeforces rating never stops a build', async () => {
  const answer = (body) => async () => ({ json: async () => body });
  assert.equal(await codeforcesRating('ada', answer({ result: [{ rating: 1423, rank: 'specialist' }] })), '1423, specialist');
  assert.equal(await codeforcesRating('ada', answer({ result: [{}] })), null);
  assert.equal(await codeforcesRating('ada', answer({ status: 'FAILED' })), null);
  assert.equal(await codeforcesRating('ada', async () => { throw new Error('offline'); }), null);
  assert.equal(await codeforcesRating(''), null);
});
