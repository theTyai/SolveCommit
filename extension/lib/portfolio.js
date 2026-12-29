/**
 * The portfolio website in the person's own repo: putting it there, keeping it current, and never touching what they
 * changed. The website itself is in template/. It reads the solutions when it is built, so a new solution needs no
 * change here: the commit that saves it is what makes the host build the website again.
 */
import { gitBlobSha } from './format';
import { PROFILE_FILE } from './profile';
import versions from './site-versions.json';
import { deployGuide, strings } from './strings';

const t = strings.site;
export const FOLDER = 'site';

/** The website's files as text, by their path in the person's repo. What a local build of the template leaves behind stays out. */
export const SITE_FILES = Object.fromEntries(
  Object.entries(
    import.meta.glob(['../template/**', '!../template/dist/**', '!../template/public/data/**'], {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, text]) => [path.replace('../template', FOLDER), text]),
);

const put = (path, content) => ({ path, mode: '100644', type: 'blob', content });
const wantedFiles = (repo) =>
  Promise.all(
    Object.entries({ ...SITE_FILES, [`${FOLDER}/DEPLOY.md`]: deployGuide(repo) }).map(async ([path, text]) => ({
      path,
      text,
      sha: await gitBlobSha(text),
    })),
  );

/** The guide carries the repo's name and is only read by people, so a difference there says nothing. */
const GUIDE = `${FOLDER}/DEPLOY.md`;
const LICENSE = `${FOLDER}/LICENSE`;

/**
 * Compares what is in site/ with this version. `files` maps path -> blob sha.
 *   none      no site/ folder
 *   current   this version, whatever else the person added next to it
 *   outdated  an earlier version nobody changed
 *   custom    some of the website's own files were changed, or the folder is something else. `mine` lists those files
 */
export function compare(files, wanted) {
  const taken = [...files.keys()].filter((p) => p === FOLDER || p.startsWith(`${FOLDER}/`));
  if (!taken.length) return { state: 'none', changes: wanted, mine: [] };
  const changes = wanted.filter((f) => files.get(f.path) !== f.sha);
  if (changes.every((f) => f.path === GUIDE || f.path === LICENSE)) return { state: 'current', changes: [], mine: [] };
  const mine = [
    ...(files.has(FOLDER) ? [FOLDER] : []),
    ...changes.map((f) => f.path).filter((p) => p !== GUIDE && files.has(p) && !versions[p]?.includes(files.get(p))),
  ];
  // Without the website's own package.json this is another project that happens to be called site.
  const ours = files.has(`${FOLDER}/package.json`) && files.has(`${FOLDER}/scripts/build-data.mjs`);
  return { state: mine.length || !ours ? 'custom' : 'outdated', changes, mine };
}

/**
 * Makes sure a repo has the website, in one commit. If there is a site/ folder already nothing in it is written: the
 * answer says whether it could be updated. `person` fills in solvecommit.json when the repo has none.
 * Returns { state: 'added' | 'current' | 'outdated' | 'custom', mine }.
 */
export async function ensurePortfolio(hub, person = null) {
  await hub.connect();
  const wanted = await wantedFiles(hub.repo);
  let result;
  await hub.update(async (files) => {
    const { state, changes, mine } = compare(files, wanted);
    result = { state: state === 'none' ? 'added' : state, mine };
    const own = state === 'none' ? changes.map((f) => put(f.path, f.text)) : [];
    if (person && !files.has(PROFILE_FILE)) own.push(put(PROFILE_FILE, JSON.stringify(person, null, 2) + '\n'));
    return own;
  }, t.commit);
  return result;
}

/** How the website in the repo compares with this version, without writing anything. */
export async function checkPortfolio(hub) {
  await hub.connect();
  const files = new Map((await hub.tree((await hub.head()).tree)).map((f) => [f.path, f.sha]));
  const { state, mine } = compare(files, await wantedFiles(hub.repo));
  return { state: state === 'none' ? 'off' : state, mine };
}

/**
 * Brings the website up to this version, in one commit. Files the person changed are only replaced once they agreed:
 * the answer is then { state: 'ask', mine, add, seen }, and passing `seen` back as `agreed` goes ahead. Files that
 * changed after they were shown are asked about again. Nothing is ever deleted. Otherwise { state: 'updated' | 'current' }.
 */
export async function updatePortfolio(hub, agreed = null) {
  await hub.connect();
  const wanted = await wantedFiles(hub.repo);
  let result;
  await hub.update(async (files) => {
    const { state, changes, mine } = compare(files, wanted);
    if (state === 'current') {
      result = { state };
      return [];
    }
    if (state === 'custom' && !(agreed && mine.every((p) => agreed[p] === files.get(p)))) {
      const add = changes.filter((f) => !files.has(f.path)).length;
      result = { state: 'ask', mine, add, seen: Object.fromEntries(mine.map((p) => [p, files.get(p)])) };
      return [];
    }
    result = { state: 'updated' };
    return changes.map((f) => put(f.path, f.text));
  }, t.updateCommit);
  return result;
}

/** solvecommit.json for someone who hasn't written one: who they are on GitHub, and their name on every platform. */
export function personFrom(config) {
  const { login, name } = config.auth ?? {};
  if (!login) return null;
  const on = (site) => (config[site]?.enabled ? config[site].handle : undefined);
  return Object.fromEntries(
    Object.entries({
      name: name || login,
      leetcode: config.leetcode?.enabled !== false ? config.username : undefined,
      codeforces: on('codeforces'),
      codechef: on('codechef'),
      geeksforgeeks: on('geeksforgeeks'),
      github: login,
    }).filter(([, value]) => value),
  );
}

/**
 * How the host's last build of the website went, as it reports it to GitHub: { state: 'live' | 'building' | 'failed', at }.
 * Null when nothing was ever deployed, or when that can't be read.
 */
export async function lastDeployment(hub) {
  try {
    const [last] = await hub.call('GET', `/repos/${hub.repo}/deployments?per_page=1`);
    if (!last) return null;
    const [status] = await hub.call('GET', `/repos/${hub.repo}/deployments/${last.id}/statuses?per_page=1`);
    const at = Math.floor(Date.parse(status?.created_at ?? last.created_at) / 1000);
    if (['failure', 'error'].includes(status?.state)) return { state: 'failed', at };
    return { state: status?.state === 'success' ? 'live' : 'building', at };
  } catch {
    return null;
  }
}
