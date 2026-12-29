/** The profile shown on top of the portfolio site. It lives in the person's repo, in solvecommit.json. */
import { parseSiteUrl } from './repos';
import { SyncError } from './state';
import { strings } from './strings';

const t = strings.profile;
export const PROFILE_FILE = 'solvecommit.json';

/** What a name may look like on each site, and the address people may paste instead: "leetcode.com/u/me". */
const HANDLES = {
  leetcode: [/^[\w-]{1,40}$/, /^leetcode\.com\/(?:u\/)?([^/?#]+)/i],
  codeforces: [/^[\w.-]{1,40}$/, /^codeforces\.com\/profile\/([^/?#]+)/i],
  codechef: [/^\w{1,40}$/, /^codechef\.com\/users\/([^/?#]+)/i],
  // CSES profiles have a number, not a name, in their address.
  cses: [/^\d{1,9}$/, /^cses\.fi\/user\/(\d+)/i],
  geeksforgeeks: [/^[\w.-]{1,60}$/, /^geeksforgeeks\.org\/(?:user|profile)\/([^/?#]+)/i],
  github: [/^[a-z\d][a-z\d-]{0,38}$/i, /^github\.com\/([^/?#]+)/i],
  x: [/^\w{1,15}$/, /^(?:x|twitter)\.com\/([^/?#]+)/i],
};
/** In the order they are written and shown. */
export const PROFILE_FIELDS = [
  'name',
  'bio',
  'avatar',
  'leetcode',
  'codeforces',
  'codechef',
  'cses',
  'geeksforgeeks',
  'github',
  'linkedin',
  'x',
  'website',
  'goal',
];

const bad = (field) => Object.assign(new SyncError('input', t.bad[field]), { name: field });

function handleOf(site, typed) {
  const [valid, page] = HANDLES[site];
  const bare = typed.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  const name = page.exec(bare)?.[1] ?? typed.replace(/^@/, '');
  if (!valid.test(name)) throw bad(site);
  return name;
}

/** Checks what was typed. Empty fields are left out. Throws an error whose `name` is the field to correct. */
export function cleanProfile(typed) {
  const out = {};
  for (const field of PROFILE_FIELDS) {
    const text = String(typed[field] ?? '')
      .trim()
      .replace(/\s+/g, ' ');
    if (!text) continue;
    if (field === 'name' || field === 'bio') {
      out[field] = text.slice(0, field === 'name' ? 60 : 160);
    } else if (field === 'goal') {
      if (!/^\d{1,3}$/.test(text) || !Number(text)) throw bad(field);
      out[field] = Number(text);
    } else if (HANDLES[field]) {
      out[field] = handleOf(field, text);
    } else {
      const url = parseSiteUrl(text);
      if (!url) throw bad(field);
      if (field === 'linkedin' && !/^(\w+\.)?linkedin\.com$/.test(new URL(url).hostname)) throw bad(field);
      // What LinkedIn adds to a shared address only says who shared it.
      out[field] = field === 'linkedin' ? url.replace(/[?#].*$/, '') : url;
    }
  }
  return out;
}

async function read(hub, sha) {
  try {
    const file = JSON.parse(await hub.blob(sha));
    if (file && typeof file === 'object' && !Array.isArray(file)) return file;
  } catch (e) {
    if (e instanceof SyncError) throw e;
  }
  // Not valid JSON: saving puts a good one in its place.
  return null;
}

/** The profile in the repo, or null without one. */
export async function loadProfile(hub) {
  await hub.connect();
  const file = (await hub.tree((await hub.head()).tree)).find((f) => f.path === PROFILE_FILE);
  return file ? read(hub, file.sha) : null;
}

/** Saves the profile in one commit, or in none if nothing changed. Anything else in the file is kept. Returns whether it changed. */
export async function saveProfile(hub, profile) {
  let changed = false;
  await hub.update(async (files) => {
    const sha = files.get(PROFILE_FILE);
    const old = sha ? await read(hub, sha) : null;
    const extra = Object.entries(old ?? {}).filter(([key]) => !PROFILE_FIELDS.includes(key));
    const next = { ...profile, ...Object.fromEntries(extra) };
    changed = JSON.stringify(old) !== JSON.stringify(next);
    return changed ? [{ path: PROFILE_FILE, mode: '100644', type: 'blob', content: JSON.stringify(next, null, 2) + '\n' }] : [];
  }, t.commit);
  return changed;
}
