import { releaseTime } from './contest';
import { folderFor, LEETHUB_SLACK, repoKey } from './format';
import { SyncError } from './state';
import { strings } from './strings';

const BATCH = 10;
/** With this many problems to push, e.g. on the first import, they go up in big batches of one commit each. */
const BULK_FROM = 20;
const BULK_BATCH = 50;
const PAUSE = 1000;
/** A submission still "judging" after this long is dead, so stop waiting for it. */
const PENDING_LIMIT = 10 * 60;

export function isCurrent(r, latest) {
  if (!r) return false;
  return r.id !== null ? r.id >= latest.id : latest.ts <= r.ts + LEETHUB_SLACK;
}

/** The newest accepted submission of every problem, by slug. */
export function latestBySlug(accepted) {
  const out = new Map();
  for (const [key, a] of Object.entries(accepted)) {
    const id = Number(key);
    const cur = out.get(a.slug) ?? { id: 0, ts: 0, all: [] };
    cur.all.push({ id, ts: a.ts });
    if (id > cur.id) Object.assign(cur, { id, ts: a.ts });
    out.set(a.slug, cur);
  }
  return out;
}

/**
 * What still has to be pushed is always worked out from the two sides, never stored, so nothing can fall out of it.
 * The queue holds the latest accepted submission id of each problem the repo is behind on.
 * Every count is of problems, not submissions: the repo keeps one solution per problem. `older` ones were
 * last solved before setup and are not imported yet.
 */
export function sortOut(state, config, holds, now, release = releaseTime) {
  const queue = [];
  const counts = { leetcode: 0, github: 0, waiting: 0, older: 0, held: 0, failed: 0 };
  let nextRelease = 0;
  let nextRetry = 0;
  const soonest = (a, b) => (a ? Math.min(a, b) : b);
  const latest = [...latestBySlug(state.accepted)].sort((a, b) => a[1].id - b[1].id);
  for (const [slug, l] of latest) {
    counts.leetcode++;
    if (isCurrent(state.repo[slug], l)) {
      counts.github++;
      continue;
    }
    if (l.ts < config.importSince) {
      counts.older++;
      continue;
    }
    const until = release(l.ts, slug, holds);
    if (until > now) {
      counts.held++;
      nextRelease = soonest(nextRelease, until);
      continue;
    }
    const failure = state.failures[l.id];
    if (failure) counts.failed++;
    else counts.waiting++;
    if (failure && failure.nextAt > now) nextRetry = soonest(nextRetry, failure.nextAt);
    else queue.push(l.id);
  }
  return { queue, counts, nextWake: nextRelease && nextRetry ? Math.min(nextRelease, nextRetry) : nextRelease || nextRetry };
}

const backoff = (tries) => [60, 300, 1800, 7200][Math.min(tries, 4) - 1];

/** Records what the sync is doing, and saves, which also tells the browser the extension is still busy. */
async function step(d, what) {
  if (d.stopped?.()) throw new SyncError('stopped', '');
  d.state.step = what;
  d.state.heartbeat = d.now();
  await d.save();
}

/** Reads new history, newest first, until it meets something already read. */
async function scan(d, src) {
  const { state } = d;
  const cur = (state.scan ??= { offset: 0, maxId: 0, minPending: null });
  let judging = false;
  for (;;) {
    const page = await src.history(cur.offset);
    for (const s of page.items) {
      // Some sites send the problem's details along with the history.
      if (s.question && (!state.questions[s.slug] || state.questions[s.slug].partial || !s.question.partial))
        state.questions[s.slug] = s.question;
      cur.maxId = Math.max(cur.maxId, s.id);
      if (s.pending && d.now() - s.ts < PENDING_LIMIT) {
        judging = true;
        cur.minPending = Math.min(cur.minPending ?? s.id, s.id);
      } else if (s.accepted) {
        state.accepted[s.id] = { ts: s.ts, slug: s.slug, title: s.title };
      }
    }
    cur.seen = (cur.seen ?? cur.offset) + page.items.length;
    cur.offset = page.nextOffset ?? cur.offset + page.items.length;
    await step(d, strings.sync.readingHistorySoFar(src.name ?? 'LeetCode', cur.seen));
    const caughtUp = state.fullScanDone && page.items.some((s) => s.id <= state.scannedTo);
    if (!page.hasNext || !page.items.length || caughtUp) break;
    await d.sleep(PAUSE);
  }
  // Never mark a submission as read while it is still being judged.
  state.scannedTo = Math.max(state.scannedTo, cur.minPending === null ? cur.maxId : Math.min(cur.maxId, cur.minPending - 1));
  state.fullScanDone = true;
  state.scan = null;
  await d.save();
  return { judging };
}

/**
 * One full pass. Returns when to run again (unix seconds), or 0 to wait for the normal schedule.
 * `d` is everything it works with: { leet, hub, config, state, holds, save, saveConfig, now, sleep }.
 * `d.stopped`, if given, says whether to give up, because the settings this run started with no longer hold.
 * `d.src` reads another site in place of LeetCode (see codeforces.js); `d.state` and `d.config` are then that site's.
 */
