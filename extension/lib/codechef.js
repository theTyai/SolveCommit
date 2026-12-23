/**
 * Every call to CodeChef lives in this file. CodeChef has no public API for this, so it reads the
 * same addresses CodeChef's own pages use, with the browser's CodeChef sign-in. If CodeChef changes
 * them, fix it here. Experimental: reading your own code depends on being signed in.
 */
import { langForExtension, slugify } from './format';
import { SyncError } from './state';
import { strings } from './strings';

const SITE = 'https://www.codechef.com';
/** CodeChef lets a short burst through, then about one request every 2.5 seconds. */
const PAUSE = 3000;
/** Waits after a "slow down" answer before asking again, in seconds. A little randomness keeps retries apart. */
const BACKOFF = [10, 30, 90];
const GRACE = 10 * 60;
/** A contest solve is only checked against the running contests while it is this recent. */
const CONTEST_WINDOW = 2 * 86400;
/** CodeChef's own names for some languages, where the file extension alone could mislead. */
const LANGS = {
  'C++': 'cpp',
  C: 'c',
  JAVA: 'java',
  'PYTH 3': 'python3',
  PYTHON3: 'python3',
  PYPY3: 'python3',
  'C#': 'csharp',
  GO: 'golang',
  RUST: 'rust',
  KOTLIN: 'kotlin',
  JS: 'javascript',
  NODEJS: 'javascript',
};

/** "10:02 PM 15/05/22" (India time) or "5 min ago" -> unix seconds. Only a first guess: the exact time comes with the code. */
export function parseTime(text, now) {
  const ago = /(\d+)\s*(sec|min|hour|day)/i.exec(text);
  if (/ago/i.test(text) && ago) return now - Number(ago[1]) * { sec: 1, min: 60, hour: 3600, day: 86400 }[ago[2].toLowerCase()];
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i.exec(text);
  if (!m) return now;
  const hour = (Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
  const year = Number(m[6]) < 100 ? 2000 + Number(m[6]) : Number(m[6]);
  return Date.UTC(year, Number(m[5]) - 1, Number(m[4]), hour, Number(m[2])) / 1000 - 5.5 * 3600;
}

/** The rows of the "recent submissions" table. A solution link is only there for submissions you may view. */
export function parseRows(html, now) {
  const rows = [];
  for (const [, tr] of html.matchAll(/<tr\s*>([\s\S]*?)<\/tr>/g)) {
    const problem = /href='\/(?:([A-Za-z0-9_]+)\/)?problems\/([A-Za-z0-9_]+)'/.exec(tr);
    if (!problem) continue;
    const time = /<td\s+title='([^']*)'/.exec(tr)?.[1] ?? '';
    const result = /<span title='([^']*)'/.exec(tr)?.[1] ?? '';
    const id = /viewsolution\/(\d+)/.exec(tr)?.[1];
    rows.push({
      id: id ? Number(id) : null,
      ts: parseTime(time, now),
      contest: problem[1] ?? 'PRACTICE',
      code: problem[2],
      result: result.toLowerCase(),
    });
  }
  return rows;
}

const memoryBytes = (text) => {
  const m = /([\d.]+)\s*([KMG])?/i.exec(String(text ?? ''));
  return m ? Math.round(Number(m[1]) * { K: 1024, M: 1048576, G: 1073741824 }[(m[2] ?? '').toUpperCase()] || Number(m[1])) : null;
};

export class CodeChef {
  name = 'CodeChef';
  signinKind = 'signin';
  last = 0;

  /** `conf` is { handle }. */
  constructor(fetcher, now, conf, sleep) {
    this.fetcher = fetcher;
    this.now = now;
    this.conf = conf;
    this.sleep = sleep;
  }

  async get(path, attempt = 0) {
    const wait = this.last + PAUSE - Date.now();
    if (wait > 0) await this.sleep(wait);
    this.last = Date.now();
    let res;
    try {
      res = await this.fetcher(SITE + path, {
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(25_000),
      });
    } catch {
      throw new SyncError('network', strings.errors.unreachable('CodeChef'));
    }
    if (res.status === 429 || res.status === 403) {
      // Wait as long as CodeChef asks, or longer each time, and try again. Progress is saved, so giving up loses nothing.
      const asked = Number(res.headers.get('retry-after'));
      const seconds = Math.max(asked || 0, BACKOFF[attempt] ?? 0) * (1 + Math.random() * 0.3);
      if (attempt < BACKOFF.length) {
        await this.sleep(seconds * 1000);
        return this.get(path, attempt + 1);
      }
      throw new SyncError('rate', strings.codechef.slowDown, this.now() + Math.max(asked || 0, 600));
    }
    if (!res.ok && res.status !== 404) throw new SyncError('network', strings.errors.http('CodeChef', res.status));
    const body = await res.json().catch(() => null);
    if (!body) throw new SyncError('other', strings.codechef.unreadable);
    return body;
  }

