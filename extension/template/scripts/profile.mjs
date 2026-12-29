/**
 * Who the site is about, from solvecommit.json at the root of the repo. The SolveCommit extension writes it, and it
 * can be edited by hand: every part is optional. Without the file the repo's owner is shown.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const handle = (v) => (/^[\w.-]{1,60}$/.test(text(v, 80)) ? text(v, 80) : '');
/** Only https addresses become links. */
function address(v) {
  try {
    const url = new URL(text(v, 500));
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

/** New problems a month: a whole number, or nothing. */
const goalOf = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) <= 1000 ? Number(v) : 0);

function readFile(root) {
  try {
    return JSON.parse(readFileSync(join(root, 'solvecommit.json'), 'utf8')) ?? {};
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn('solvecommit.json is not valid JSON, so the profile is left out');
    return {};
  }
}

/** The "site" part of solvecommit.json: { title, showCode, timeZone }. README.md explains them. */
export function readSettings(root) {
  const { site } = readFile(root);
  let timeZone = text(site?.timeZone, 60);
  try {
    if (timeZone) new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    console.warn(`solvecommit.json: there is no time zone called ${timeZone}`);
    timeZone = '';
  }
  return { title: text(site?.title, 60), showCode: site?.showCode !== false, timeZone };
}

export function readProfile(root, repo) {
  const file = readFile(root);
  const owner = handle(repo?.split('/')[0]);
  const saved = Object.keys(file).some((k) => k !== 'site');
  // Someone who saved a profile without their GitHub name doesn't want it linked.
  const github = saved ? handle(file.github) : owner;
  const name = text(file.name, 60) || owner;
  if (!name) return null;
  const links = [
    ['leetcode', 'LeetCode', handle(file.leetcode), (h) => `https://leetcode.com/u/${h}/`],
    ['codeforces', 'Codeforces', handle(file.codeforces), (h) => `https://codeforces.com/profile/${h}`],
    ['codechef', 'CodeChef', handle(file.codechef), (h) => `https://www.codechef.com/users/${h}`],
    ['cses', 'CSES', handle(file.cses), (h) => `https://cses.fi/user/${h}`],
    ['geeksforgeeks', 'GeeksforGeeks', handle(file.geeksforgeeks), (h) => `https://www.geeksforgeeks.org/user/${h}/`],
    ['github', 'GitHub', github, (h) => `https://github.com/${h}`],
    ['linkedin', 'LinkedIn', address(file.linkedin), (url) => url],
    ['x', 'X', handle(file.x), (h) => `https://x.com/${h}`],
    ['website', 'Website', address(file.website), (url) => url],
  ]
    .filter(([, , value]) => value)
    .map(([id, label, value, link]) => ({ id, label, url: link(value) }));
  return {
    name,
    bio: text(file.bio, 160),
    avatar: address(file.avatar) || (github || owner ? `https://github.com/${github || owner}.png?size=160` : ''),
    codeforces: handle(file.codeforces),
    ...(goalOf(file.goal) && { goal: goalOf(file.goal) }),
    links,
  };
}

/** "1423, specialist", from the public Codeforces API. Null when there is no rating or no answer: the site builds anyway. */
export async function codeforcesRating(name, get = fetch) {
  if (!name) return null;
  try {
    const res = await get(`https://codeforces.com/api/user.info?handles=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(5000) });
    const user = (await res.json()).result[0];
    return Number.isFinite(user.rating) ? `${user.rating}, ${user.rank}` : null;
  } catch {
    return null;
  }
}
