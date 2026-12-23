/**
 * Reads the meta.json of every problem folder in ../leetcode, ../codeforces and ../codechef and writes the
 * site's data to public/data/index.json: every problem with the days it was solved on. Any of the three may
 * be missing. Days start at 00:00 UTC on all of them, as on LeetCode. SITE_TIME_ZONE picks another zone.
 * If a meta.json has no solve times, the folder's git commit dates are used.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeforcesRating, readProfile } from './profile.mjs';
import { LEETCODE_ZONE, dayIn } from '../src/day.js';
import { topicNames } from '../src/topics.js';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '../..');
const PLATFORMS = ['leetcode', 'codeforces', 'codechef'];
const OUT = resolve(here, '../public/data');
const TIME_ZONE = process.env.SITE_TIME_ZONE || LEETCODE_ZONE;

function gitDates(folder) {
  try {
    return execFileSync('git', ['log', '--format=%aI', '--', folder], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * owner/name for links to GitHub. SITE_REPO overrides it; on GitHub Actions and Vercel it
 * comes from the build's own variables; otherwise from the git remote.
 */
function repoName() {
  const env = process.env;
  if (env.SITE_REPO) return env.SITE_REPO;
  if (env.GITHUB_REPOSITORY) return env.GITHUB_REPOSITORY;
  if (env.VERCEL_GIT_PROVIDER === 'github' && env.VERCEL_GIT_REPO_OWNER && env.VERCEL_GIT_REPO_SLUG) return `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}`;
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return /github\.com[:/]([^/]+\/[^/.]+)/.exec(url)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** The branch solution links point at. SITE_BRANCH overrides it. */
function branchName() {
  if (process.env.SITE_BRANCH) return process.env.SITE_BRANCH;
  if (process.env.GITHUB_REF_NAME && process.env.GITHUB_REF_TYPE === 'branch') return process.env.GITHUB_REF_NAME;
  if (process.env.VERCEL_GIT_COMMIT_REF) return process.env.VERCEL_GIT_COMMIT_REF;
  try {
    return execFileSync('git', ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().replace(/^origin\//, '') || 'main';
  } catch {
    return 'main';
  }
}

/** The problem's own page, for a meta.json without a link. */
function pageOf(platform, meta, number) {
  if (platform === 'codeforces') return `https://codeforces.com/problemset/problem/${String(number).replace(/^(\d+)/, '$1/')}`;
  if (platform === 'codechef') return `https://www.codechef.com/problems/${number}`;
  return `https://leetcode.com/problems/${meta.slug}/`;
}

const folders = PLATFORMS.flatMap((platform) =>
  existsSync(join(ROOT, platform))
    ? readdirSync(join(ROOT, platform)).filter((f) => existsSync(join(ROOT, platform, f, 'meta.json'))).sort().map((folder) => ({ platform, folder }))
    : [],
);
if (!folders.length) {
  // On Vercel this can also mean "Include files outside of the Root Directory in the Build Step" is off.
  console.warn(`site data: no solutions in ${ROOT}. The site will say so. If there are some, check that the build gets the whole repository.`);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const problems = [];
for (const { platform, folder } of folders) {
  const dir = join(ROOT, platform, folder);
  let meta;
  try {
    meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
  } catch {
    console.warn(`skipped ${platform}/${folder}: meta.json is not valid JSON`);
    continue;
  }
  const file = meta.file && existsSync(join(dir, meta.file)) ? meta.file : readdirSync(dir).find((f) => f.startsWith('solution.'));
  if (!file) {
    console.warn(`skipped ${platform}/${folder}: no solution file`);
    continue;
  }
  const ext = file.split('.').pop();
  // LeetCode numbers its problems. The others have codes: 1296A, FLOW001.
  const code = folder.split('-')[0];
  const number = platform === 'leetcode' ? Number(meta.number ?? meta.id ?? code) : (meta.problem ?? code);
  const latest = meta.latest ?? {};

  let times = (meta.solves ?? []).map((s) => s.solvedAt).filter(Boolean);
  if (!times.length && latest.solvedAt) times = [latest.solvedAt];
  if (!times.length) times = gitDates(`${platform}/${folder}`);
  times.sort();

  problems.push({
    id: `${platform}:${number}`,
    platform,
    number,
    slug: meta.slug ?? folder.slice(code.length + 1),
    title: meta.title ?? folder,
    url: meta.url ?? pageOf(platform, meta, number),
    ...(platform === 'leetcode' ? { difficulty: meta.difficulty ?? 'Unknown' } : { rating: Number(meta.rating) || null }),
    topics: topicNames(platform, (meta.topics ?? []).map((t) => t.name ?? t)),
    folder: `${platform}/${folder}`,
    file,
    lang: ext,
    langName: latest.langName ?? ext,
    solvedAt: times.at(-1) ?? null,
    days: [...new Set(times.map((t) => dayIn(t, TIME_ZONE)))],
  });
}

const repo = repoName();
const profile = readProfile(ROOT, repo);
if (profile) profile.rating = await codeforcesRating(profile.codeforces);

const index = {
  timeZone: TIME_ZONE,
  today: dayIn(new Date(), TIME_ZONE),
  repo,
  branch: branchName(),
  profile,
  problems: problems.sort((a, b) => (b.solvedAt ?? '').localeCompare(a.solvedAt ?? '') || a.id.localeCompare(b.id, 'en', { numeric: true })),
};
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index));
console.log(`site data: ${problems.length} problems, ${new Set(problems.flatMap((p) => p.days)).size} days, time zone ${TIME_ZONE}`);
