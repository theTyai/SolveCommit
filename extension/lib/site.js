/** Puts the portfolio site into the person's own repo, so they can put it online themselves. The site itself is in template/. */
import { gitBlobSha } from './format';
import { deployGuide, strings } from './strings';

const t = strings.site;
const FOLDER = 'site';

/** The site's files as text, by their path in the person's repo. What a local build of the template leaves behind stays out. */
export const SITE_FILES = Object.fromEntries(
  Object.entries(
    import.meta.glob(['../template/**', '!../template/dist/**', '!../template/public/data/**'], {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, text]) => [path.replace('../template', FOLDER), text]),
);

/**
 * Adds the site to the repo in one commit. Only paths under site/ are written, and nothing is deleted.
 * If the repo has a site/ already, nothing is written until the person agrees: the answer is then
 * { state: 'ask', replace, add, seen }, and passing `seen` back as `agreed` goes ahead. Files that changed
 * after they were shown are asked about again.
 * Otherwise { state: 'added' | 'same' }.
 */
export async function addSite(hub, agreed = null) {
  const wanted = await Promise.all(
    Object.entries({ ...SITE_FILES, [`${FOLDER}/DEPLOY.md`]: deployGuide(hub.repo) }).map(async ([path, text]) => ({
      path,
      text,
      sha: await gitBlobSha(text),
    })),
  );
  const notes = [`${FOLDER}/LICENSE`, `${FOLDER}/DEPLOY.md`];
  let result;
  await hub.update(async (files) => {
    // The license and the guide may be missing where the site was put by hand. That is no reason to touch it.
    if (wanted.every((f) => notes.includes(f.path) || files.get(f.path) === f.sha)) {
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
    result = { state: 'added' };
    return changes.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: f.text }));
  }, t.commit);
  return result;
}
