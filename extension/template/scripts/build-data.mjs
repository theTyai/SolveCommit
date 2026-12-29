/**
 * Reads the meta.json of every problem folder of every platform, such as ../leetcode, and writes the site's data
 * to public/data: index.json with every problem and the days it was solved on, and the solutions in
 * code/. Any of the folders may be missing. Days start at 00:00 UTC, as on LeetCode. SITE_TIME_ZONE, or
 * site.timeZone in solvecommit.json, picks another zone.
 * If a meta.json has no solve times, the folder's git commit dates are used.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeforcesRating, readProfile, readSettings } from './profile.mjs';
import { LEETCODE_ZONE, dayIn } from '../src/day.js';
import { topicNames } from '../src/topics.js';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '../..');
const PLATFORMS = ['leetcode', 'codeforces', 'codechef', 'cses', 'geeksforgeeks'];
const OUT = resolve(here, '../public/data');
const settings = readSettings(ROOT);
const TIME_ZONE = process.env.SITE_TIME_ZONE || settings.timeZone || LEETCODE_ZONE;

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
  if (platform === 'cses') return `https://cses.fi/problemset/task/${number}`;
  if (platform === 'geeksforgeeks') return `https://www.geeksforgeeks.org/problems/${meta.path ?? meta.slug}/1`;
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
mkdirSync(join(OUT, 'code'), { recursive: true });

/** Only what the platform really said. A missing value stays missing. */
const known = (values) => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== undefined && v !== ''));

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
  const prefix = folder.split('-')[0];
  const number = platform === 'leetcode' ? Number(meta.number ?? meta.id ?? prefix) : (meta.problem ?? prefix);
  const latest = meta.latest ?? {};

  let times = (meta.solves ?? []).map((s) => s.solvedAt).filter(Boolean);
  if (!times.length && latest.solvedAt) times = [latest.solvedAt];
  if (!times.length) times = gitDates(`${platform}/${folder}`);
  times.sort();

  // The solution's text, for its page. As .txt, so that no host tries to run it.
  const code = settings.showCode ? `data/code/${platform}-${String(number).replace(/[^\w-]/g, '_')}.txt` : null;
  if (code) copyFileSync(join(dir, file), join(OUT, '..', code));

  problems.push({
    id: `${platform}:${number}`,
    platform,
    number,
    slug: meta.slug ?? folder.slice(prefix.length + 1),
    title: meta.title ?? folder,
    url: meta.url ?? pageOf(platform, meta, number),
    ...(platform === 'leetcode' || platform === 'geeksforgeeks' ? { difficulty: meta.difficulty ?? 'Unknown' } : platform === 'cses' ? {} : { rating: Number(meta.rating) || null }),
    topics: topicNames(platform, (meta.topics ?? []).map((t) => t.name ?? t)),
    folder: `${platform}/${folder}`,
    file,
    lang: ext,
    langName: latest.langName ?? ext,
    ...known({
      code,
      runtime: latest.runtime,
      runtimeBeats: latest.runtimeBeats,
      memory: latest.memory,
      memoryBeats: latest.memoryBeats,
      acceptance: meta.acceptance,
      contest: meta.contest ?? meta.contestId,
    }),
    solves: times.length,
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
  title: settings.title || (profile ? profile.name : 'Coding portfolio'),
  problems: problems.sort((a, b) => (b.solvedAt ?? '').localeCompare(a.solvedAt ?? '') || a.id.localeCompare(b.id, 'en', { numeric: true })),
};
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index));
console.log(`site data: ${problems.length} problems, ${new Set(problems.flatMap((p) => p.days)).size} days, time zone ${TIME_ZONE}`);
