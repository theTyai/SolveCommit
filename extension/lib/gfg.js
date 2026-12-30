/**
 * Every call to GeeksforGeeks lives in this file. It uses the addresses GeeksforGeeks' own problem pages use: a public
 * list of what someone solved, and, with the browser's sign-in, their submissions to one problem with the code.
 * None of it is documented, so each has a second way: another host with the same answers, and an older address for the
 * list. An answer in a shape this file doesn't know stops the sync with a message. It is never skipped.
 */
import { slugify } from './format';
import { Paced } from './paced';
import { SyncError } from './state';
import { strings } from './strings';

/** Two hosts with the same answers. Their own pages use both. */
const HOSTS = ['https://practiceapi.geeksforgeeks.org/api', 'https://practiceapiorigin.geeksforgeeks.org/api'];
const LISTS = ['/vr/user/problems/submissions/', '/v1/user/problems/submissions/'];
const GAP = 1500;
/** Seconds two of its clocks may be apart about one submission. */
const SAME_SOLVE = 120;
const LANGS = {
  python3: 'python3',
  python: 'python3',
  py: 'python3',
  cpp: 'cpp',
  c: 'c',
  java: 'java',
  csharp: 'csharp',
  cs: 'csharp',
  javascript: 'javascript',
  js: 'javascript',
  go: 'golang',
};
const NAMES = { python3: 'Python', cpp: 'C++', c: 'C', java: 'Java', csharp: 'C#', javascript: 'JavaScript', golang: 'Go' };

/** "2026-12-15 02:10:38", in India time -> unix seconds. */
export function parseTime(text) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(String(text ?? ''));
  return m ? Date.parse(`${m[1]}T${m[2]}+05:30`) / 1000 : null;
}

/** GeeksforGeeks has no usable submission number, so the time and the problem make one. It grows with time, as others do. */
export const idOf = (ts, problem) => ts * 1000 + (Number(problem) % 1000 || 0);

/** Null for an answer that can't be used, so that the next way is tried. Being signed out or offline still stops the sync. */
const ifOther = (e) => {
  if (e.kind && e.kind !== 'other') throw e;
  return null;
};

/**
 * The course a problem was opened in, from the address of a request of that page: { path, batch, track }, or null.
 * GeeksforGeeks' course pages name the course in every request, and it shows such a problem only then.
 */
export function courseFromUrl(url) {
  const { pathname, searchParams } = new URL(url);
  const path = /^\/api\/\w+\/problems\/([\w-]+)\//.exec(pathname)?.[1];
  const [batch, track] = ['batch_slug', 'track_slug'].map((k) => searchParams.get(k) ?? '');
  if (!path || /^submissions?$/.test(path) || !/^[\w-]+$/.test(batch) || !/^[\w-]*$/.test(track)) return null;
  return { path, batch, track };
}

const queryOf = ({ batch, track }) => `?${new URLSearchParams({ batch_slug: batch, ...(track && { track_slug: track }) })}`;

/**
 * Problems it gave no access to are looked at again once their course is known, or another one is. So are those set aside
 * by 2.2.2, which has no `route` and didn't look where their pages lead.
 */
export function reopenCourses(state, courses) {
  for (const [id, f] of Object.entries(state.failures)) {
    if (!f.course) continue;
    const course = courses[state.questions[state.accepted[id]?.slug]?.path];
    if (f.route === undefined || (course && queryOf(course) !== f.route)) Object.assign(f, { course: false, nextAt: 0 });
  }
}

/** Which question got an answer, for the message. Without the problem or the person. */
const asking = (path) =>
  /\/submissions\/user\//.test(path) ? 'your submissions' : /\/problems\/submissions\//.test(path) ? 'your code' : 'the problem';

const words = (level) => (level ? level[0].toUpperCase() + level.slice(1).toLowerCase() : 'Unrated');

/** The solved list, grouped by difficulty -> [{ problem, slug, title, level, ts }], or null when it has another shape. */
export function parseSolved(body) {
  if (body?.status !== 'success' || typeof body.result !== 'object' || body.result === null) return null;
  const out = [];
  for (const [level, group] of Object.entries(body.result)) {
    for (const [problem, p] of Object.entries(group ?? {})) {
      const ts = parseTime(p?.user_subtime);
      if (!/^\d+$/.test(problem) || typeof p.slug !== 'string') return null;
      out.push({ problem, slug: p.slug, title: p.pname || p.slug, level: words(level), ts });
    }
  }
  return out;
}

