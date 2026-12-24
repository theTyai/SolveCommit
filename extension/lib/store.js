import { browser } from 'wxt/browser';
import { migrateConfig } from './migrate';
import { emptyState } from './state';

/** Kept on this computer only. Never synced to a Google or Mozilla account. */
const area = () => browser.storage.local;

async function read(key) {
  return (await area().get(key))[key];
}

/**
 * {
 *   version, setupDone,
 *   token, auth: { kind: 'oauth' | 'token', login, scopes },   token is '' after Disconnect
 *   repo: 'owner/name', timeZone, importSince, username,
 *   leetcode: { enabled },
 *   codeforces: { enabled, handle, key, secret, importSince, username },
 *   codechef: { enabled, handle, importSince, username },
 *   profile: { name },                                         set once a profile was saved to the repo, see profile.js
 *   siteAdded,                                                 whether the portfolio site was copied into the repo
 *   siteUrl,                                                   the person's own site, for View my site; '' without one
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
export const OTHER_SITES = ['codeforces', 'codechef'];
export const loadSiteState = async (site) => ({ ...emptyState(), holds: {}, ...(await read(`state:${site}`)) });
export const saveSiteState = (site, state) => area().set({ [`state:${site}`]: state });
export const leetcodeOn = (config) => config?.leetcode?.enabled !== false;
export const siteOn = (config, site) => Boolean(config?.[site]?.enabled);
export const loadHolds = async () => (await read('holds')) ?? {};
export const saveHolds = (holds) => area().set({ holds });

/** CodeChef submissions whose verdict was just seen in the browser, by id. Kept until a sync has dealt with them. */
export const loadNudges = async () => (await read('nudges')) ?? [];
export const saveNudges = (ids) => area().set({ nudges: ids.slice(-50) });

/** Whether syncing can run: connected, with a repo, and platforms chosen. */
export const isReady = (config) => Boolean(config?.token && config.repo && config.setupDone);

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
    out.push({ site, state, importSince: config[site].importSince ?? 0, holds: state.holds });
  }
  return out;
}
