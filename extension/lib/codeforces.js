/**
 * Every call to Codeforces lives in this file. It uses the official API (https://codeforces.com/apiHelp)
 * with the user's own API key, because only a signed request for your own account returns source code.
 */
import { slugify } from './format';
import { SyncError } from './state';
import { strings } from './strings';

const API = 'https://codeforces.com/api/';
/** The API allows one request every two seconds. */
const GAP = 2100;
const PAGE = 100;
/** Gym contests have ids from 100000 up. Their problems are often private, so they are left out. */
const GYM_FROM = 100000;
/** A contest solve is only checked against the contest list while it is this recent. */
const CONTEST_WINDOW = 3 * 86400;
/** While a contest is still running or being judged, held solves are looked at again this often. */
const RECHECK = 20 * 60;

/** "GNU G++20 13.2 (64 bit, winlibs)" -> "cpp", so the file gets the right extension. */
export function languageKey(name) {
  const n = String(name).toLowerCase();
  const rules = [
    [/kotlin/, 'kotlin'],
    [/c#|mono c|\.net/, 'csharp'],
    [/f#/, 'fsharp'],
    [/c\+\+|g\+\+|clang\+\+|msvc/, 'cpp'],
    [/pypy|python/, 'python3'],
    [/java(?!script)/, 'java'],
    [/javascript|node\.?js|v8/, 'javascript'],
    [/typescript/, 'typescript'],
    [/rust/, 'rust'],
    [/\bgo\b|golang/, 'golang'],
    [/ruby/, 'ruby'],
    [/php/, 'php'],
    [/scala/, 'scala'],
    [/haskell/, 'haskell'],
    [/ocaml/, 'ocaml'],
    [/pascal|delphi/, 'pascal'],
    [/perl/, 'perl'],
    [/\bd\b/, 'd'],
    [/swift/, 'swift'],
    [/dart/, 'dart'],
    [/lua/, 'lua'],
    [/julia/, 'julia'],
    [/\bgnu c|\bc\d\d|\bc11|\bc17|\bc\b/, 'c'],
  ];
  return rules.find(([re]) => re.test(n))?.[1] ?? 'unknown';
}

const kb = (bytes) => (bytes >= 1024 * 1024 ? `${Math.round((bytes / 1048576) * 10) / 10} MB` : `${Math.round(bytes / 1024)} KB`);

async function sha512Hex(text) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-512', new TextEncoder().encode(text)));
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The query string the API wants signed: every parameter, sorted by name and then by value. */
export function signedQuery(method, params, secret, rand) {
  const query = Object.entries(params)
    .map(([k, v]) => [k, String(v)])
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return { query, toSign: `${rand}/${method}?${query}#${secret}` };
}

/** The code, from whichever field the API puts it in. The documentation doesn't name the field. */
function sourceOf(s) {
  if (typeof s.source === 'string') return s.source;
  if (typeof s.sourceCode === 'string') return s.sourceCode;
  if (typeof s.sourceBase64 === 'string') {
    const bytes = Uint8Array.from(atob(s.sourceBase64.replace(/\s/g, '')), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  return null;
}

export function questionOf(p) {
  const problem = `${p.contestId}${p.index}`;
  return {
    platform: 'codeforces',
    problem,
    contestId: p.contestId,
    index: p.index,
    id: problem,
    slug: slugify(p.name),
    title: p.name,
    url: `https://codeforces.com/problemset/problem/${p.contestId}/${p.index}`,
    rating: typeof p.rating === 'number' ? p.rating : null,
    difficulty: typeof p.rating === 'number' ? String(p.rating) : 'Unrated',
    topics: (p.tags ?? []).map((t) => ({ name: t, slug: slugify(t) })),
  };
}

export class Codeforces {
  name = 'Codeforces';
  signinKind = 'setup';
  checkStep = strings.codeforces.checking;
  last = 0;
  /** Code of accepted submissions seen this run, by submission id. */
  sources = new Map();

  /** `conf` is { handle, key, secret }. */
  constructor(fetcher, now, conf, sleep) {
    this.fetcher = fetcher;
    this.now = now;
    this.conf = conf;
    this.sleep = sleep;
  }

  async call(method, params, signed = true, retried = false) {
    const wait = this.last + GAP - Date.now();
    if (wait > 0) await this.sleep(wait);
    this.last = Date.now();
    const all = { ...params, lang: 'en' };
    let url;
    if (signed) {
      Object.assign(all, { apiKey: this.conf.key, time: Math.floor(this.now()) });
      const rand = String(Math.floor(100000 + Math.random() * 900000));
      const { query, toSign } = signedQuery(method, all, this.conf.secret, rand);
      url = `${API}${method}?${query}&apiSig=${rand}${await sha512Hex(toSign)}`;
    } else {
      url = `${API}${method}?${new URLSearchParams(all)}`;
    }
    let res;
    try {
      res = await this.fetcher(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    } catch {
      throw new SyncError('network', strings.errors.unreachable('Codeforces'));
    }
    const body = await res.json().catch(() => null);
    if (body?.status === 'OK') return body.result;
    const comment = String(body?.comment ?? '');
    if (/call limit/i.test(comment) || res.status === 429) {
      if (!retried) {
        await this.sleep(3000);
        return this.call(method, params, signed, true);
      }
      throw new SyncError('rate', strings.errors.slowDown('Codeforces'), this.now() + 120);
    }
    if (/only include sources for your own/i.test(comment)) {
      throw new SyncError('wrong-account', strings.codeforces.otherAccount(this.conf.handle));
    }
    if (/apiKey|apiSig|signature/i.test(comment)) {
      throw new SyncError('setup', strings.codeforces.badKey);
    }
    if (/not found/i.test(comment) && /handle/i.test(comment)) {
      throw new SyncError('setup', strings.codeforces.noUser(this.conf.handle));
    }
    if (res.status >= 500 || !body) throw new SyncError('network', strings.errors.http('Codeforces', res.status));
    throw new SyncError('other', strings.codeforces.said(comment || `error ${res.status}`));
  }

  /** Confirms the key works and belongs to the handle, by asking for the code of the latest submission. */
  async me() {
    if (!this.conf.handle || !this.conf.key || !this.conf.secret) {
      throw new SyncError('setup', strings.codeforces.incomplete);
    }
    await this.call('user.status', { handle: this.conf.handle, from: 1, count: 1, includeSources: 'true' });
    return this.conf.handle;
  }

  async page(offset, limit = PAGE) {
    return this.call('user.status', { handle: this.conf.handle, from: offset + 1, count: limit, includeSources: 'true' });
  }

  async history(offset, limit = PAGE) {
    const list = await this.page(offset, limit);
    const items = [];
    for (const s of list) {
      const p = s.problem ?? {};
      // Gym and other problemsets without a contest are left out.
      if (!p.contestId || p.contestId >= GYM_FROM || !p.index) continue;
      const accepted = s.verdict === 'OK';
      if (accepted) this.remember(s);
      items.push({
        id: s.id,
        ts: s.creationTimeSeconds,
        slug: `codeforces:${p.contestId}${p.index}`,
        title: p.name,
        accepted,
        pending: !s.verdict || s.verdict === 'TESTING' || s.verdict === 'SUBMITTED',
        question: questionOf(p),
      });
    }
    // Paging goes by position in the whole list, gym submissions included.
    return { hasNext: list.length === limit, items, nextOffset: offset + list.length };
  }

  remember(s) {
    const code = sourceOf(s);
    if (code !== null) this.sources.set(s.id, { code, s });
  }

  /** Problems come with the history, so this is only reached if those records were lost. */
  async question(key, known) {
    if (known) return { ...known, partial: false };
    throw new Error(strings.codeforces.noDetails(key.replace('codeforces:', '')));
  }

  async solve(id, question, history = []) {
    let found = this.sources.get(id);
    // Not seen in this run's reading: look for it, newest first.
    for (let offset = 0; !found && offset < 100 * PAGE; offset += PAGE) {
      const list = await this.page(offset);
      for (const s of list) if (s.verdict === 'OK') this.remember(s);
      found = this.sources.get(id);
      if (list.length < PAGE || list.at(-1).id < id) break;
    }
    if (!found) throw new Error(strings.codeforces.noCode);
    const { code, s } = found;
    const ms = typeof s.timeConsumedMillis === 'number' ? s.timeConsumedMillis : null;
    const bytes = typeof s.memoryConsumedBytes === 'number' ? s.memoryConsumedBytes : null;
    return {
      id,
      ts: s.creationTimeSeconds,
      code,
      lang: languageKey(s.programmingLanguage),
      langName: s.programmingLanguage || 'Unknown language',
      runtime: ms === null ? null : `${ms} ms`,
      runtimeMs: ms,
      runtimeBeats: null,
      memory: bytes === null ? null : kb(bytes),
      memoryBytes: bytes,
      memoryBeats: null,
      question,
      history: history.some((h) => h.id === id) ? history : [...history, { id, ts: s.creationTimeSeconds }],
    };
  }

  /** A solve is held while `holds` has a later time for its problem. */
  release(_ts, key, holds) {
    return holds[key] ?? 0;
  }

  /**
   * Holds recent solves from contests that aren't FINISHED yet (still running, or waiting for system tests),
   * and lets them go once they are. The contest list is only read when there is a recent solve to check.
   */
  async checkContests(state, holds) {
    const now = this.now();
    state.finished ??= {};
    const contestOf = (key) => Number(/^codeforces:(\d+)/.exec(key)?.[1]);
    const recent = new Set(Object.keys(holds));
    for (const a of Object.values(state.accepted)) {
      if (a.ts > now - CONTEST_WINDOW && !state.finished[contestOf(a.slug)]) recent.add(a.slug);
    }
    if (!recent.size) return;
    const phase = new Map((await this.call('contest.list', { gym: 'false' }, false)).map((c) => [c.id, c.phase]));
    for (const key of recent) {
      const id = contestOf(key);
      const p = phase.get(id);
      if (p && p !== 'FINISHED') holds[key] = now + RECHECK;
      else {
        delete holds[key];
        if (p === 'FINISHED') state.finished[id] = true;
      }
    }
  }
}
