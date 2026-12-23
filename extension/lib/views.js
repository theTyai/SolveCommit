/** What the popup and the setup page say about a platform. Worked out here, without a page, so it can be tested. */
import { releaseTime } from './contest';
import { SITES } from './format';
import { STALE_AFTER } from './state';
import { strings } from './strings';
import { sortOut } from './sync';

const t = strings.status;
export const siteName = (site) => (site === 'leetcode' ? 'LeetCode' : SITES[site].name);
const ownHolds = (_ts, key, holds) => holds[key] ?? 0;

export const ago = (seconds) => {
  const s = Math.max(0, Math.round(seconds));
  return s < 60 ? t.secondsAgo(s) : s < 3600 ? t.minutesAgo(Math.round(s / 60)) : t.hoursAgo(Math.round(s / 3600));
};

/** The button that fixes an error, by its kind: a link to the site, or a step of the setup page. */
function fixFor(site, kind) {
  if (kind === 'github-auth') return { label: t.reconnect, href: '/setup.html#connect' };
  if (kind === 'repo' || kind === 'empty') return { label: t.checkRepo, href: '/setup.html#repo' };
  if (kind === 'leetcode-signin') return { label: t.openSite('LeetCode'), href: 'https://leetcode.com/accounts/login/' };
  if (kind === 'signin') return { label: t.openSite('CodeChef'), href: 'https://www.codechef.com/login' };
  if (kind === 'setup' || kind === 'wrong-account') return { label: t.openSettings, href: '/setup.html#platforms' };
  return null;
}

/**
 * One platform: { site, name, counts, known, tone, text, detail, notes, running, fix }.
 * `tone` is 'ok', 'busy', 'wait' or 'bad'. `clock` turns unix seconds into a time of day.
 */
export function platformView(site, state, { importSince = 0, holds = {}, now, clock }) {
  const name = siteName(site);
  const { counts: c } = sortOut(state, { importSince }, holds, now, site === 'leetcode' ? releaseTime : ownHolds);
  const missing = c.waiting + c.failed;
  // The browser can stop the extension in the middle of a sync. It picks up again within a minute.
  const stalled = state.running && state.heartbeat > 0 && now - state.heartbeat > STALE_AFTER;
  const running = state.running && !stalled;
  const error = running ? null : state.error;
  // Being told to slow down is a wait, not a fault.
  const waiting = error?.kind === 'rate';
  const tone = stalled || (error && !waiting) ? 'bad' : running ? 'busy' : waiting || !state.lastOk || missing ? 'wait' : 'ok';
  const text = stalled
    ? t.stalled
    : running
      ? `${state.step || t.checking}…`
      : waiting
        ? t.waiting(error.message, clock(error.nextAt))
        : error
          ? error.message
          : !state.lastOk
            ? t.starting
            : missing
              ? t.toPush(missing)
              : c.older
                ? t.upToDateNew
                : c.leetcode
                  ? t.upToDate
                  : t.noSolves(name);
  const step = stalled ? state.step : error?.step;
  const detail =
    !step || waiting
      ? ''
      : stalled
        ? t.lastStep(step, ago(now - state.heartbeat))
        : t.failedWhile(step, error.at ? ago(now - error.at) : '', Math.max(0, Math.ceil((error.nextAt - now) / 60)));
  const notes = [
    ...(c.held ? [t.held(c.held)] : []),
    ...Object.entries(state.failures)
      .slice(0, 3)
      .map(([id, f]) => t.failedSolve(state.accepted[id]?.title ?? id, f.message)),
  ];
  return {
    site,
    name,
    counts: c,
    known: state.fullScanDone || c.leetcode > 0,
    tone,
    text,
    detail,
    notes,
    running,
    errorKind: error?.kind,
    fix: error ? fixFor(site, error.kind) : null,
  };
}

/** The latest pushes of all platforms together, newest first. Those from before 1.2 have no time and come last. */
export const latestPushes = (platforms) =>
  platforms
    .flatMap((p) => p.state.recent)
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
    .slice(0, 5);

/** The one line at the top of the popup, for all platforms together. */
export function overall(views) {
  const missing = views.reduce((n, v) => n + v.counts.waiting + v.counts.failed, 0);
  const saved = views.reduce((n, v) => n + v.counts.github, 0);
  if (views.some((v) => v.tone === 'bad')) return { tone: 'bad', text: t.needsYou };
  if (views.some((v) => v.running)) return { tone: 'busy', text: t.syncing };
  if (missing) return { tone: 'wait', text: t.toPush(missing) };
  if (views.some((v) => v.tone === 'wait'))
    return { tone: 'wait', text: views.some((v) => v.text === t.starting) ? t.starting : t.waitingShort };
  return { tone: 'ok', text: saved ? t.allSaved(saved) : t.ready };
}
