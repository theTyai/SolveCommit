/** Finding, making and checking the one repo SolveCommit works in. */
import { metaFolder, SITES, ROOT } from './format';
import { HttpError } from './github';
import { SyncError } from './state';
import { strings } from './strings';

const t = strings.repo;

/** "https://github.com/me/repo.git" -> "me/repo". Returns null if it isn't a repo. */
export function parseRepo(text) {
  const repo = String(text)
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/(\.git)?\/*$/, '');
  return /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : null;
}

/** What the picker shows of a repo. */
const card = (r) => ({
  fullName: r.full_name,
  owner: r.owner?.login ?? r.full_name.split('/')[0],
  name: r.name ?? r.full_name.split('/')[1],
  private: Boolean(r.private),
  branch: r.default_branch ?? '',
  description: r.description ?? '',
  pushedAt: r.pushed_at ?? '',
});
const writable = (r) => r.permissions?.push !== false && !r.archived && !r.disabled;

/**
 * Repos this person can push to, most recently used first. With the GitHub App these are the repos the person gave it
 * access to; `kind` says how they signed in.
 */
export async function listRepos(hub, kind = 'oauth') {
  const pages = async (path, pick = (x) => x) => {
    const out = [];
    for (let page = 1; page <= 3; page++) {
      const list = pick(await hub.call('GET', `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`));
      out.push(...list);
      if (list.length < 100) break;
    }
    return out;
  };
  let found;
  if (kind === 'app') {
    found = [];
    for (const { id } of await pages('/user/installations', (r) => r.installations))
      found.push(...(await pages(`/user/installations/${id}/repositories`, (r) => r.repositories)));
  } else found = await pages('/user/repos?sort=pushed');
  return found
    .filter(writable)
    .map(card)
    .sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
}

/** The name GitHub would give a repo: "My solutions!" -> "My-solutions-". */
export const repoName = (typed) =>
  String(typed)
    .trim()
    .replace(/[^\w.-]+/g, '-')
    .slice(0, 100);

/** Makes a repo in the person's own account, with a README so that it can be used at once. Returns its card. */
export async function createRepo(hub, { name, description = t.description, isPrivate = false }) {
  const wanted = repoName(name);
  if (!/[a-z\d]/i.test(wanted)) throw new SyncError('input', t.nameMissing);
  try {
    return card(await hub.call('POST', '/user/repos', { name: wanted, description, private: isPrivate, auto_init: true }));
  } catch (e) {
    if (e instanceof HttpError && e.status === 422) throw new SyncError('input', t.nameTaken(wanted));
    // The sign-in may write to repos but not make them. GitHub's own page always can.
    if ((e instanceof HttpError && e.status === 404) || e.kind === 'repo' || e.kind === 'github-auth')
      if (e.message !== strings.github.signInEnded && e.message !== strings.github.tokenEnded)
        throw Object.assign(new SyncError('cannot-create', t.cannotCreate), { cause: e });
    throw e;
  }
}

/** GitHub's own page for making a repo, filled in. */
export const newRepoPage = (name = 'solutions') => `https://github.com/new?${new URLSearchParams({ name, description: t.description })}`;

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

/** What SolveCommit finds in a repo: how many solutions per platform, and whether the website is there. Changes nothing. */
export async function lookInside(hub) {
  await hub.connect();
  const files = (await hub.tree((await hub.head()).tree)).map((f) => f.path);
  const solutions = Object.fromEntries([ROOT, ...Object.keys(SITES)].map((s) => [s, 0]));
  for (const path of files) {
    const folder = metaFolder(path);
    if (folder) solutions[folder.split('/')[0]]++;
  }
  return {
    solutions,
    total: Object.values(solutions).reduce((a, b) => a + b, 0),
    site: files.some((p) => p.startsWith('site/')),
  };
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
