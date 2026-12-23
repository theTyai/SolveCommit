/** Copies the GrindStuck site into the person's own repo, so they can put it online themselves. */
import { SITE_TEMPLATE } from './config';
import { gitBlobSha } from './format';
import { SyncError } from './state';
import { deployGuide, strings } from './strings';

const t = strings.site;
const FOLDER = 'site';
/** What a build leaves behind. It has no place in a copy. */
const BUILT = /(^|\/)(node_modules|dist)\/|^public\/data\//;

/** The site's files at the pinned commit: { path in the person's repo, sha }. Nothing is downloaded yet. */
async function readTemplate(hub) {
  const from = `/repos/${SITE_TEMPLATE.repo}/git`;
  try {
    const { tree } = await hub.call('GET', `${from}/commits/${SITE_TEMPLATE.commit}`);
    const top = (await hub.call('GET', `${from}/trees/${tree.sha}`)).tree;
    const site = top.find((f) => f.path === FOLDER && f.type === 'tree');
    const license = top.find((f) => f.path === 'LICENSE');
    if (!site || !license) throw new SyncError('other', t.missing);
    const inside = await hub.call('GET', `${from}/trees/${site.sha}?recursive=1`);
    const files = inside.tree.filter((f) => f.type === 'blob' && !BUILT.test(f.path));
    return [...files.map((f) => ({ path: `${FOLDER}/${f.path}`, sha: f.sha })), { path: `${FOLDER}/LICENSE`, sha: license.sha }];
  } catch (e) {
    if (e.status === 404 || e.status === 422) throw new SyncError('other', t.missing);
    throw e;
  }
}

/** One file of the template as text, checked against its hash, so what is copied is exactly what was pinned. */
async function download(hub, { path, sha }) {
  const { content } = await hub.call('GET', `/repos/${SITE_TEMPLATE.repo}/git/blobs/${sha}`);
  const text = new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
  if ((await gitBlobSha(text)) !== sha) throw new SyncError('other', t.damaged(path));
  return text;
}

/**
 * Adds the site to the repo in one commit. Only paths under site/ are written, and nothing is deleted.
 * If the repo has a site/ already, nothing is written until the person agrees: the answer is then
 * { state: 'ask', replace, add, seen }, and passing `seen` back as `agreed` goes ahead. Files that changed
 * after they were shown are asked about again.
 * Otherwise { state: 'added' | 'same' }.
 */
export async function addSite(hub, agreed = null) {
  const template = await readTemplate(hub);
  const guide = deployGuide(hub.repo);
  const texts = new Map([[`${FOLDER}/DEPLOY.md`, guide]]);
  const wanted = [...template, { path: `${FOLDER}/DEPLOY.md`, sha: await gitBlobSha(guide) }];
  let result;
  await hub.update(async (files) => {
    // The license and the guide may be missing where the site was put by hand. That is no reason to touch it.
    if (template.every((f) => f.path === `${FOLDER}/LICENSE` || files.get(f.path) === f.sha)) {
      result = { state: 'same' };
      return [];
    }
    const taken = [...files.keys()].filter((p) => p === FOLDER || p.startsWith(`${FOLDER}/`));
    const changes = wanted.filter((f) => files.get(f.path) !== f.sha);
    const replace = [...(files.has(FOLDER) ? [FOLDER] : []), ...changes.map((f) => f.path).filter((p) => files.has(p))];
    if (taken.length && !(agreed && replace.every((p) => agreed[p] === files.get(p)))) {
      const add = changes.filter((f) => !files.has(f.path)).length;
      result = { state: 'ask', replace, add, seen: Object.fromEntries(replace.map((p) => [p, files.get(p)])) };
      return [];
    }
    await Promise.all(changes.filter((f) => !texts.has(f.path)).map(async (f) => texts.set(f.path, await download(hub, f))));
    result = { state: 'added' };
    return changes.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: texts.get(f.path) }));
  }, t.commit);
  return result;
}
