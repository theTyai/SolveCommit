/**
 * Contest code must not reach a public repo while the contest is running.
 * Two checks, because neither covers everything:
 *  1. LeetCode's regular slots (UTC). Anything solved in one waits until it ends.
 *  2. A submission seen going to a contest page holds that problem for two hours.
 */
const MIN = 60;
const GRACE = 10 * MIN;
const SLOTS = [
  { weekday: 0, start: 2 * 60 + 30, length: 90 }, // weekly: Sunday 02:30
  { weekday: 6, start: 14 * 60 + 30, length: 90 }, // biweekly: Saturday 14:30
];
export const CONTEST_PAGE_HOLD = 120 * MIN;

/** When this solve may be pushed, in unix seconds. A time in the past means now. */
export function releaseTime(ts, slug, holds) {
  const held = holds[slug] ?? 0;
  // Only solves made since the contest page was used. Older ones of the same problem are no secret.
  let until = ts >= held - CONTEST_PAGE_HOLD - GRACE ? held : 0;
  const d = new Date(ts * 1000);
  const minute = d.getUTCHours() * 60 + d.getUTCMinutes();
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000;
  for (const s of SLOTS) {
    if (d.getUTCDay() === s.weekday && minute >= s.start && minute < s.start + s.length) {
      until = Math.max(until, midnight + (s.start + s.length) * MIN + GRACE);
    }
  }
  return until;
}

export function contestSlugFromUrl(url) {
  return /\/contest\/.*\/problems\/([^/]+)\/submit/.exec(url)?.[1] ?? null;
}
