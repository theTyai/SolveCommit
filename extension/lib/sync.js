import { releaseTime } from './contest';
import { folderFor, LEETHUB_SLACK, repoKey } from './format';
import { SyncError } from './state';
import { strings } from './strings';

/** When something in `state.recent` was solved. Before 2.0 only the time of the push was kept, and before 1.2 nothing. */
export const solvedAt = (r) => r.solvedAt ?? r.at ?? 0;

/** A solve this recent is pushed as soon as it is read, in a commit of its own. Older ones share a commit, a few at a time. */
const RECENT = 24 * 60 * 60;
const OLD_BATCH = 5;
/** GitHub sometimes gives up on a push. A smaller one gets through, and a single problem is tried again after these waits. */
const SLOW_WAITS = [5000, 15000];
const PAUSE = 1000;
/** A submission still "judging" after this long is dead, so stop waiting for it. */
const PENDING_LIMIT = 10 * 60;
/** After this many problems in a row that a site won't show, it is the site and not the problems. It gets a rest. */
const UNREAD_LIMIT = 5;
const WALL_LIMIT = 2;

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
  const counts = { leetcode: 0, github: 0, waiting: 0, older: 0, held: 0, failed: 0, unread: 0, course: 0 };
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
    // The site says there is no access to it, maybe because it belongs to a course. That is settled, not missing, until the person asks for it or solves it again.
    if (failure?.course) {
      counts.leetcode--;
      counts.course++;
      continue;
    }
    if (failure) counts.failed++;
    else counts.waiting++;
    // Tried, and the site doesn't show it. Nothing here is waiting for the person or for GitHub.
    if (failure?.unread) counts.unread++;
    if (failure && failure.nextAt > now) nextRetry = soonest(nextRetry, failure.nextAt);
    else queue.push(l.id);
  }
  return { queue, counts, nextWake: nextRelease && nextRetry ? Math.min(nextRelease, nextRetry) : nextRelease || nextRetry };
}

const backoff = (tries) => [60, 300, 1800, 7200][Math.min(tries, 4) - 1];
/** A problem the site doesn't show may never be shown, so it is asked for less and less. */
const unreadBackoff = (tries) => [300, 3600, 6 * 3600, 24 * 3600][Math.min(tries, 4) - 1];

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
  // What is known stays. Reading everything again only adds what an older version left out.
  if (src.historyVersion && state.historyVersion !== src.historyVersion) {
    Object.assign(state, { historyVersion: src.historyVersion, fullScanDone: false, scannedTo: 0, scan: null });
  }
  const seen = new Set();
  const cur = (state.scan ??= { offset: 0, maxId: 0, minPending: null });
  let judging = false;
  for (;;) {
    const page = await (src.wholeList ? src.history(cur.offset, state.accepted) : src.history(cur.offset));
    for (const s of page.items) {
      // Some sites send the problem's details along with the history.
      if (s.question && (!state.questions[s.slug] || state.questions[s.slug].partial || !s.question.partial))
        state.questions[s.slug] = s.question;
      cur.maxId = Math.max(cur.maxId, s.id);
      seen.add(s.id);
      if (s.pending && d.now() - s.ts < PENDING_LIMIT) {
        judging = true;
        cur.minPending = Math.min(cur.minPending ?? s.id, s.id);
      } else if (s.accepted) {
        state.accepted[s.id] = { ts: s.ts, slug: s.slug, title: s.title, ...(s.contest && { contest: s.contest }) };
      }
    }
    cur.seen = (cur.seen ?? cur.offset) + page.items.length;
    cur.offset = page.nextOffset ?? cur.offset + page.items.length;
    await step(d, strings.sync.readingHistorySoFar(src.name ?? 'LeetCode', cur.seen));
    const caughtUp = state.fullScanDone && page.items.some((s) => s.id <= state.scannedTo);
    // Some sites say at once what is solved. There the list itself says when it is done.
    if (!page.hasNext || (!src.wholeList && (!page.items.length || caughtUp))) break;
    if (!src.paced) await d.sleep(PAUSE);
  }
  // Never mark a submission as read while it is still being judged.
  state.scannedTo = Math.max(state.scannedTo, cur.minPending === null ? cur.maxId : Math.min(cur.maxId, cur.minPending - 1));
  state.fullScanDone = true;
  state.scan = null;
  // Submissions whose verdict was seen in the browser, but which the history doesn't show yet.
  for (const id of d.nudges ?? []) {
    if (seen.has(id) || state.accepted[id]) continue;
    const s = await src.submission(id);
    if (s?.pending) {
      judging = true;
      d.waiting?.push(id);
    }
    if (!s?.accepted) continue;
    state.accepted[id] = { ts: s.ts, slug: s.slug, title: s.title, ...(s.contest && { contest: s.contest }) };
    state.questions[s.slug] ??= s.question;
  }
  await d.save();
  return { judging };
}

