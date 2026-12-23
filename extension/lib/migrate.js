/** Settings written by older versions, brought up to the current shape. Nothing the user entered is lost or asked for again. */
export const CONFIG_VERSION = 2;

/**
 * 1.0: { repo, token, timeZone, importSince, username }. 1.1 added leetcode, codeforces and codechef.
 * 1.2 (version 2) adds auth, siteUrl and setupDone. Safe to run on every read: current settings come back as they are.
 */
export function migrateConfig(old) {
  if (!old || typeof old !== 'object') return undefined;
  if (old.version >= CONFIG_VERSION) return old;
  return {
    ...old,
    version: CONFIG_VERSION,
    importSince: old.importSince ?? 0,
    timeZone: old.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    leetcode: { enabled: old.leetcode?.enabled !== false },
    // Every token before 1.2 was pasted in by hand.
    auth: { kind: 'token' },
    // These versions only saved settings after checking them, so a saved repo and token mean setup was finished.
    setupDone: Boolean(old.repo && old.token),
  };
}
