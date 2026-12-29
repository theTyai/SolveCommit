/**
 * Every call to GeeksforGeeks lives in this file. It uses the addresses GeeksforGeeks' own problem pages use: a public
 * list of what someone solved, and, with the browser's sign-in, their submissions to one problem with the code.
 * None of it is documented, so this platform is marked as experimental. An answer in a shape this file doesn't know
 * stops the sync with a message. It is never skipped.
 */
import { slugify } from './format';
import { Paced } from './paced';
import { SyncError } from './state';
import { strings } from './strings';

const API = 'https://practiceapi.geeksforgeeks.org/api';
const GAP = 1500;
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

export class GeeksforGeeks {
  site = 'geeksforgeeks';
  name = 'GeeksforGeeks';
  signinKind = 'signin';
  wholeList = true;
  paced = true;

  /** `conf` is { handle }. */
  constructor(fetcher, now, conf, sleep) {
    this.now = now;
    this.conf = conf;
    this.web = new Paced({ name: this.name, gap: GAP, fetcher, now, sleep });
  }

  async get(path, body) {
    const res = await this.web.ask(`${API}${path}`, {
      headers: { accept: 'application/json', ...(body && { 'content-type': 'application/json' }) },
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
    });
    const answer = await res.json().catch(() => null);
    if (res.status === 401 || res.status === 403) {
      if (/session|log ?in|sign ?in|authenticat/i.test(answer?.error?.message ?? answer?.message ?? ''))
        throw new SyncError('signin', strings.gfg.signIn(this.conf.handle));
      throw new SyncError('other', strings.errors.refused(this.name));
    }
    if (!answer) throw new SyncError('other', strings.errors.changed(this.name));
    return answer;
  }

  async me() {
    const { handle } = this.conf;
    if (!handle) throw new SyncError('setup', strings.gfg.incomplete);
    const list = parseSolved(await this.get('/vr/user/problems/submissions/', { handle, request_type: 'solved', page: 1 }));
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
    const { results } = await this.get(`/latest/problems/${encodeURIComponent(known.path)}/`);
    const topics = (results?.tags?.topic_tags ?? []).filter((t) => typeof t === 'string');
    return this.questionOf(
      { problem: known.problem, slug: known.path, title: known.title, level: results?.difficulty || known.level },
      topics,
    );
  }

  async solve(id, question, history = []) {
    const path = encodeURIComponent(question.path);
    const list = (await this.get(`/latest/problems/${path}/submissions/user/`)).results?.submissions?.Items;
    if (!Array.isArray(list)) throw new SyncError('other', strings.errors.changed(this.name));
    // The one the solved list names, or else the newest accepted one.
    const asked = history.find((h) => h.id === id)?.ts;
    const accepted = list.filter((s) => String(s.exec_status) === '1');
    accepted.sort((a, b) => (parseTime(b.subtime) ?? 0) - (parseTime(a.subtime) ?? 0));
    const s = accepted.find((x) => parseTime(x.subtime) === asked) ?? accepted[0];
    if (!s?.submission_id) throw new Error(strings.gfg.noSubmission(this.conf.handle));
    const answer = await this.get(`/latest/problems/submissions/${encodeURIComponent(s.submission_id)}/`);
    const d = answer.results ?? answer;
    if (typeof d.user_code !== 'string' || !d.user_code.trim()) throw new Error(strings.errors.noCode(this.name));
    if (d.handle && String(d.handle).toLowerCase() !== this.conf.handle.toLowerCase())
      throw new SyncError('signin', strings.gfg.otherUser(d.handle, this.conf.handle));
    const ts = asked || parseTime(s.subtime) || this.now();
    const lang = LANGS[String(d.language ?? s.lang ?? '').toLowerCase()] ?? 'unknown';
    return {
      id,
      ts,
      code: d.user_code,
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
