import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { codeforcesRating, readProfile } from '../scripts/profile.mjs';
import { topicNames } from '../src/topics.js';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Builds the data of a made-up repo: { 'codeforces/1A-x': meta }. */
function build(folders) {
  const repo = mkdtempSync(join(tmpdir(), 'site-'));
  for (const part of ['scripts', 'src', 'package.json']) cpSync(join(site, part), join(repo, 'site', part), { recursive: true });
  for (const [folder, meta] of Object.entries(folders)) {
    mkdirSync(join(repo, folder), { recursive: true });
    writeFileSync(join(repo, folder, 'meta.json'), typeof meta === 'string' ? meta : JSON.stringify(meta));
    writeFileSync(join(repo, folder, 'solution.cpp'), '');
  }
  execFileSync(process.execPath, [join(repo, 'site/scripts/build-data.mjs')], { env: { ...process.env, SITE_REPO: 'me/x', SITE_TIME_ZONE: '' }, stdio: 'pipe' });
  return JSON.parse(readFileSync(join(repo, 'site/public/data/index.json'), 'utf8')).problems;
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
