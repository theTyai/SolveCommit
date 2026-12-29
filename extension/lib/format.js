const EXTENSIONS = {
  c: 'c',
  cpp: 'cpp',
  csharp: 'cs',
  java: 'java',
  kotlin: 'kt',
  scala: 'scala',
  swift: 'swift',
  python: 'py',
  python3: 'py',
  pythondata: 'py',
  javascript: 'js',
  typescript: 'ts',
  react: 'jsx',
  vanillajs: 'js',
  php: 'php',
  golang: 'go',
  ruby: 'rb',
  rust: 'rs',
  racket: 'rkt',
  erlang: 'erl',
  elixir: 'ex',
  dart: 'dart',
  mysql: 'sql',
  mssql: 'sql',
  oraclesql: 'sql',
  postgresql: 'sql',
  bash: 'sh',
  haskell: 'hs',
  ocaml: 'ml',
  pascal: 'pas',
  perl: 'pl',
  d: 'd',
  fsharp: 'fs',
  lua: 'lua',
  julia: 'jl',
  r: 'r',
  nim: 'nim',
};

/** The other sites. Each keeps its problems in its own top-level folder, next to leetcode/. */
export const SITES = {
  codeforces: { name: 'Codeforces' },
  codechef: { name: 'CodeChef' },
  cses: { name: 'CSES' },
  geeksforgeeks: { name: 'GeeksforGeeks' },
};
/** Every platform's name, by the name of its folder. */
export const PLATFORM_NAMES = { leetcode: 'LeetCode', ...Object.fromEntries(Object.entries(SITES).map(([k, s]) => [k, s.name])) };
const isOther = (q) => Boolean(q.platform && SITES[q.platform]);

/** "Sum of Round Numbers" -> "sum-of-round-numbers". */
export const slugify = (text) =>
  String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'problem';

/** What a problem is known by in the sync's records: the slug on LeetCode, "codeforces:1352A" elsewhere. */
export const repoKey = (q) => (isOther(q) ? `${q.platform}:${q.problem}` : q.slug);

/** The language key a file extension belongs to, for sites that give an extension instead of a language. */
export const langForExtension = (ext) => Object.keys(EXTENSIONS).find((k) => EXTENSIONS[k] === String(ext).toLowerCase()) ?? 'unknown';

/** Unknown languages still get saved. They only lose syntax highlighting. */
export const extensionFor = (lang) => EXTENSIONS[lang.toLowerCase()] ?? 'txt';

export const ROOT = 'leetcode';

/** LeetHub didn't record submission ids, so its solutions are matched by time. Its commit came right after the solve. */
export const LEETHUB_SLACK = 10 * 60;

/** The id git gives a file with this content, so a file we just wrote needn't be downloaded to be recognised. */
export async function gitBlobSha(content) {
  const body = new TextEncoder().encode(content);
  const head = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length);
  all.set(head);
  all.set(body, head.length);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const folderFor = (q) =>
  isOther(q) ? `${q.platform}/${q.problem}-${q.slug}` : `${ROOT}/${String(q.id).padStart(4, '0')}-${q.slug}`;

/** If `path` is inside a folder of the same problem under another name, that folder. Such a folder moves to the right name. */
export function oldFolderOf(path, q, folder) {
  const m = isOther(q) ? new RegExp(`^(${q.platform}/([^/-]+)-[^/]+)/`).exec(path) : /^(leetcode\/\d+-([^/]+))\//.exec(path);
  return m && m[2] === (isOther(q) ? q.problem : q.slug) && m[1] !== folder ? m[1] : null;
}

export const solutionName = (lang) => `solution.${extensionFor(lang)}`;

const META = new RegExp(`^(leetcode/\\d+-[^/]+|(?:${Object.keys(SITES).join('|')})/[^/]+-[^/]+)/meta\\.json$`);
/** "leetcode/0746-min-cost-climbing-stairs/meta.json" (or codeforces/..., codechef/... and so on) -> the folder, or null for any other file. */
export function metaFolder(path) {
  const m = META.exec(path);
  return m ? m[1] : null;
}