export async function runSync(d) {
  const { state, config } = d;
  const src = d.src ?? d.leet;
  const name = src.name ?? 'LeetCode';
  const release = src.release ?? releaseTime;
  state.running = true;
  try {
    await step(d, src.checkStep ?? strings.sync.checkingSignIn(name));
    const user = await src.me();
    if (d.stopped?.()) throw new SyncError('stopped', '');
    if (!user) throw new SyncError(src.signinKind ?? 'leetcode-signin', strings.sync.signIn(name));
    if (config.username && config.username !== user) {
      throw new SyncError('wrong-account', strings.sync.otherAccount(name, config.username, user));
    }
    if (!config.username) {
      config.username = user;
      await d.saveConfig();
    }

    await step(d, strings.sync.readingRepo(config.repo));
    const index = await d.hub.index(state.metaCache);
    state.repo = index.repo;
    state.metaCache = index.cache;
    await step(d, strings.sync.readingHistory(name));
    const { judging } = await scan(d, src);
    // Contest solves stay out of the repo until the contest is over.
    if (src.checkContests) {
      await step(d, strings.sync.checkingContests(name));
      await src.checkContests(state, d.holds);
      await d.save();
    }

    for (let done = 0; ;) {
      const { queue } = sortOut(state, config, d.holds, d.now(), release);
      // Solutions read before the browser stopped us are reused, unless they are no longer needed.
      for (const id of Object.keys(state.fetched)) if (!queue.includes(Number(id))) delete state.fetched[id];
      if (!queue.length) break;
      const bulk = queue.length >= BULK_FROM;
      const total = done + queue.length;
      const solves = [];
      const bySlug = latestBySlug(state.accepted);
      for (const id of queue.slice(0, bulk ? BULK_BATCH : BATCH)) {
        const have = state.fetched[id];
        if (have) {
          solves.push(have);
          continue;
        }
        try {
          const { slug, title } = state.accepted[id];
          d.state.step = strings.sync.readingSolution(done + solves.length + 1, total, name, title);
          const known = state.questions[slug];
          if (!known || known.partial) state.questions[slug] = await src.question(slug, known);
          const history = bySlug.get(slug).all.sort((a, b) => a.id - b.id);
          const solve = await src.solve(id, state.questions[slug], history);
          solves.push(solve);
          state.fetched[id] = solve;
          state.heartbeat = d.now();
          await d.save();
          await d.sleep(PAUSE);
        } catch (e) {
          if (e instanceof SyncError) throw e;
          fail(d, id, e.message);
        }
      }
      if (solves.length) {
        await step(d, strings.sync.pushing(solves.length, done + solves.length, total));
        const { pushed, failed, metas } = await d.hub.push(solves, config.timeZone, bulk);
        Object.assign(state.metaCache, metas);
        failed.forEach((f) => fail(d, f.id, f.message));
        for (const f of failed) delete state.fetched[f.id];
        done += solves.length;
        for (const s of pushed) {
          delete state.fetched[s.id];
          state.repo[repoKey(s.question)] = { folder: folderFor(s.question), id: s.id, ts: s.ts };
          delete state.failures[s.id];
          state.recent.unshift({
            id: s.id,
            number: s.question.id,
            title: s.question.title,
            difficulty: s.question.difficulty,
            folder: folderFor(s.question),
            at: d.now(),
          });
        }
        state.recent.length = Math.min(state.recent.length, 5);
      }
      await d.save();
    }

    // A failure only matters while it is still the newest solve of a problem the repo is behind on.
    const latest = latestBySlug(state.accepted);
    for (const id of Object.keys(state.failures)) {
      const a = state.accepted[id];
      const l = a && latest.get(a.slug);
      if (!a || !l || l.id !== Number(id) || isCurrent(state.repo[a.slug], l)) delete state.failures[id];
    }
    state.error = null;
    state.step = '';
    state.lastOk = d.now();
    const { nextWake } = sortOut(state, config, d.holds, d.now(), release);
    const recheck = judging ? d.now() + 30 : 0;
    return recheck && nextWake ? Math.min(recheck, nextWake) : recheck || nextWake;
  } catch (e) {
    // Whatever broke while giving up is no news to anyone.
    if (d.stopped?.()) {
      state.step = '';
      return 0;
    }
    const err = e instanceof SyncError ? e : new SyncError('other', e.message || strings.errors.unknown);
    const tries = (state.error?.kind === err.kind ? state.error.tries : 0) + 1;
    const nextAt = Math.max(err.retryAt, d.now() + backoff(tries));
    state.error = { kind: err.kind, message: err.message, tries, nextAt, step: state.step, at: d.now() };
    return nextAt;
  } finally {
    state.running = false;
    state.heartbeat = d.now();
    await d.save();
  }
}

/** Whether a sync of this platform (null for LeetCode) that started with settings `a` may go on under `b`. */
export function sameTarget(a, b, site) {
  if (!b || a.token !== b.token || a.repo !== b.repo) return false;
  if (!site) return b.leetcode?.enabled !== false;
  return Boolean(b[site]?.enabled) && ['handle', 'key', 'secret'].every((k) => a[site]?.[k] === b[site][k]);
}

function fail(d, id, message) {
  const tries = (d.state.failures[id]?.tries ?? 0) + 1;
  d.state.failures[id] = { tries, nextAt: d.now() + backoff(tries), message };
}
