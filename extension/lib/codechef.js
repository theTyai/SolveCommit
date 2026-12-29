/**
 * Every call to CodeChef lives in this file. CodeChef has no public API for this, so it reads the
 * same addresses CodeChef's own pages use, with the browser's CodeChef sign-in. If CodeChef changes
 * them, fix it here. An answer in a shape this file doesn't know stops the sync with a message. It is never skipped.
 */
import { langForExtension, slugify } from './format';
import { SyncError } from './state';
import { strings } from './strings';
import { isCurrent, latestBySlug } from './sync';

const SITE = 'https://www.codechef.com';
/** CodeChef lets a short burst through, then about one request every 2.5 seconds. */
const PAUSE = 3000;
/** Waits after a "slow down" answer before asking again, in seconds. A little randomness keeps retries apart. */
const BACKOFF = [10, 30, 90];
/** Waits after an outage or a dropped connection. */
const OUTAGE = [3, 10];
const GRACE = 10 * 60;
/** Contests that run longer than this are practice in all but name, so their solves are not held. Older solves need no check. */
const LONGEST_CONTEST = 45 * 86400;
/** How long a solve waits when CodeChef doesn't say when its contest ends. */
const UNKNOWN_CONTEST = 3 * 3600;
/** CodeChef's own names for some languages, where the file extension alone could mislead. */
const LANGS = {
  'C++': 'cpp',
  C: 'c',
  JAVA: 'java',
  'PYTH 3': 'python3',
  PYTHON3: 'python3',
  PYPY3: 'python3',
  PYP3: 'python3',
  'C#': 'csharp',
  CS2: 'csharp',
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

/**
 * Where a problem was solved, from its link: /problems/CODE, /START270A/problems/CODE, or a practice course,
 * /practice/course/strings/STRINGS/problems/CODE. `via` is the course part, which some problems are only found under.
 */
export function placeOf(href) {
  const m = /^\/(?:(.+)\/)?problems\/([\w-]+)\/?$/.exec(href);
  if (!m) return null;
  const parts = m[1]?.split('/') ?? [];
  if (parts.length < 2) return { code: m[2], contest: parts[0] ?? 'PRACTICE' };
  return { code: m[2], contest: 'PRACTICE', via: parts.at(-1), path: href };
}

/**
 * The rows of the "recent submissions" table. A solution link is only there for submissions you may view.
 * Returns null when the table has another shape than expected, so that nothing is left out unnoticed.
 */
export function parseRows(html, now) {
  const rows = [];
  for (const [, tr] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)) {
    const result = /<span[^>]*?\stitle=(['"])(.*?)\1/.exec(tr)?.[2];
    const id = /viewsolution\/(\d+)/.exec(tr)?.[1];
    const place = [...tr.matchAll(/href=(['"])(.*?)\1/g)].map((m) => placeOf(m[2])).find(Boolean);
    if (!place) {
      if (id || result) return null;
      continue;
    }
    if (result === undefined) return null;
    const time = /<td[^>]*?\stitle=(['"])(.*?)\1/.exec(tr)?.[2] ?? '';
    rows.push({ id: id ? Number(id) : null, ts: parseTime(time, now), ...place, result: result.toLowerCase() });
  }
  return rows.length || /no recent activity/i.test(html) ? rows : null;
}

/** Everything that isn't a known final result is still being judged. "compilation error" is final, "compiling" is not. */
const isFinal = (result) => /accepted|wrong|error|exceeded|limit|disqualified|invalid/.test(result);

const LANG_NAMES = {
  java: 'Java',
  py: 'Python',
  cpp: 'C++',
  c: 'C',
  js: 'JavaScript',
  html: 'HTML',
  css: 'CSS',
  sql: 'SQL',
  cs: 'C#',
  go: 'Go',
};

/** Course projects come as one text, each file under a line such as ===FILENAME:Codechef.java===. */
export function readProject(text) {
  const files = [...text.matchAll(/^===FILENAME:(.+?)===\r?$/gm)];
  if (!files.length) return null;
  const extension = files[0][1].split('.').pop().toLowerCase();
  const code = files.length === 1 ? text.slice(files[0].index + files[0][0].length).replace(/^\r?\n/, '') : text;
  return { code, extension, name: LANG_NAMES[extension] ?? extension };
}

/** Tags such as "start233" name the contest a problem comes from, which is no topic either. */
const CONTEST_TAG = /^(start|cook|ltime|lunchtime)\d+[a-z]?$/i;

const memoryBytes = (text) => {
  const m = /([\d.]+)\s*([KMG])?/i.exec(String(text ?? ''));
  return m ? Math.round(Number(m[1]) * { K: 1024, M: 1048576, G: 1073741824 }[(m[2] ?? '').toUpperCase()] || Number(m[1])) : null;
};

export class CodeChef {
  site = 'codechef';
  name = 'CodeChef';
  signinKind = 'signin';
  /** It keeps its own pace, so the sync needn't wait between requests. */
  paced = true;
  /** Raised when the history is read better than before: everyone's is then read once more, to find what was missed. */
  historyVersion = 2;
  last = 0;
  /** The first page, read by the sign-in check and used again by the history. */
  first = null;

  /** `conf` is { handle }. */
  constructor(fetcher, now, conf, sleep) {
    this.fetcher = fetcher;
    this.now = now;
    this.conf = conf;
    this.sleep = sleep;
  }

  /** One request, at CodeChef's pace. `refused` says it is CodeChef itself that says no, not its "slow down". */
  async ask(path, attempt = 0) {
    const wait = this.last + PAUSE - Date.now();
    if (wait > 0) await this.sleep(wait);
    this.last = Date.now();
    const again = async () => {
      await this.sleep(OUTAGE[attempt] * 1000);
      return this.ask(path, attempt + 1);
    };
    let res;
    try {
      res = await this.fetcher(SITE + path, {
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(25_000),
      });
    } catch {
      if (attempt < OUTAGE.length) return again();
      throw new SyncError('network', strings.errors.unreachable('CodeChef'));
    }
    // "Access denied" about one submission comes as JSON. A "slow down" comes as a web page.
    const refused = res.status === 403 && /json/.test(res.headers.get('content-type') ?? '');
    if (res.status === 429 || (res.status === 403 && !refused)) {
      // Wait as long as CodeChef asks, or longer each time, and try again. Progress is saved, so giving up loses nothing.
      const asked = Number(res.headers.get('retry-after'));
      const seconds = Math.max(asked || 0, BACKOFF[attempt] ?? 0) * (1 + Math.random() * 0.3);
      if (attempt < BACKOFF.length) {
        await this.sleep(seconds * 1000);
        return this.ask(path, attempt + 1);
      }
      throw new SyncError('rate', strings.codechef.slowDown, this.now() + Math.max(asked || 0, 600));
    }
    if (res.status >= 500 && attempt < OUTAGE.length) return again();
    if (!res.ok && !refused && res.status !== 404) throw new SyncError('network', strings.errors.http('CodeChef', res.status));
    return res;
  }

  async get(path) {
    const res = await this.ask(path);
    const body = await res.json().catch(() => null);
    if (!body) throw new SyncError('other', strings.codechef.unreadable);
    return res.status === 403 ? { ...body, denied: true } : body;
  }

  async page(n) {
    const page = await this.get(`/recent/user?page=${n}&user_handle=${encodeURIComponent(this.conf.handle)}`);
    const rows = typeof page.content === 'string' ? parseRows(page.content, this.now()) : null;
    if (!rows) throw new SyncError('other', strings.codechef.unreadable);
    // CodeChef leaves out the solution links of others, and of some of your own while you are signed out.
    if (rows.some((r) => r.result === 'accepted' && r.id === null)) await this.checkSignin();
    return { rows, pages: Number(page.max_page) || 0 };
  }

  /** Stops with a "sign in" message unless the browser is signed in to CodeChef as the right user. */
  async checkSignin() {
    if (this.signedIn) return;
    const { user } = await this.get('/api/user/me');
    if (typeof user?.username !== 'string') throw new SyncError('other', strings.codechef.unreadable);
    const { handle } = this.conf;
    if (!user.username) throw new SyncError('signin', strings.codechef.signIn(handle));
    if (user.username.toLowerCase() !== handle.toLowerCase())
      throw new SyncError('signin', strings.codechef.otherUser(user.username, handle));
    this.signedIn = true;
  }

  async me() {
    const { handle } = this.conf;
    if (!handle) throw new SyncError('setup', strings.codechef.incomplete);
    this.first = await this.page(0);
    // Someone without submissions looks the same as someone who doesn't exist. Only a real profile has a page: others lead to the front page.
    if (!this.first.rows.length) {
      const profile = await this.ask(`/users/${encodeURIComponent(handle)}`);
      if (profile.status === 404 || new URL(profile.url).pathname === '/') throw new SyncError('setup', strings.codechef.noUser(handle));
    }
    return handle;
  }

  /** What the sync keeps of a submission. */
  item(r) {
    return {
      id: r.id,
      ts: r.ts,
      slug: `codechef:${r.code}`,
      title: r.code,
      contest: r.contest,
      accepted: r.result === 'accepted',
      pending: !isFinal(r.result),
      question: { platform: 'codechef', problem: r.code, contest: r.contest, via: r.via, path: r.path, partial: true },
    };
  }

  /** `offset` is CodeChef's page number here. */
  async history(offset) {
    const page = (offset === 0 && this.first) || (await this.page(offset));
    this.first = null;
    const items = page.rows.filter((r) => r.id !== null).map((r) => this.item(r));
    // Asking past the last page returns the last page again.
    return { hasNext: offset + 1 < page.pages && page.rows.length > 0, items, nextOffset: offset + 1 };
  }

  /** One submission by its number, for when its verdict was seen before the history shows it. Null when it is nothing to save. */
  async submission(id) {
    const { data } = await this.get(`/api/submission-details/${id}`);
    const d = data?.other_details;
    const place = placeOf(d?.problemUrl ?? '');
    if (!place || String(d.submissionOwnerHandle).toLowerCase() !== this.conf.handle.toLowerCase()) return null;
    if (data.submitResult?.result_code !== 'accepted') return null;
    return this.item({ ...place, id, ts: Math.floor(Number(d.submissionDate) / 1000) || this.now(), result: 'accepted' });
  }

  async question(key, known = {}) {
    const code = key.replace('codechef:', '');
    let p = await this.get(`/api/contests/PRACTICE/problems/${code}`);
    if (p.status !== 'success' && known.contest && known.contest !== 'PRACTICE')
      p = await this.get(`/api/contests/${known.contest}/problems/${code}`);
    // Some course problems exist only inside their course.
    let url = `${SITE}/problems/${code}`;
    if (p.status !== 'success' && known.via) {
      p = await this.get(`/api/contests/${known.via}/problems/${code}`);
      if (p.status === 'success') url = SITE + known.path;
    }
    const name = p.status === 'success' && p.problem_name ? p.problem_name : code;
    const rating = Number(p.difficulty_rating) > 0 ? Number(p.difficulty_rating) : null;
    // user_tags often holds just the setter's username, which is no topic.
    const people = [p.problem_author, p.problem_tester, ...(p.problem_testers_usernames ?? [])]
      .filter(Boolean)
      .map((u) => String(u).toLowerCase());
    const tags = [...new Set([...(p.user_tags ?? []), ...(p.computed_tags ?? [])])].filter(
      (t) => typeof t === 'string' && t && !people.includes(t.toLowerCase()) && !CONTEST_TAG.test(t),
    );
    return {
      platform: 'codechef',
      problem: code,
      contest: known.contest ?? 'PRACTICE',
      id: code,
      slug: slugify(name),
      title: name,
      url,
      rating,
      difficulty: rating ? String(rating) : 'Unrated',
      topics: tags.map((t) => ({ name: t, slug: slugify(t) })),
    };
  }

  async solve(id, question, history = []) {
    const details = await this.get(`/api/submission-details/${id}`);
    const code = await this.get(`/api/submission-code/${id}`);
    if (details.denied || code.denied) await this.checkSignin();
    const d = details.data?.other_details;
    if (code.status !== 'success' || typeof code.data?.code !== 'string' || !d) {
      throw new Error(strings.codechef.noCode(code.message, this.conf.handle));
    }
    const ts = Math.floor(Number(d.submissionDate) / 1000) || this.now();
    const short = code.data.language?.short_name ?? d.languageShortName ?? '';
    const project = readProject(code.data.code);
    const seconds = Number(d.submissionTime);
    const rating = Number(d.difficultyRating) > 0 ? Number(d.difficultyRating) : question.rating;
    return {
      id,
      ts,
      code: project?.code ?? code.data.code,
      lang: LANGS[short.toUpperCase()] ?? langForExtension(project?.extension ?? code.data.language?.extension ?? ''),
      langName: project?.name ?? (code.data.language?.full_name || short || 'Unknown language'),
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

  /** Holds solves made in a contest that is still running, until it ends. Each contest says so itself, whatever its kind or division. */
  async checkContests(state, holds) {
    const now = this.now();
    for (const key of Object.keys(holds)) delete holds[key];
    state.contests ??= {};
    for (const [key, latest] of latestBySlug(state.accepted)) {
      const { contest } = state.accepted[latest.id];
      if (!contest || contest === 'PRACTICE' || latest.ts < now - LONGEST_CONTEST || isCurrent(state.repo[key], latest)) continue;
      // Asked again until it is over, because a contest can be extended.
      if (!state.contests[contest]?.over) {
        const { status, time } = await this.get(`/api/contests/${encodeURIComponent(contest)}`);
        const known = status === 'success' && Number(time?.end) > 0;
        let end = known ? Number(time.end) : latest.ts + UNKNOWN_CONTEST;
        if (known && end - Number(time.start) > LONGEST_CONTEST) end = 0;
        state.contests[contest] = { end, over: end <= now };
      }
      const { end } = state.contests[contest];
      if (end && end + GRACE > now) holds[key] = end + GRACE;
    }
  }
}
