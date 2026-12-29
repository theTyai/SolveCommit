/**
 * Every call to CSES lives in this file. CSES has no API, so it reads the pages a person sees, with the browser's CSES
 * sign-in: the problem list says what is solved, a problem's page lists its submissions, and a submission's page has the
 * code. Pages in a shape this file doesn't know stop the sync with a message. They are never skipped.
 */
import { languageKey } from './codeforces';
import { slugify } from './format';
import { log } from './log';
import { Paced, textOf, unescapeHtml } from './paced';
import { SyncError } from './state';
import { strings } from './strings';

const SITE = 'https://cses.fi';
const GAP = 1200;
/** Solved problems whose submissions are looked up before progress is saved. */
const PAGE = 5;

/** Who is signed in, from any page's header. '' while signed out, null when this is no CSES page. */
export function userOf(html) {
  const link =
    /<a\b[^>]*class=["']?[^"'>]*\baccount\b[^>]*>([\s\S]*?)<\/a>/.exec(html) ??
    // Without that class: the link to one's own page, right before the one to log out.
    /<a\b[^>]*href="\/user\/\d+\/?"[^>]*>([^<]*)<\/a>(?=(?:(?!<a\b)[\s\S])*<a\b[^>]*href="\/logout)/.exec(html);
  if (!link) return /<a\b[^>]*href="\/login/.test(html) ? '' : null;
  return /href="\/login/.test(link[0]) ? '' : textOf(link[1]);
}

/** Every problem on the list: [{ id, title, section, solved }]. */
export function parseList(html) {
  const out = [];
  let section = '';
  for (const m of html.matchAll(
    /<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>|<li\b[^>]*class="[^"]*\btask\b[^"]*"[^>]*>([\s\S]*?)(?=<li\b|<\/ul>)/g,
  )) {
    if (m[1] !== undefined) {
      section = textOf(m[1]);
      continue;
    }
    const link = /href="(?:https:\/\/cses\.fi)?\/problemset\/task\/(\d+)\/?"[^>]*>([\s\S]*?)<\/a>/.exec(m[2]);
    if (!link) return [];
    out.push({
      id: link[1],
      title: textOf(link[2]),
      section,
      solved: /class="[^"]*\btask-score\b[^"]*\bfull\b/.test(m[2]),
    });
  }
  return out;
}

/** "2026-12-15 02:10:38" (Finnish time) or with "+0200" after it -> unix seconds. */
export function parseTime(text) {
  const m = /(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\s*([+-]\d{2}):?(\d{2}))?/.exec(text);
  if (!m) return null;
  const at = Date.parse(`${m[1]}T${m[2]}${m[3] ? `${m[3]}:${m[4]}` : 'Z'}`) / 1000;
  if (m[3]) return at;
  const hour = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Helsinki', hour: 'numeric', hourCycle: 'h23' });
  const day = new Date((at - 7200) * 1000);
  return at - ((Number(hour.format(day)) - day.getUTCHours() + 24) % 24) * 3600;
}

/** Accepted submissions linked from a problem's page, newest first: [{ id, ts }]. */
export function parseResults(html) {
  const link = /<a\b[^>]*href="\/problemset\/result\/(\d+)\/?"[^>]*>[\s\S]*?<\/a>/;
  // Beside a problem each is a link of its own. On the page with all of them each is a row of a table.
  const rows = html.match(/<tr\b[\s\S]*?<\/tr>/g) ?? [];
  const links = html.replace(/<tr\b[\s\S]*?<\/tr>/g, '').match(new RegExp(link, 'g')) ?? [];
  const out = new Map();
  for (const one of [...rows, ...links]) {
    const id = Number(link.exec(one)?.[1]);
    if (id && /class="[^"]*\bfull\b|\baccepted\b/i.test(one)) out.set(id, { id, ts: parseTime(textOf(one)) });
  }
  return [...out.values()].sort((a, b) => b.id - a.id);
}

/** What a submission's page says, or null when it isn't one. */
export function parseResult(html) {
  const facts = {};
  for (const [, name, value] of html.matchAll(/<tr>\s*<t[dh][^>]*>([^<:]+):?\s*<\/t[dh]>\s*<td[^>]*>([\s\S]*?)<\/td>/g))
    facts[name.trim().toLowerCase()] ??= value;
  const task = /\/problemset\/task\/(\d+)/.exec(facts.task ?? '')?.[1];
  // The code is the first block after the summary. Test data further down is in blocks of its own.
  const code = (/<pre\b[^>]*class="[^"]*\b(?:prettyprint|linenums|source)\b[^"]*"[^>]*>([\s\S]*?)<\/pre>/.exec(html) ??
    /<h\d\b[^>]*>\s*(?:Code|Source)\b[^<]*<\/h\d>\s*(?:<div\b[^>]*>\s*)*<pre\b[^>]*>([\s\S]*?)<\/pre>/i.exec(html))?.[1];
  if (!task || !facts.result) return null;
  return {
    task,
    title: textOf(facts.task),
    sender: textOf(facts.sender ?? ''),
    accepted: /^accepted$/i.test(textOf(facts.result)),
    judging: !/^ready$/i.test(textOf(facts.status ?? 'ready')),
    ts: parseTime(textOf(facts['submission time'] ?? '')),
    language: textOf(facts.language ?? ''),
    code: code === undefined ? null : unescapeHtml(code.replace(/<\/?(?:span|code|b|i)\b[^>]*>/g, '')),
    /** The slowest test, as CSES counts a run. */
    seconds: Math.max(-1, ...[...html.matchAll(/<td[^>]*>\s*(\d+\.\d+) s\s*<\/td>/g)].map((m) => Number(m[1]))),
  };
}

export class Cses {
  site = 'cses';
  name = 'CSES';
  signinKind = 'signin';
  /** The list says at once what is solved, so there is no place in a history to stop at. */
  wholeList = true;
  paced = true;
  tasks = null;
  todo = null;

  constructor(fetcher, now, _conf, sleep) {
    this.now = now;
    this.web = new Paced({ name: this.name, gap: GAP, fetcher, now, sleep });
  }

  /** A page, seen by someone who is signed in. */
  async page(path) {
    const res = await this.web.ask(SITE + path);
    const html = await res.text();
    if (res.status === 404) return null;
    const user = userOf(html);
    if (!res.ok || user === null) throw new SyncError('other', strings.errors.changed(this.name));
    if (!user) throw new SyncError('signin', strings.sync.signIn(this.name));
    return { html, user };
  }

  async me() {
    const page = await this.page('/problemset/list/');
    this.tasks = page ? parseList(page.html) : [];
    if (!this.tasks.length) throw new SyncError('other', strings.errors.changed(this.name));
    return page.user;
  }

  questionOf(t) {
    return {
      platform: 'cses',
      problem: t.id,
      id: t.id,
      slug: slugify(t.title),
      title: t.title,
      url: `${SITE}/problemset/task/${t.id}`,
      rating: null,
      difficulty: 'Unrated',
      topics: t.section ? [{ name: t.section, slug: slugify(t.section) }] : [],
    };
  }

  /** The problems that are solved but not known yet, a few at a time. `known` has the accepted submissions known so far. */
  async history(_offset, known = {}) {
    if (!this.tasks) await this.me();
    if (!this.todo) {
      const have = new Set(Object.values(known).map((a) => a.slug));
      this.todo = this.tasks.filter((t) => t.solved && !have.has(`cses:${t.id}`));
    }
    const items = [];
    const now = this.todo.splice(0, PAGE);
    for (const t of now) {
      let found = parseResults((await this.page(`/problemset/task/${t.id}`))?.html ?? '');
      // The problem's page only lists the latest few.
      if (!found.length) found = parseResults((await this.page(`/problemset/view/${t.id}/`))?.html ?? '');
      if (!found.length) log('CSES: solved, but no accepted submission was found for', t.id);
      for (const { id, ts } of found) items.push(this.item(t, id, ts ?? this.now()));
    }
    if (now.length === PAGE && !items.length) throw new SyncError('other', strings.errors.changed(this.name));
    return { hasNext: this.todo.length > 0, items, nextOffset: 0 };
  }

  item(t, id, ts) {
    return { id, ts, slug: `cses:${t.id}`, title: t.title, accepted: true, pending: false, question: this.questionOf(t) };
  }

  /** One submission whose page was just open in the browser. Null when it is nothing to save. */
  async submission(id) {
    const page = await this.page(`/problemset/result/${id}/`);
    const r = page && parseResult(page.html);
    if (r?.judging) return { pending: true };
    // Teachers and admins can open the submissions of others.
    if (!r?.accepted || (r.sender && r.sender !== page.user)) return null;
    const t = this.tasks.find((x) => x.id === r.task) ?? { id: r.task, title: r.title, section: '' };
    return this.item(t, id, r.ts ?? this.now());
  }

  async question(key, known) {
    const t = this.tasks.find((x) => `cses:${x.id}` === key);
    if (t) return this.questionOf(t);
    if (known) return known;
    throw new Error(strings.errors.noDetails(key.replace('cses:', '')));
  }

  async solve(id, question, history = []) {
    const page = await this.page(`/problemset/result/${id}/`);
    const r = page && parseResult(page.html);
    if (!r?.code) throw new Error(strings.errors.noCode(this.name));
    const ts = r.ts ?? history.find((h) => h.id === id)?.ts ?? this.now();
    return {
      id,
      ts,
      code: r.code,
      lang: languageKey(r.language),
      langName: r.language || 'Unknown language',
      runtime: r.seconds >= 0 ? `${r.seconds} s` : null,
      runtimeMs: r.seconds >= 0 ? Math.round(r.seconds * 1000) : null,
      runtimeBeats: null,
      memory: null,
      memoryBytes: null,
      memoryBeats: null,
      question,
      history: [...history.filter((h) => h.id !== id), { id, ts }],
    };
  }

  release(_ts, key, holds) {
    return holds[key] ?? 0;
  }
}
