/** Everything the pages count, sort and search. Plain functions, so the tests can run them without a browser. */
export const PLATFORMS = { leetcode: 'LeetCode', codeforces: 'Codeforces', codechef: 'CodeChef' };

/** LeetCode's own difficulties and colours, then ratings in greys. `text` is for words, where the fill is too dark. */
const LEVELS = {
  Easy: { color: '#1cbaba' },
  Medium: { color: '#ffb700', short: 'Med.' },
  Hard: { color: '#f63737' },
  Rated: { color: '#8a8a8a' },
  'Under 1000': { color: '#6b6b6b', short: '<1000', text: '#8f8f8f' },
  '1000–1399': { color: '#969696' },
  '1400–1899': { color: '#c4c4c4' },
  '1900 and up': { color: '#f2f2f2', short: '1900+' },
  Unrated: { color: '#3d3d3d', text: '#8f8f8f' },
};
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
const BANDS = ['Under 1000', '1000–1399', '1400–1899', '1900 and up'];
const bandOf = ({ rating }) => (!rating ? 'Unrated' : rating < 1000 ? BANDS[0] : rating < 1400 ? BANDS[1] : rating < 1900 ? BANDS[2] : BANDS[3]);

/**
 * How a set of problems is split by difficulty. LeetCode has Easy, Medium and Hard; Codeforces and CodeChef
 * have ratings, shown in bands. Together, everything with a rating site behind it is one part, "Rated",
 * because a rating can't be turned into a LeetCode difficulty.
 */
export function levelsOf(problems) {
  const leetcode = problems.some((p) => p.platform === 'leetcode');
  const rated = problems.some((p) => p.platform !== 'leetcode');
  const names = !rated ? DIFFICULTIES : leetcode ? [...DIFFICULTIES, 'Rated'] : BANDS;
  const of = (p) => (p.platform === 'leetcode' ? p.difficulty : leetcode ? 'Rated' : bandOf(p));
  const extra = problems.some((p) => !names.includes(of(p)));
  const list = [...names, ...(extra ? ['Unrated'] : [])].map((name) => ({ name, short: name, text: LEVELS[name].color, ...LEVELS[name] }));
  return { list, of: (p) => (names.includes(of(p)) ? of(p) : 'Unrated') };
}

/** The words and colour of one problem's own difficulty or rating. */
export function badgeOf(p) {
  if (p.platform !== 'leetcode') return { label: p.rating ? String(p.rating) : '—', color: '#c4c4c4', title: p.rating ? `${PLATFORMS[p.platform]} rating ${p.rating}` : 'No rating yet' };
  const level = LEVELS[p.difficulty];
  return { label: level?.short ?? p.difficulty, color: level?.color ?? '#8a8a8a' };
}

/** Easier first. Ratings are placed roughly among LeetCode's difficulties, for the order only. */
const rank = (p) => (p.platform === 'leetcode' ? ({ Easy: 0, Medium: 1, Hard: 2 })[p.difficulty] ?? 3 : !p.rating ? 3 : p.rating < 1200 ? 0 : p.rating < 1900 ? 1 : 2);
const easierFirst = (a, b) => rank(a) - rank(b) || (a.rating ?? 0) - (b.rating ?? 0) || a.id.localeCompare(b.id, 'en', { numeric: true });

/**
 * Topic groves. A problem joins the first family any of its topics belongs to,
 * so specific techniques win over the catch-all ones (almost everything is an Array).
 */
