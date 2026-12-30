import { browser } from 'wxt/browser';
import { SITES } from './format';
import { migrateConfig } from './migrate';
import { emptyState } from './state';

/** Kept on this computer only. Never synced to a Google or Mozilla account. */
const area = () => browser.storage.local;

async function read(key) {
  return (await area().get(key))[key];
}

/**
 * {
 *   version, timeZone, importSince, username,
 *   token, auth: { kind: 'oauth' | 'app' | 'token', login, name, avatar, scopes, expiresAt, refreshToken },
 *                                                              token is '' after Disconnect
 *   repo: 'owner/name', setupDone,                             setupDone once platforms were chosen for this repo
 *   onboarded,                                                 whether the first import was seen through
 *   leetcode: { enabled },
 *   codeforces: { enabled, handle, key, secret, importSince, username },
 *                                                              key and secret are optional
 *   codechef, geeksforgeeks: { enabled, handle, importSince, username },
 *   cses: { enabled, importSince, username },
 *   profile: { name },                                         set once a profile was saved to the repo, see profile.js
 *   site: { state, mine, error },                              the portfolio website in the repo:
 *       pending   to be added at the end of the next sync      check     to be compared with this version
 *       current | outdated | custom                            see portfolio.js
 *       off       the person has a repo from version 1 without it
 *   siteUrl,                                                   the address of the person's site; '' without one
 *   prefs: { auto, readme },                                   auto false: only sync when asked to
 *                                                              readme true: keep a summary in the repo's README
 * }
 * Only solves at or after importSince (unix seconds, 0 for all) are pushed. Older shapes are migrated on reading.
 */
export const loadConfig = async () => migrateConfig(await read('config'));
export const saveConfig = (config) => area().set({ config });
/** Changes some settings and keeps the rest, whatever another page saved meanwhile. Returns the new settings. */
export async function updateConfig(change) {
  const old = (await loadConfig()) ?? {};
  const config = { ...old, ...(typeof change === 'function' ? change(old) : change) };
  await saveConfig(config);
  return config;
}
export const loadState = async () => ({ ...emptyState(), ...(await read('state')) });
export const saveState = (state) => area().set({ state });

/** The other sites each keep their own record, so one site's trouble never touches another's. */
export const OTHER_SITES = Object.keys(SITES);
export const loadSiteState = async (site) => ({ ...emptyState(), holds: {}, ...(await read(`state:${site}`)) });
export const saveSiteState = (site, state) => area().set({ [`state:${site}`]: state });
export const leetcodeOn = (config) => config?.leetcode?.enabled !== false;
export const siteOn = (config, site) => Boolean(config?.[site]?.enabled);
export const loadHolds = async () => (await read('holds')) ?? {};
export const saveHolds = (holds) => area().set({ holds });

/** Submissions whose verdict was just seen in the browser, by id: { codechef: [1, 2] }. Kept until a sync has dealt with them. */
export async function loadNudges() {
  const saved = await read('nudges');
  // Before 2.1 this was CodeChef's list.
  return Array.isArray(saved) ? { codechef: saved } : (saved ?? {});
}
export const saveNudges = async (site, ids) => area().set({ nudges: { ...(await loadNudges()), [site]: ids.slice(-50) } });

/** The GeeksforGeeks courses that problems were opened in, by problem: { batch, track }. The latest ones only. */
export const loadCourses = async () => (await read('courses')) ?? {};
export async function addCourse({ path, batch, track }) {
  const { [path]: known, ...others } = await loadCourses();
  if (known?.batch === batch && known.track === track) return false;
  await area().set({ courses: Object.fromEntries([...Object.entries(others), [path, { batch, track }]].slice(-500)) });
  return true;
}

/** Whether syncing can run: connected, with a repo, and platforms chosen. */
export const isReady = (config) => Boolean(config?.token && config.repo && config.setupDone);

/** What happened lately, newest first: { at, kind, site, n, title, message }. The words are in views.js. */
export const loadActivity = async () => (await read('activity')) ?? [];
export async function addActivity(entry) {
  const list = await loadActivity();
  const last = list[0];
  // A run of pushes from one platform is one line.
  if (entry.kind === 'pushed' && last?.kind === 'pushed' && last.site === entry.site && entry.at - last.at < 900)
    list[0] = { ...entry, n: last.n + entry.n };
  else list.unshift(entry);
  await area().set({ activity: list.slice(0, 30) });
}

/** Whether syncing starts by itself. */
export const autoSync = (config) => config?.prefs?.auto !== false;

/** Forgets everything in this browser. The repo stays as it is. */
export const clearAll = () => area().clear();

/** The version whose news the popup should mention, or undefined. */
export const loadNews = () => read('news');
export const saveNews = (version) => (version ? area().set({ news: version }) : area().remove('news'));

/** Every platform that is switched on, with what it needs to be shown: [{ site, state, importSince, holds }]. */
export async function loadPlatforms(config) {
  const out = [];
  if (leetcodeOn(config))
    out.push({ site: 'leetcode', state: await loadState(), importSince: config?.importSince ?? 0, holds: await loadHolds() });
  for (const site of OTHER_SITES) {
    if (!siteOn(config, site)) continue;
    const state = await loadSiteState(site);
    out.push({ site, state, importSince: config[site].importSince ?? 0, handle: config[site].handle ?? '', holds: state.holds });
  }
  return out;
}