/** "2026-12-15T02:10:38+05:45", so GitHub files the commit under the right local day. */
export function isoIn(ts, timeZone) {
  const p = parts(ts, timeZone);
  const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) / 1000;
  const offset = Math.round((local - ts) / 60);
  const abs = Math.abs(offset);
  const two = (n) => String(n).padStart(2, '0');
  const zone = `${offset < 0 ? '-' : '+'}${two(Math.floor(abs / 60))}:${two(abs % 60)}`;
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${zone}`;
}

function parts(ts, timeZone) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return Object.fromEntries(f.formatToParts(ts * 1000).map((p) => [p.type, p.value]));
}

const iso = (ts) => new Date(ts * 1000).toISOString().replace('.000Z', 'Z');

const beats = (n) => (n === null ? '' : ` (beats ${Math.round(n * 100) / 100}%)`);

export function commitMessage(s) {
  const q = s.question;
  if (isOther(q)) {
    const stats = [s.runtime && `Time ${s.runtime}`, s.memory && `Memory ${s.memory}`].filter(Boolean);
    return `${SITES[q.platform].name} ${q.problem}. ${q.title} [${s.langName}]${stats.length ? `\n\n${stats.join(', ')}` : ''}`;
  }
  const stats = [s.runtime && `Time ${s.runtime}${beats(s.runtimeBeats)}`, s.memory && `Memory ${s.memory}${beats(s.memoryBeats)}`].filter(
    Boolean,
  );
  return `${s.question.id}. ${s.question.title} [${s.langName}]${stats.length ? `\n\n${stats.join(', ')}` : ''}`;
}

/** The message of a commit that holds several older solves. */
export function bulkMessage(solves) {
  const q = solves[0].question;
  const n = solves.length;
  const from = isOther(q) ? SITES[q.platform].name : 'LeetCode';
  return `Add ${n} ${n === 1 ? 'problem' : 'problems'} from ${from}\n\n${solves.map((s) => commitMessage(s).split('\n')[0]).join('\n')}`;
}

const START = '<!-- solvecommit:start -->';
const END = '<!-- solvecommit:end -->';

/** How many problems each platform's folder holds, from the paths in the repo: { leetcode: 12, … }. */
export function countSolved(paths) {
  const out = {};
  for (const path of paths) {
    const platform = metaFolder(path)?.split('/')[0];
    if (platform) out[platform] = (out[platform] ?? 0) + 1;
  }
  return out;
}

/** The part of the repo's README that SolveCommit keeps up to date. */
export function summary(counts, siteUrl = '') {
  const rows = Object.entries(PLATFORM_NAMES).filter(([k]) => counts[k]);
  const total = rows.reduce((n, [k]) => n + counts[k], 0);
  return [
    START,
    '## Solved problems',
    '',
    '| Platform | Solved |',
    '| :-- | --: |',
    ...rows.map(([k, name]) => `| [${name}](${k}) | ${counts[k]} |`),
    `| **Total** | **${total}** |`,
    ...(siteUrl ? ['', `[See them on my portfolio](${siteUrl})`] : []),
    END,
  ].join('\n');
}

/**
 * A README with the summary in it, or without it when `block` is ''. Only what is between the two marks changes: the rest
 * is the person's own. With half a pair of marks nothing is changed, because it isn't clear what is whose.
 */
export function withSummary(text, block) {
  const from = text.indexOf(START);
  const to = text.indexOf(END);
  if (from < 0 && to < 0) return block ? `${text.replace(/\s*$/, '')}${text.trim() ? '\n\n' : ''}${block}\n` : text;
  if (from < 0 || to < from) return text;
  const after = text.slice(to + END.length);
  return block
    ? text.slice(0, from) + block + after
    : `${text.slice(0, from).replace(/\s*$/, '')}\n${after.replace(/^\s*/, '\n').trimEnd()}`.trimEnd() + '\n';
}

export const firstReadme = (name) => `# ${name}\n\nMy accepted solutions, saved by SolveCommit.\n`;