const FAMILIES = [
  { name: 'SQL', topics: ['Database', 'Shell', 'Pandas'] },
  { name: 'Dynamic Programming', topics: ['Dynamic Programming', 'Memoization'] },
  { name: 'Graphs', topics: ['Graph Theory', 'Graph', 'Breadth-First Search', 'Depth-First Search', 'Union-Find', 'Topological Sort', 'Shortest Path', 'Eulerian Circuit', 'Minimum Spanning Tree', 'Strongly Connected Component', 'Biconnected Component'] },
  { name: 'Trees', topics: ['Tree', 'Binary Tree', 'Binary Search Tree', 'Trie', 'Segment Tree', 'Binary Indexed Tree'] },
  { name: 'Linked Lists', topics: ['Linked List', 'Doubly-Linked List'] },
  { name: 'Backtracking', topics: ['Backtracking', 'Recursion'] },
  { name: 'Stacks & Queues', topics: ['Stack', 'Monotonic Stack', 'Queue', 'Monotonic Queue'] },
  { name: 'Heaps', topics: ['Heap (Priority Queue)'] },
  { name: 'Binary Search', topics: ['Binary Search'] },
  { name: 'Windows & Pointers', topics: ['Sliding Window', 'Two Pointers'] },
  { name: 'Prefix Sums', topics: ['Prefix Sum'] },
  { name: 'Bits', topics: ['Bit Manipulation', 'Bitmask'] },
  { name: 'Games', topics: ['Games', 'Game Theory'] },
  { name: 'Constructive', topics: ['Constructive Algorithms'] },
  { name: 'Greedy', topics: ['Greedy'] },
  { name: 'Hashing', topics: ['Hash Table', 'Counting', 'Hash Function'] },
  { name: 'Math', topics: ['Math', 'Number Theory', 'Geometry', 'Combinatorics', 'Probability and Statistics'] },
  { name: 'Strings', topics: ['String', 'String Matching'] },
  { name: 'Sorting', topics: ['Sorting', 'Counting Sort', 'Bucket Sort', 'Merge Sort'] },
  { name: 'Brute Force', topics: ['Brute Force', 'Enumeration'] },
  { name: 'Implementation', topics: ['Implementation', 'Simulation', 'Matrix'] },
  { name: 'Arrays', topics: ['Array'] },
];
const familyByTopic = new Map(FAMILIES.flatMap((f) => f.topics.map((t) => [t, f.name])));
function familyOf(p) {
  let best = 'Other';
  let at = Infinity;
  for (const t of p.topics) {
    const i = FAMILIES.findIndex((f) => f.name === familyByTopic.get(t));
    if (i >= 0 && i < at) [best, at] = [FAMILIES[i].name, i];
  }
  return best;
}
export const familyId = (name) => `c-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

const groupCache = new WeakMap();
/** Families with at least one problem, largest first. */
export function topicGroups(index) {
  const known = groupCache.get(index);
  if (known) return known;
  const by = new Map();
  for (const p of index.problems) by.set(familyOf(p), [...(by.get(familyOf(p)) ?? []), p]);
  const out = [...by].map(([name, problems]) => ({ name, problems: problems.sort((a, b) => easierFirst(a, b)) }))
    .sort((a, b) => b.problems.length - a.problems.length || a.name.localeCompare(b.name));
  groupCache.set(index, out);
  return out;
}

const dayCache = new WeakMap();
/** Days with solves, newest first: { date, problems, mix }. Days without solves are never listed. */
export function solvedDays(index) {
  const known = dayCache.get(index);
  if (known) return known;
  const by = new Map();
  for (const p of index.problems) for (const d of p.days) by.set(d, [...(by.get(d) ?? []), p]);
  const out = [...by].sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, ps]) => ({ date, problems: ps.sort((a, b) => easierFirst(a, b)), mix: countMix(index, ps) }));
  dayCache.set(index, out);
  return out;
}

export function countMix(index, ps) {
  const m = Object.fromEntries(index.levels.list.map((l) => [l.name, 0]));
  for (const p of ps) m[index.levels.of(p)]++;
  return m;
}

const dateCache = new WeakMap();
/**
 * The one record of what was solved when, by "YYYY-MM-DD" in the site's time zone.
 * The heatmap, the solved counts and the day list all read from this.
 */
export function byDate(index) {
  let known = dateCache.get(index);
  if (!known) dateCache.set(index, (known = new Map(solvedDays(index).map((d) => [d.date, d]))));
  return known;
}

export function solutionUrl(index, p) {
  return index.repo ? `https://github.com/${index.repo}/blob/${index.branch || 'main'}/${p.folder}/${p.file}` : null;
}

/** Whole days between two "YYYY-MM-DD" dates. */
const daysBetween = (a, b) => Math.round(Math.abs(Date.parse(a) - Date.parse(b)) / 86400000);

/** Active days and streaks, counted in the site's time zone. */
export function streaks(index) {
  const days = solvedDays(index).map((d) => d.date);
  let longest = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && daysBetween(days[i - 1], days[i]) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  let current = 0;
  if (days[0] && daysBetween(days[0], index.today) <= 1) {
    current = 1;
    while (current < days.length && daysBetween(days[current - 1], days[current]) === 1) current++;
  }
  return { current, longest, active: days.length };
}

