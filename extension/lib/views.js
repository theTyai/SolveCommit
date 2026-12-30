/** What the popup and the dashboard say. Worked out here, without a page, so it can be tested. */
import { releaseTime } from './contest';
import { PLATFORM_NAMES } from './format';
import { STALE_AFTER } from './state';
import { strings } from './strings';
import { solvedAt, sortOut } from './sync';

const t = strings.status;
export const siteName = (site) => PLATFORM_NAMES[site];
/** Where the browser signs in to each platform. */
export const LOGIN = {
  leetcode: 'https://leetcode.com/accounts/login/',
  codeforces: 'https://codeforces.com/enter',
  codechef: 'https://www.codechef.com/login',
  cses: 'https://cses.fi/login',
  geeksforgeeks: 'https://www.geeksforgeeks.org/problems/missing-number-in-array1416/1',
};
const ownHolds = (_ts, key, holds) => holds[key] ?? 0;

export const ago = (seconds) => {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return t.secondsAgo(s);
  if (s < 3600) return t.minutesAgo(Math.round(s / 60));
  return s < 172_800 ? t.hoursAgo(Math.round(s / 3600)) : t.daysAgo(Math.round(s / 86_400));
};

/** The button that fixes an error, by its kind: a link to the site, or a part of the SolveCommit page. */
function fixFor(site, kind) {
  if (kind === 'github-auth') return { label: t.reconnect, href: '/options.html#connect' };
  if (kind === 'repo' || kind === 'empty') return { label: t.checkRepo, href: '/options.html#settings/repo' };
  if (['leetcode-signin', 'signin', 'blocked', 'refused'].includes(kind)) return { label: t.openSite(siteName(site)), href: LOGIN[site] };
  if (kind === 'setup' || kind === 'wrong-account') return { label: t.openSettings, href: '/options.html#settings/platforms' };
  return null;
}

/**
 * One platform: { site, name, counts, known, tone, text, detail, notes, running, fix }.
 * `tone` is 'ok', 'busy', 'wait' or 'bad'. `clock` turns unix seconds into a time of day.
 */
export function platformView(site, state, { importSince = 0, holds = {}, handle = '', now, clock }) {
  const name = siteName(site);
  const { counts: c } = sortOut(state, { importSince }, holds, now, site === 'leetcode' ? releaseTime : ownHolds);
  // What the site doesn't show is told, but it holds nothing up.
  const missing = c.waiting + c.failed - c.unread;
  // The browser can stop the extension in the middle of a sync. It picks up again within a minute.
  const stalled = state.running && state.heartbeat > 0 && now - state.heartbeat > STALE_AFTER;
  const running = state.running && !stalled;
  const error = running ? null : state.error;
  // Being told to slow down is a wait, not a fault. So is a dropped connection: it is tried again without anyone's help.
  const waiting = error?.kind === 'rate';
  const offline = error?.kind === 'network';
  const tone =
    stalled || (error && !waiting && !offline) ? 'bad' : running ? 'busy' : waiting || offline || !state.lastOk || missing ? 'wait' : 'ok';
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
              : c.unread
                ? t.unread(c.unread, name)
                : c.older
                  ? t.upToDateNew
                  : c.course
                    ? t.course(c.course)
                    : c.leetcode
                      ? t.upToDate
                      : t.noSolves(name, handle);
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
      .filter(([, f]) => !f.course)
      .slice(0, 3)
      .map(([id, f]) => t.failedSolve(state.accepted[id]?.title ?? id, f.message)),
  ];
  // The first problem it refused, to look at it there.
  const refused = !running && Object.entries(state.failures).find(([, f]) => f.refused && !f.course)?.[0];
  const page = refused && state.questions[state.accepted[refused]?.slug]?.url;
  const course = Object.entries(state.failures)
    .filter(([id, f]) => f.course && state.accepted[id])
    .map(([id, f]) => ({
      title: state.accepted[id].title,
      why: f.message,
      url: state.questions[state.accepted[id].slug]?.url ?? LOGIN[site],
    }));
  return {
    site,
    name,
    handle,
    course,
    counts: c,
    /** Whether the whole history was read at least once. */
    read: state.fullScanDone,
    lastOk: state.lastOk,
    known: state.fullScanDone || c.leetcode > 0,
    tone,
    text,
    detail,
    notes,
    running,
    errorKind: error?.kind,
    fix: error ? fixFor(site, error.kind) : page ? { label: t.openSite(name), href: page } : null,
  };
}

/** The latest saved solutions of all platforms together, newest first. */
export const latestPushes = (platforms, n = 5) =>
  platforms
    .flatMap((p) => p.state.recent)
    .sort((a, b) => solvedAt(b) - solvedAt(a))
    .slice(0, n);

