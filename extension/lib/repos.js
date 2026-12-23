/** Picking the repo, before a sync has anything to do with it. */

/** "https://github.com/me/repo.git" -> "me/repo". Returns null if it isn't a repo. */
export function parseRepo(text) {
  const repo = String(text)
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/(\.git)?\/*$/, '');
  return /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : null;
}

/** Repos this person can push to, most recently used first. */
export async function listRepos(hub) {
  const out = [];
  for (let page = 1; page <= 3; page++) {
    const list = await hub.call('GET', `/user/repos?per_page=100&sort=pushed&page=${page}`);
    out.push(...list.filter((r) => r.permissions?.push !== false && !r.archived).map((r) => r.full_name));
    if (list.length < 100) break;
  }
  return out;
}

/** Checks that the repo can be written to. An empty one gets a README, because commits need something to build on. */
export async function openRepo(hub) {
  await hub.connect();
  try {
    await hub.head();
  } catch (e) {
    if (e.kind !== 'empty') throw e;
    await hub.firstCommit();
  }
  await hub.checkWrite();
}

/** The address of the person's site: "my.site" -> "https://my.site/". Null if it isn't a web address. */
export function parseSiteUrl(text) {
  const typed = String(text).trim();
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`);
    return url.protocol === 'https:' && url.hostname.includes('.') && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
