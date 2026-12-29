import { use, useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { dayIn } from './day.js';
import { levelsOf, PLATFORMS } from './stats.js';

export * from './stats.js';

const base = import.meta.env.BASE_URL;
const cache = new Map();
function load(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(base + path).then((r) => {
      if (!r.ok) throw new Error(`The solutions could not be read (${r.status})`);
      return r.json();
    }));
  }
  return cache.get(path);
}

const codes = new Map();
/** The text of a problem's solution, or null when it can't be read. Always the same promise for the same problem. */
export function codeOf(p) {
  if (!codes.has(p.code))
    codes.set(p.code, fetch(base + p.code).then((r) => (r.ok ? r.text() : null)).catch(() => null));
  return codes.get(p.code);
}

/** The title of a page, after the website's own. */
export function usePage(name) {
  const { title } = useIndex();
  useEffect(() => {
    document.title = name ? `${name} · ${title}` : title;
  }, [name, title]);
}

let index;
/**
 * The site's data, with today taken from the clock so streaks and the heatmap don't wait for a rebuild.
 * Each problem's `days` lists every day it was solved on, oldest first, in the site's time zone.
 */
export const useIndex = () => use((index ??= load('data/index.json').then((i) => ({ ...i, today: dayIn(new Date(), i.timeZone), levels: levelsOf(i.problems) }))));

const views = new Map();
/**
 * What the page shows: the whole index, or one platform of it, picked with ?platform=. `platforms` lists those
 * that have problems, and `platform` is the picked one, or null for all.
 */
export function useView() {
  const index = useIndex();
  const [params] = useSearchParams();
  const platforms = Object.keys(PLATFORMS).filter((k) => index.problems.some((p) => p.platform === k));
  const asked = params.get('platform');
  const platform = platforms.length > 1 && platforms.includes(asked) ? asked : null;
  const key = platform ?? 'all';
  // One object per choice, because the counts below are kept per object.
  if (!views.has(key)) {
    const problems = index.problems.filter((p) => !platform || p.platform === platform);
    views.set(key, { ...index, problems, platforms, platform, levels: levelsOf(problems) });
  }
  return views.get(key);
}