/** Topics by how many problems carry them, most first. */
export function topicCounts(index) {
  const by = new Map();
  for (const p of index.problems) for (const t of p.topics) by.set(t, [...(by.get(t) ?? []), p]);
  return [...by].map(([topic, ps]) => ({ topic, count: ps.length, mix: countMix(index, ps) }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

/** Every month from the first solve to today, oldest first, counted the same way as the heatmap. */
export function monthTotals(index) {
  const days = solvedDays(index);
  const first = days.at(-1)?.date.slice(0, 7) ?? index.today.slice(0, 7);
  const out = [];
  for (let m = first; m <= index.today.slice(0, 7); ) {
    out.push({ month: m, total: 0, mix: countMix(index, []), active: 0 });
    const y = +m.slice(0, 4), mo = +m.slice(5, 7);
    m = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
  }
  const at = new Map(out.map((o) => [o.month, o]));
  for (const d of days) {
    const o = at.get(d.date.slice(0, 7));
    if (!o) continue;
    o.active++;
    for (const p of d.problems) {
      o.total++;
      o.mix[index.levels.of(p)]++;
    }
  }
  return out;
}

export const MONTH_LONG = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const MONTH_SHORT = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
export const monthDate = (m) => new Date(`${m}-01T00:00:00Z`);

/** Newest first. The index is in that order already. */
export const latestSolved = (index) => index.problems;

const tally = (list) => [...list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())];

export const platformCounts = (index) =>
  Object.entries(PLATFORMS)
    .map(([k, name]) => ({ name, count: index.problems.filter((p) => p.platform === k).length }))
    .filter((r) => r.count);
/** One name per language, whatever compiler a platform names: "C++20 (GCC 13-64)" is C++. */
export function languageOf({ langName = '' }) {
  if (langName.includes('C++')) return 'C++';
  if (/^(Python|PyPy)/.test(langName)) return 'Python';
  return langName.replace(/\s*\(.*\)$/, '').replace(/\s+[\d.]+$/, '') || 'Unknown';
}
/** [name, count], most used first. */
export const languages = (index) => tally(index.problems.map(languageOf)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
export const difficultyRows = (index) =>
  DIFFICULTIES.map((name) => ({ name, color: LEVELS[name].color, count: index.problems.filter((p) => p.difficulty === name).length }));
export const ratingRows = (index) => {
  const rated = index.problems.filter((p) => p.platform !== 'leetcode');
  return [...BANDS, 'Unrated'].map((name) => ({ name, color: LEVELS[name].color, count: rated.filter((p) => bandOf(p) === name).length }));
};
/** Problems solved per day of the week, Monday first. */
export function weekdays(index) {
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const count = names.map(() => 0);
  for (const d of solvedDays(index)) count[(new Date(`${d.date}T00:00:00Z`).getUTCDay() + 6) % 7] += d.problems.length;
  return names.map((name, i) => ({ name, count: count[i] }));
}

export const SORTS = {
  oldest: { name: 'Oldest first', by: (a, b) => (a.solvedAt ?? '').localeCompare(b.solvedAt ?? '') },
  title: { name: 'By name', by: (a, b) => a.title.localeCompare(b.title, 'en') },
  easier: { name: 'Easier first', by: easierFirst },
  harder: { name: 'Harder first', by: (a, b) => easierFirst(b, a) },
};

/** The problems that match every word and every filter. */
export function search(index, { text = '', level = '', topic = '', lang = '', sort = '' }) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const levelOf = (p) => (p.platform === 'leetcode' ? p.difficulty : bandOf(p));
  const found = index.problems.filter(
    (p) =>
      (!level || levelOf(p) === level) &&
      (!topic || p.topics.includes(topic)) &&
      (!lang || languageOf(p) === lang) &&
      words.every((w) => `${p.number} ${p.title} ${p.topics.join(' ')} ${PLATFORMS[p.platform]} ${p.difficulty ?? p.rating ?? ''}`.toLowerCase().includes(w)),
  );
  return SORTS[sort] ? [...found].sort(SORTS[sort].by) : found;
}