/**
 * One full pass. Returns when to run again (unix seconds), or 0 to wait for the normal schedule.
 * `d` is everything it works with: { leet, hub, config, state, holds, save, saveConfig, now, sleep }.
 * `d.stopped`, if given, says whether to give up, because the settings this run started with no longer hold.
 * `d.pushed`, if given, hears about the solves of every commit.
 * `d.nudges`, if given, are submission ids whose verdict was just seen in the browser. Only for a `src` with `submission(id)`.
 * Those still being judged are added to `d.waiting`, to be passed again next time.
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
    const index = await d.hub.index(state.metaCache, src.site);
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

    let size = OLD_BATCH;
    let slowTries = 0;
    let unread = 0;
    for (let done = 0; ;) {
      const { queue } = sortOut(state, config, d.holds, d.now(), release);
      // Solutions read before the browser stopped us are reused, unless they are no longer needed.
      for (const id of Object.keys(state.fetched)) if (!queue.includes(Number(id))) delete state.fetched[id];
      if (!queue.length) break;
      const recent = queue.find((id) => state.accepted[id].ts > d.now() - RECENT);
      const next = recent ? [recent] : queue.slice(0, size);
      const total = done + queue.length;
      const solves = [];
      const bySlug = latestBySlug(state.accepted);
      for (const id of next) {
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
          unread = 0;
          state.fetched[id] = solve;
          state.heartbeat = d.now();
          await d.save();
          if (!src.paced) await d.sleep(PAUSE);
        } catch (e) {
          // An answer that can't be used may be about this problem only. Everything else, such as being signed out, stops the platform.
          const odd = e instanceof SyncError && e.kind === 'other';
          if (e instanceof SyncError && !odd) throw e;
          fail(d, id, e.message, { unread: true, refused: Boolean(e.refused), course: Boolean(e.course), route: e.route });
          if (e.course) continue;
          if ((odd || e.refused) && ++unread >= (e.wall ? WALL_LIMIT : UNREAD_LIMIT))
            throw new SyncError(e.refused ? 'refused' : 'other', e.message);
        }
      }
      if (solves.length) {
        await step(d, strings.sync.pushing(solves.length, done + solves.length, total));
        let result;
        try {
          result = await d.hub.push(solves, config.timeZone);
        } catch (e) {
          if (!e.slow) throw e;
          // Nothing read is lost: `fetched` still has it.
          if (solves.length > 1) size = Math.floor(solves.length / 2);
          else if (slowTries < SLOW_WAITS.length) await d.sleep(SLOW_WAITS[slowTries++]);
          else throw e;
          continue;
        }
        slowTries = 0;
        const { pushed, failed, metas } = result;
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
            solvedAt: s.ts,
          });
        }
        state.recent.sort((a, b) => solvedAt(b) - solvedAt(a));
        state.recent.length = Math.min(state.recent.length, 20);
        if (pushed.length) await d.pushed?.(pushed);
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

function fail(d, id, message, why = {}) {
  const tries = (d.state.failures[id]?.tries ?? 0) + 1;
  d.state.failures[id] = { tries, nextAt: d.now() + (why.unread ? unreadBackoff : backoff)(tries), message, ...why };
}
