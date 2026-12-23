/**
 * Which day a moment belongs to. Shared by the data build (Node) and the site.
 * LeetCode starts a new day at 00:00 UTC (5:30 AM in India, 5:45 AM in Nepal), so in UTC
 * a solve made before that still counts for the day LeetCode was showing.
 */
export const LEETCODE_ZONE = 'UTC';

/**
 * "YYYY-MM-DD" of a moment in a time zone.
 * @param {string | Date} moment
 * @param {string} [timeZone]
 * @returns {string}
 */
export function dayIn(moment, timeZone = LEETCODE_ZONE) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(moment)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/**
 * The clock time of LeetCode's next reset where the viewer is, e.g. "5:30 AM".
 * @param {Date} [now]
 * @param {string} [timeZone] the viewer's own zone when left out
 * @returns {string}
 */
export function resetTime(now = new Date(), timeZone) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(next).replace(/\s/g, ' ');
}
