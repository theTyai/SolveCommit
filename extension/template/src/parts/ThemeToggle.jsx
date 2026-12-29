import { useEffect, useState } from 'react';

const SAVED = 'theme';
const system = matchMedia('(prefers-color-scheme: light)');
const saved = () => {
  try {
    return localStorage.getItem(SAVED);
  } catch {
    return null; // Storage is switched off: the choice then lasts until the page is closed.
  }
};
const now = () => document.documentElement.dataset.theme;

/** Dark or light. Follows the system until someone picks, then remembers the pick. index.html sets it before the first paint. */
export function ThemeToggle() {
  const [theme, setTheme] = useState(now);
  const apply = (next) => {
    document.documentElement.dataset.theme = next;
    setTheme(next);
  };
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  }, [theme]);
  useEffect(() => {
    const follow = () => !saved() && apply(system.matches ? 'light' : 'dark');
    system.addEventListener('change', follow);
    return () => system.removeEventListener('change', follow);
  }, []);
  const other = theme === 'dark' ? 'light' : 'dark';
  const pick = () => {
    apply(other);
    try {
      localStorage.setItem(SAVED, other);
    } catch {}
  };
  return (
    <button type="button" className="theme" onClick={pick} aria-label={`Switch to the ${other} theme`} title={`Switch to the ${other} theme`}>
      <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {theme === 'dark' ? (
          <><circle cx="10" cy="10" r="3.4" /><path d="M10 2.2v1.6M10 16.200v1.600M2.200 10h1.600M16.200 10h1.600M4.500 4.500l1.100 1.100M14.400 14.400l1.100 1.100M4.500 15.500l1.100-1.100M14.400 5.600l1.100-1.100" /></>
        ) : (
          <path d="M16.500 11.900A7 7 0 0 1 8.100 3.500a7 7 0 1 0 8.400 8.400z" />
        )}
      </svg>
    </button>
  );
}
