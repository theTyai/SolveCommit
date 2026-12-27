/**
 * Lists every version of every template file that is in git, as { path in the person's repo: [blob sha] }, in
 * lib/site-versions.json. That is how an update of the portfolio website knows a file nobody has changed from one the
 * person has made their own. Run it after committing a change to template/: npm run site:versions
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const log = execFileSync('git', ['log', '--format=', '--raw', '--no-abbrev', '--no-renames', '--', 'template'], { encoding: 'utf8' });
const versions = {};
for (const line of log.split('\n')) {
  const [info, path] = line.split('\t');
  const sha = info.split(' ')[3];
  if (!path || /^0+$/.test(sha)) continue;
  const at = path.replace(/^extension\/template/, 'site');
  versions[at] = [...new Set([...(versions[at] ?? []), sha])];
}
const sorted = Object.fromEntries(Object.entries(versions).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync('lib/site-versions.json', JSON.stringify(sorted, null, 2) + '\n');