const round = (n) => (n === null ? null : Math.round(n * 100) / 100);

/** The new meta.json for a problem whose latest accepted solve is `s`. */
export function buildMeta(old, s) {
  const q = s.question;
  // Solves already listed (including LeetHub ones without an id) plus every one we know of.
  const byKey = new Map();
  for (const x of old?.solves ?? []) {
    // A LeetHub entry has no id. It is the same solve as one we know that was judged just before it was committed.
    const at = Date.parse(x.solvedAt) / 1000;
    if (x.id === null && s.history.some((h) => h.ts <= at && at - h.ts <= LEETHUB_SLACK)) continue;
    byKey.set(x.id === null ? `t${x.solvedAt}` : `i${x.id}`, x);
  }
  for (const h of s.history) byKey.set(`i${h.id}`, { id: h.id, solvedAt: iso(h.ts) });
  const solves = [...byKey.values()].sort((a, b) => a.solvedAt.localeCompare(b.solvedAt) || (a.id ?? 0) - (b.id ?? 0));
  if (isOther(q)) {
    return {
      ...old,
      schema: 1,
      platform: q.platform,
      problem: q.problem,
      ...(q.contestId !== undefined && { contestId: q.contestId, index: q.index }),
      ...(q.contest !== undefined && { contest: q.contest }),
      slug: q.slug,
      title: q.title,
      url: q.url,
      rating: q.rating ?? null,
      ...(q.level && { difficulty: q.level }),
      topics: q.topics,
      file: solutionName(s.lang),
      latest: {
        id: s.id,
        solvedAt: iso(s.ts),
        lang: s.lang,
        langName: s.langName,
        runtime: s.runtime,
        runtimeMs: s.runtimeMs,
        memory: s.memory,
        memoryBytes: s.memoryBytes,
      },
      solves,
    };
  }
  return {
    // Anything extra that was added to the file by hand is kept.
    ...old,
    schema: 1,
    number: q.id,
    slug: q.slug,
    title: q.title,
    url: `https://leetcode.com/problems/${q.slug}/`,
    difficulty: q.difficulty,
    topics: q.topics,
    acceptance: q.acceptance,
    file: solutionName(s.lang),
    latest: {
      id: s.id,
      solvedAt: iso(s.ts),
      lang: s.lang,
      langName: s.langName,
      runtime: s.runtime,
      runtimeMs: s.runtimeMs,
      runtimeBeats: round(s.runtimeBeats),
      memory: s.memory,
      memoryBytes: s.memoryBytes,
      memoryBeats: round(s.memoryBeats),
    },
    solves,
  };
}

/** A short README with the link. The problem statement belongs to LeetCode, so it isn't copied. */
export function readme(q) {
  const topics = q.topics.map((t) => t.name).join(', ');
  if (isOther(q)) {
    const about = [q.rating ? `Rating ${q.rating}` : (q.level ?? ''), topics].filter(Boolean).join(' · ');
    return `# ${q.problem}. ${q.title}\n\n${about ? `${about}\n\n` : ''}[Open on ${SITES[q.platform].name}](${q.url})\n`;
  }
  return `# ${q.id}. ${q.title}\n\n${q.difficulty}${topics ? ` · ${topics}` : ''}\n\n[Open on LeetCode](https://leetcode.com/problems/${q.slug}/)\n`;
}

/** Reads what sync needs back out of a meta.json. */
export function entryFromMeta(text) {
  try {
    const m = JSON.parse(text);
    const at = Date.parse(m?.latest?.solvedAt);
    if (typeof m?.slug !== 'string' || Number.isNaN(at)) return null;
    const other = m.platform && m.platform !== 'leetcode';
    if (other && typeof m.problem !== 'string') return null;
    return {
      slug: other ? `${m.platform}:${m.problem}` : m.slug,
      id: typeof m.latest.id === 'number' ? m.latest.id : null,
      ts: Math.floor(at / 1000),
    };
  } catch {
    return null;
  }
}