/** The submissions to one problem, wherever the answer keeps them, or null when it has none of the known shapes. */
export function parseSubmissions(body) {
  const at = body?.results?.submissions ?? body?.results ?? body?.submissions;
  const list = at?.Items ?? at?.items ?? at;
  return Array.isArray(list) ? list : null;
}
const isAccepted = (s) => String(s.exec_status) === '1' || /^(correct|accepted)$/i.test(s.exec_status_text ?? '');

export class GeeksforGeeks {
  site = 'geeksforgeeks';
  name = 'GeeksforGeeks';
  signinKind = 'signin';
  wholeList = true;
  paced = true;
  /** The courses problems were opened in, by the problem's name in its address: { batch, track }. */
  courses = {};
  /** Where the pages of retired problems lead, see `movedTo`. */
  moved = new Map();

  /** `conf` is { handle }. */
  constructor(fetcher, now, conf, sleep) {
    this.now = now;
    this.conf = conf;
    this.hosts = [...HOSTS];
    this.web = new Paced({ name: this.name, gap: GAP, fetcher, now, sleep });
  }

  /** Asks the other host when one is down or doesn't know the address, and stays with the one that answered. */
  async get(path, body) {
    let failed;
    for (const host of [...this.hosts]) {
      try {
        const answer = await this.getFrom(host, path, body);
        this.hosts.sort((a, b) => (b === host) - (a === host));
        return answer;
      } catch (e) {
        // Being refused is an answer. The other host would say the same.
        if (!['network', 'other'].includes(e.kind)) throw e;
        failed ??= e;
      }
    }
    throw failed;
  }

  /** Asks about one problem. When there is no access to it and its course is known, asks once more the way the course's page does. */
  async getOf(problem, path) {
    try {
      return await this.get(path);
    } catch (e) {
      const course = this.courses[problem];
      if (!e.course || !course) throw e.course ? Object.assign(e, { route: '' }) : e;
      const route = queryOf(course);
      return await this.get(path + route).catch((no) => {
        // Not there either. That is GeeksforGeeks' answer, and it stands.
        throw no.refused && !no.wall ? Object.assign(no, { course: true, route }) : no;
      });
    }
  }

  /**
   * GeeksforGeeks has retired some problems. Its API then says there is no access, while their pages lead to a public copy.
   * This follows the page's redirect like the browser does: the problem's new name, or null when it leads nowhere else.
   */
  async movedTo(problem) {
    if (this.moved.has(problem)) return this.moved.get(problem);
    const res = await this.web.ask(`https://www.geeksforgeeks.org/problems/${encodeURIComponent(problem)}/1`);
    const to = res.ok ? /\/problems\/([\w-]+)/.exec(new URL(res.url || 'https://x').pathname)?.[1] : null;
    this.moved.set(problem, to && to !== problem ? to : null);
    return this.moved.get(problem);
  }

  async getFrom(host, path, body) {
    const res = await this.web.ask(host + path, {
      headers: { accept: 'application/json', ...(body && { 'content-type': 'application/json' }) },
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
    });
    const answer = await res.json().catch(() => null);
    if (res.status === 401 || res.status === 403) {
      const said = [answer?.error?.message, answer?.message, answer?.detail].find((m) => typeof m === 'string' && m.trim()) ?? '';
      if (res.status === 401 || /session|log ?in|sign ?in|authenticat/i.test(said))
        throw new SyncError('signin', strings.gfg.signIn(this.conf.handle));
      // A page in place of an answer is likely the site turning everything away. A second one in a row settles it.
      if (!answer) throw Object.assign(new Error(strings.errors.refused(this.name, res.status)), { refused: true, wall: true });
      // Its API says no to this one. The others can go on. No access to one problem is a settled answer: it may belong to a course.
      const course = /not have access to this problem/i.test(said);
      throw Object.assign(new Error(strings.gfg.refused(said.trim().slice(0, 120), res.status, asking(path))), { refused: true, course });
    }
    if (!answer || !res.ok) throw new SyncError('other', strings.errors.changed(this.name));
    return answer;
  }