/** Everything together: `status` is one of Synced, Syncing, Pending and Failed, and `text` says why. */
export function overall(views) {
  const missing = views.reduce((n, v) => n + v.counts.waiting + v.counts.failed - v.counts.unread, 0);
  const unread = views.reduce((n, v) => n + v.counts.unread, 0);
  const saved = views.reduce((n, v) => n + v.counts.github, 0);
  const say = (tone, text) => ({ tone, status: t.name[tone], text });
  if (views.some((v) => v.tone === 'bad')) return say('bad', t.needsYou);
  if (views.some((v) => v.running)) return say('busy', missing ? t.toPush(missing) : t.checkingAll);
  if (missing) return say('wait', t.toPush(missing));
  if (views.some((v) => v.tone === 'wait')) return say('wait', views.some((v) => v.text === t.starting) ? t.starting : t.waitingShort);
  return say('ok', [saved ? t.allSaved(saved) : t.ready, unread ? t.unreadShort(unread) : ''].filter(Boolean).join(' '));
}

/** The accepted problems of the last `weeks` weeks for the dashboard's calendar: weeks of days { day, n }, Sunday first, today last. */
export function calendar(platforms, now, weeks = 26) {
  const dayOf = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);
  const solved = new Map();
  for (const { site, state } of platforms)
    for (const a of Object.values(state.accepted)) {
      const day = dayOf(a.ts);
      if (!solved.has(day)) solved.set(day, new Set());
      solved.get(day).add(`${site}:${a.slug}`);
    }
  const today = Math.floor(now / 86400);
  const first = today - new Date(now * 1000).getUTCDay() - 7 * (weeks - 1);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => first + 7 * w + d)
      .filter((n) => n <= today)
      .map((n) => ({ day: dayOf(n * 86400), n: solved.get(dayOf(n * 86400))?.size ?? 0 })),
  );
}

/**
 * The first import, step by step: [{ id, text, note, tone, part, fix }], tone 'done', 'busy', 'todo' or 'bad'.
 * `done` when nothing is left to do, `stuck` when only the person can bring it further.
 */
export function importProgress(config, views) {
  const p = strings.progress;
  const missing = (v) => v.counts.waiting + v.counts.failed - v.counts.unread;
  const steps = [
    { id: 'github', text: p.github, note: config.auth?.login ?? '', tone: 'done' },
    { id: 'repo', text: p.repo, note: config.repo, tone: 'done' },
  ];
  for (const v of views) {
    // A platform that is stopped is marked itself, also while its solutions go up. The others upload on.
    const bad = v.tone === 'bad' && !v.running && (!v.read || missing(v) > 0);
    steps.push({
      id: v.site,
      text: p.fetching(v.name),
      note: bad ? v.text : v.read ? p.found(v.counts.leetcode) : v.running || v.tone === 'wait' ? v.text : '',
      tone: bad ? 'bad' : v.read ? 'done' : v.running ? 'busy' : 'todo',
      fix: v.read && !bad ? null : v.fix,
    });
  }
  const total = views.reduce((n, v) => n + v.counts.leetcode - v.counts.held - v.counts.older, 0);
  const saved = views.reduce((n, v) => n + v.counts.github, 0);
  const left = views.reduce((n, v) => n + missing(v), 0);
  const unread = views.reduce((n, v) => n + v.counts.unread, 0);
  const course = views.reduce((n, v) => n + v.counts.course, 0);
  const failed = views.reduce((n, v) => n + v.counts.failed, 0) - unread;
  const allRead = views.every((v) => v.read);
  const running = views.some((v) => v.running);
  const uploaded = allRead && !left;
  steps.push({
    id: 'upload',
    text: p.upload,
    note: [
      total ? p.uploaded(saved, total, failed) : uploaded ? p.nothing : '',
      course ? p.course(course) : '',
      unread ? p.unread(unread) : '',
    ]
      .filter(Boolean)
      .join('. '),
    tone: uploaded ? 'done' : left && running ? 'busy' : 'todo',
    part: total ? saved / total : 0,
    fix: null,
  });
  const site = config.site ?? {};
  // It comes last, so what went wrong the time before says nothing while solutions are still going up.
  const siteBad = site.error && !running && !views.some((v) => v.errorKind);
  const siteDone = ['current', 'outdated', 'custom'].includes(site.state);
  steps.push({
    id: 'site',
    text: p.site,
    note: siteDone ? p.siteDone[site.state] : siteBad ? site.error : '',
    tone: siteDone ? 'done' : siteBad ? 'bad' : uploaded ? 'busy' : 'todo',
  });
  const stopped = views.filter((v) => v.errorKind);
  return {
    steps,
    saved,
    total,
    failed,
    unread,
    done: uploaded && siteDone,
    stuck: !running && Boolean(stopped.length || siteBad || failed),
    // Nothing to fix: it carries on once the connection is back.
    offline: !running && stopped.length > 0 && stopped.every((v) => v.errorKind === 'network'),
  };
}

/** One line of "Recent activity". */
export function activityText(a) {
  const k = strings.activity;
  const name = a.site ? siteName(a.site) : '';
  if (a.kind === 'pushed') return a.n === 1 ? k.pushedOne(a.title, name) : k.pushed(a.n, name);
  if (a.kind === 'failed') return k.failed(name, a.message);
  return k[a.kind]?.(a) ?? '';
}
