/** A running sync that has not shown progress for this long was stopped, usually by the browser. Seconds. */
export const STALE_AFTER = 120;

/** Everything the sync remembers between runs. All times are unix seconds. */
export const emptyState = () => ({
  /** Every accepted submission LeetCode has told us about, by submission id: { ts, slug, title }. */
  accepted: {},
  /** What the repo holds, by problem slug: { folder, id, ts }. Read from the repo at the start of every sync. `id` is null for a LeetHub import. */
  repo: {},
  /** What was read from each meta.json, by git blob sha, so unchanged files aren't downloaded again: { slug, id, ts }. */
  metaCache: {},
  /** All history up to this submission id has been read. */
  scannedTo: 0,
  fullScanDone: false,
  /** Which way of reading the history that was, see `historyVersion` in codechef.js. */
  historyVersion: undefined,
  /** A long scan that was interrupted continues from here: { offset, maxId, minPending }. */
  scan: null,
  /** Question details by slug: { id, slug, title, difficulty, topics, acceptance }. `id` is the number shown on the problem page. */
  questions: {},
  /** Single submissions that failed: { tries, nextAt, message, unread, refused, course, route }. `unread` when the site
   * didn't show it, `course` when it says the person has no
   * access to it, as it may for a problem of a course: that one isn't tried again on its own. `route` is the course it was asked in. They retry on their own and never block the others. */
  failures: {},
  /** A problem that stops everything, such as a missing sign-in: { kind, message, tries, nextAt, step, at }. */
  error: null,
  /** The latest pushes, for the popup and the dashboard: { id, number, title, difficulty, folder, at }. */
  recent: [],
  running: false,
  /** What the running sync is doing, shown in the popup, and kept with an error. */
  step: '',
  /** Last sign of life from a running sync. A running sync that goes quiet has been stopped by the browser. */
  heartbeat: 0,
  /** Solutions read from LeetCode but not on GitHub yet, by submission id. A sync that was stopped carries on from these. */
  fetched: {},
  lastOk: 0,
});

/**
 * A problem to show the user. `kind` is one of: setup, leetcode-signin, signin, wrong-account, github-auth, repo, empty, rate,
 * network, blocked (the site checks for a person), refused, other.
 * `retryAt` is the earliest time to try again, unix seconds.
 */
export class SyncError extends Error {
  constructor(kind, message, retryAt = 0) {
    super(message);
    this.kind = kind;
    this.retryAt = retryAt;
  }
}