  async me() {
    const { handle } = this.conf;
    if (!handle) throw new SyncError('setup', strings.gfg.incomplete);
    let list = null;
    let refused = null;
    const next = (e) => {
      if (e.refused) refused = e;
      return ifOther(e);
    };
    for (const path of LISTS) {
      // The older address is only for when the usual one no longer answers as it did.
      list = parseSolved(await this.get(path, { handle, request_type: 'solved', page: 1 }).catch(next));
      if (list) break;
    }
    if (!list && refused) throw new SyncError('refused', refused.message);
    if (!list) throw new SyncError('other', strings.errors.changed(this.name));
    this.solved = list;
    return handle;
  }

  /** The whole list comes at once. */
  async history() {
    if (!this.solved) await this.me();
    const items = this.solved.map((p) => {
      return {
        // Without a time, the problem's own number has to do. The real time comes with the code.
        id: p.ts === null ? Number(p.problem) : idOf(p.ts, p.problem),
        ts: p.ts ?? 0,
        slug: `geeksforgeeks:${p.problem}`,
        title: p.title,
        accepted: true,
        pending: false,
        question: { ...this.questionOf(p), partial: true },
      };
    });
    return { hasNext: false, items, nextOffset: items.length };
  }

  questionOf(p, topics = []) {
    return {
      platform: 'geeksforgeeks',
      problem: p.problem,
      path: p.slug,
      id: p.problem,
      slug: slugify(p.title),
      title: p.title,
      url: `https://www.geeksforgeeks.org/problems/${p.slug}/1`,
      rating: null,
      level: p.level,
      difficulty: p.level,
      topics: topics.map((t) => ({ name: t, slug: slugify(t) })),
    };
  }

  async question(key, known) {
    if (!known) throw new Error(strings.errors.noDetails(key.replace('geeksforgeeks:', '')));
    // Topics are nice to have. A problem whose page is gone is saved without them.
    const page = (path) => this.getOf(known.path, `/latest/problems/${encodeURIComponent(path)}/`);
    const read = page(known.path).catch(async (e) => {
      const to = e.course && (await this.movedTo(known.path));
      return to ? page(to) : e.course ? null : ifOther(e);
    });
    const { results } = (await read.catch((e) => (e.course ? null : ifOther(e)))) ?? {};
    const topics = (results?.tags?.topic_tags ?? []).filter((t) => typeof t === 'string');
    return this.questionOf(
      { problem: known.problem, slug: known.path, title: known.title, level: results?.difficulty || known.level },
      topics,
    );
  }

  async solve(id, question, history = []) {
    const submissions = (path) => this.getOf(question.path, `/latest/problems/${encodeURIComponent(path)}/submissions/user/`);
    let to = null;
    const answered = await submissions(question.path).catch(async (e) => {
      to = e.course && (await this.movedTo(question.path));
      if (!to) throw e;
      return submissions(to);
    });
    const list = parseSubmissions(answered);
    if (!list) throw new SyncError('other', strings.errors.changed(this.name));
    // The one the solved list names, or else the newest accepted one.
    const asked = history.find((h) => h.id === id)?.ts;
    let accepted = list.filter(isAccepted);
    // Several retired problems can lead to one copy, and it may have been solved itself. Only the same moment is the same solve.
    if (to) {
      accepted = accepted.filter((x) => asked && Math.abs(parseTime(x.subtime) - asked) <= SAME_SOLVE);
      if (!accepted.length) throw Object.assign(new Error(strings.gfg.moved), { refused: true, course: true, route: '' });
    }
    accepted.sort((a, b) => (parseTime(b.subtime) ?? 0) - (parseTime(a.subtime) ?? 0));
    const s = accepted.find((x) => parseTime(x.subtime) === asked) ?? accepted[0];
    if (!s?.submission_id) throw new Error(strings.gfg.noSubmission(this.conf.handle));
    const answer = await this.getOf(question.path, `/latest/problems/submissions/${encodeURIComponent(s.submission_id)}/`);
    const d = answer.results ?? answer;
    const code = [d.user_code, d.code, d.source_code].find((c) => typeof c === 'string' && c.trim());
    if (!code) throw new Error(strings.errors.noCode(this.name));
    if (d.handle && String(d.handle).toLowerCase() !== this.conf.handle.toLowerCase())
      throw new SyncError('signin', strings.gfg.otherUser(d.handle, this.conf.handle));
    const ts = asked || parseTime(s.subtime) || this.now();
    const lang = LANGS[String(d.language ?? s.lang ?? '').toLowerCase()] ?? 'unknown';
    return {
      id,
      ts,
      code,
      lang,
      langName: NAMES[lang] ?? (d.language || 'Unknown language'),
      runtime: null,
      runtimeMs: null,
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