  /**
   * CodeChef only shows the solution links of your own submissions while you are signed in,
   * so a first page full of accepted solves without links means a missing sign-in.
   */
  async me() {
    if (!this.conf.handle) throw new SyncError('setup', strings.codechef.incomplete);
    const page = await this.get(`/recent/user?page=0&user_handle=${encodeURIComponent(this.conf.handle)}`);
    if (typeof page.content !== 'string') throw new SyncError('setup', strings.codechef.noUser(this.conf.handle));
    const rows = parseRows(page.content, this.now());
    if (rows.some((r) => r.result === 'accepted') && rows.every((r) => r.id === null)) {
      throw new SyncError('signin', strings.codechef.signIn(this.conf.handle));
    }
    return this.conf.handle;
  }

  /** `offset` is CodeChef's page number here. */
  async history(offset) {
    const page = await this.get(`/recent/user?page=${offset}&user_handle=${encodeURIComponent(this.conf.handle)}`);
    if (typeof page.content !== 'string') throw new SyncError('other', strings.codechef.noHistory);
    const items = parseRows(page.content, this.now())
      .filter((r) => r.id !== null)
      .map((r) => ({
        id: r.id,
        ts: r.ts,
        slug: `codechef:${r.code}`,
        title: r.code,
        accepted: r.result === 'accepted',
        pending: /wait|compil|running|judg|queue/.test(r.result),
        question: { platform: 'codechef', problem: r.code, contest: r.contest, partial: true },
      }));
    // Asking past the last page returns the last page again.
    return { hasNext: offset + 1 < Number(page.max_page) && items.length > 0, items, nextOffset: offset + 1 };
  }

  async question(key, known = {}) {
    const code = key.replace('codechef:', '');
    let p = await this.get(`/api/contests/PRACTICE/problems/${code}`);
    if (p.status !== 'success' && known.contest && known.contest !== 'PRACTICE')
      p = await this.get(`/api/contests/${known.contest}/problems/${code}`);
    const name = p.status === 'success' && p.problem_name ? p.problem_name : code;
    const rating = Number(p.difficulty_rating) > 0 ? Number(p.difficulty_rating) : null;
    // user_tags often holds just the setter's username, which is no topic.
    const people = [p.problem_author, p.problem_tester, ...(p.problem_testers_usernames ?? [])]
      .filter(Boolean)
      .map((u) => String(u).toLowerCase());
    const tags = [...new Set([...(p.user_tags ?? []), ...(p.computed_tags ?? [])])].filter(
      (t) => typeof t === 'string' && t && !people.includes(t.toLowerCase()),
    );
    return {
      platform: 'codechef',
      problem: code,
      contest: known.contest ?? 'PRACTICE',
      id: code,
      slug: slugify(name),
      title: name,
      url: `${SITE}/problems/${code}`,
      rating,
      difficulty: rating ? String(rating) : 'Unrated',
      topics: tags.map((t) => ({ name: t, slug: slugify(t) })),
    };
  }

  async solve(id, question, history = []) {
    const details = await this.get(`/api/submission-details/${id}`);
    const code = await this.get(`/api/submission-code/${id}`);
    const d = details.data?.other_details;
    if (code.status !== 'success' || typeof code.data?.code !== 'string' || !d) {
      throw new Error(strings.codechef.noCode(code.message, this.conf.handle));
    }
    const ts = Math.floor(Number(d.submissionDate) / 1000) || this.now();
    const short = code.data.language?.short_name ?? d.languageShortName ?? '';
    const seconds = Number(d.submissionTime);
    const rating = Number(d.difficultyRating) > 0 ? Number(d.difficultyRating) : question.rating;
    return {
      id,
      ts,
      code: code.data.code,
      lang: LANGS[short.toUpperCase()] ?? langForExtension(code.data.language?.extension ?? ''),
      langName: code.data.language?.full_name || short || 'Unknown language',
      runtime: Number.isFinite(seconds) ? `${seconds} s` : null,
      runtimeMs: Number.isFinite(seconds) ? Math.round(seconds * 1000) : null,
      runtimeBeats: null,
      memory: d.submissionMemory ? String(d.submissionMemory) : null,
      memoryBytes: memoryBytes(d.submissionMemory),
      memoryBeats: null,
      question: { ...question, rating, difficulty: rating ? String(rating) : question.difficulty },
      history: history.some((h) => h.id === id) ? history : [...history, { id, ts }],
    };
  }

  release(_ts, key, holds) {
    return holds[key] ?? 0;
  }

  /** Holds recent solves made in a contest that is still running (START270A belongs to START270). */
  async checkContests(state, holds) {
    const now = this.now();
    const recent = new Set(Object.keys(holds));
    for (const a of Object.values(state.accepted)) {
      const contest = state.questions[a.slug]?.contest;
      if (a.ts > now - CONTEST_WINDOW && contest && contest !== 'PRACTICE') recent.add(a.slug);
    }
    if (!recent.size) return;
    const list = await this.get('/api/list/contests/all?sort_by=START&sorting_order=asc&offset=0&mode=all');
    const running = (list.present_contests ?? []).map((c) => ({
      code: String(c.contest_code),
      end: Date.parse(c.contest_end_date_iso) / 1000,
    }));
    for (const key of recent) {
      const contest = state.questions[key]?.contest ?? '';
      const live = running.find((c) => contest.startsWith(c.code) && c.end > now);
      if (live) holds[key] = live.end + GRACE;
      else delete holds[key];
    }
  }
}
