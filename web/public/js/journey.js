/** The demo portfolio's numbers. Everything shown is counted from one list of solves, so it always adds up. */
import { PROBLEMS, TOPICS } from "./problems.js";

export const PLATFORMS = ["LeetCode", "Codeforces", "CodeChef"];
export const LEVELS = ["Easy", "Medium", "Hard"];
const FOLDERS = ["leetcode", "codeforces", "codechef"];
const DAY = 86_400_000;
const SPAN = 365;

export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (day, n) => dayOf(Date.parse(day) + n * DAY);

/** The same "random" numbers on every visit, so the demo doesn't change between reloads. */
function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How keen the person was on each day, 0 being today: quiet weeks, busy weeks, and a streak that is still going. */
function moods(roll) {
  const out = [];
  for (let ago = 0; ago < SPAN; ago++) {
    const wave = 0.5 + 0.5 * Math.sin(ago / 17 + 1.2) * Math.sin(ago / 41 + 0.4);
    out.push(roll() < 0.3 + wave * 0.45 ? 0.4 + wave * roll() * 2.4 : 0);
  }
  for (let ago = 0; ago < 12; ago++) out[ago] ||= 0.6;
  out[12] = 0;
  // An older, longer one.
  for (let ago = 190; ago < 217; ago++) out[ago] ||= 0.7;
  return out;
}

export function describe([platform, number, title, level, topics]) {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return {
    id: `${platform}:${number}`,
    platform,
    number: String(number),
    title,
    level: platform === 0 ? LEVELS[level] : null,
    rating: platform === 0 ? null : level || null,
    topics: topics.map((t) => TOPICS[t] ?? t),
    folder: `${FOLDERS[platform]}/${platform === 0 ? String(number).padStart(4, "0") : number}-${slug}`,
  };
}

/** Every demo problem with the day it was "solved", newest first. */
export function makeJourney(today, rows = PROBLEMS) {
  const roll = dice(746);
  const mood = moods(roll);
  const active = mood.flatMap((m, ago) => (m ? [ago] : []));
  // One solve for every active day, then the rest where the mood was best.
  const days = active.slice(0, rows.length);
  const total = mood.reduce((a, b) => a + b, 0);
  while (days.length < rows.length) {
    let at = roll() * total;
    days.push(
      Math.max(
        0,
        mood.findIndex((m) => (at -= m) < 0),
      ),
    );
  }
  days.sort((a, b) => a - b);
  const mixed = rows.map((row) => [roll(), row]).sort((a, b) => a[0] - b[0]);
  return mixed.map(([luck, row], i) => ({
    ...describe(row),
    day: addDays(today, -days[i]),
    language: luck < 0.12 ? "Python3" : luck < 0.17 ? "Java" : "C++",
  }));
}

export function perDay(solves) {
  const out = new Map();
  for (const s of solves) out.set(s.day, [...(out.get(s.day) ?? []), s]);
  return out;
}

export function streaks(days, today) {
  const has = new Set(days);
  let longest = 0;
  for (const day of has) {
    if (has.has(addDays(day, -1))) continue;
    let n = 1;
    while (has.has(addDays(day, n))) n++;
    longest = Math.max(longest, n);
  }
  let current = 0;
  // A day without a solve yet doesn't end the streak until it is over.
  for (let day = has.has(today) ? today : addDays(today, -1); has.has(day); day = addDays(day, -1)) current++;
  return { current, longest };
}

/** The last twelve months, oldest first: { month: "2026-12", counts: per platform, total }. */
export function months(solves, today) {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const key = dayOf(Date.UTC(year, month - 12 + i, 1)).slice(0, 7);
    const own = solves.filter((s) => s.day.startsWith(key));
    return { month: key, total: own.length, counts: PLATFORMS.map((_, p) => own.filter((s) => s.platform === p).length) };
  });
}

/** Weeks of days, Sunday first, for the heatmap. Days after today are null. */
export function weeks(today, count = 53) {
  const first = addDays(today, -new Date(today).getUTCDay() - 7 * (count - 1));
  return Array.from({ length: count }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = addDays(first, w * 7 + d);
      return day > today ? null : day;
    }),
  );
}

export const heat = (n) => (n === 0 ? 0 : n === 1 ? 1 : n < 4 ? 2 : n < 6 ? 3 : 4);

export function topTopics(solves, limit = 10) {
  const counts = new Map();
  for (const s of solves) for (const t of s.topics) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}

export const difficulty = (solves) => LEVELS.map((level) => [level, solves.filter((s) => s.level === level).length]);

const BANDS = [
  ["Under 1000", 1, 999],
  ["1000–1399", 1000, 1399],
  ["1400–1899", 1400, 1899],
  ["1900 and up", 1900, Infinity],
];
export const ratings = (solves) => BANDS.map(([name, from, to]) => [name, solves.filter((s) => s.rating >= from && s.rating <= to).length]);

export function search(solves, { text = "", platform = null }) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return solves.filter(
    (s) =>
      (platform === null || s.platform === platform) &&
      words.every((w) => `${s.number} ${s.title} ${s.topics.join(" ")} ${s.level ?? s.rating ?? ""}`.toLowerCase().includes(w)),
  );
}
