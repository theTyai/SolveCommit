/** Picking the theme. public/theme.js puts it on the page before the first paint. */
import { icon } from './icons';
import { el } from './dom';
import { strings } from './strings';

const t = strings.theme;

/** 'system', 'light' or 'dark'. */
export const picked = () => localStorage.getItem('theme') ?? 'system';

export function pick(theme) {
  if (theme === 'system') localStorage.removeItem('theme');
  else localStorage.setItem('theme', theme);
  dispatchEvent(new Event('themepick'));
}

/** The button with the sun or the moon: it switches to the other one. */
export function themeButton() {
  const button = el('button', { type: 'button', id: 'theme', className: 'icon-button' });
  const draw = () => {
    const other = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    button.title = t.to[other];
    button.setAttribute('aria-label', t.to[other]);
    button.replaceChildren(icon(other === 'light' ? 'sun' : 'moon'));
    button.onclick = () => pick(other);
  };
  addEventListener('themechange', draw);
  draw();
  return button;
}

/** System, light or dark, for Settings. */
export function themePicker() {
  const box = el('fieldset', { className: 'segments', id: 'theme-picker' }, el('legend', { className: 'sr', textContent: t.name }));
  const inputs = Object.keys(t.names).map((value) => {
    const input = el('input', { type: 'radio', name: 'theme', value, id: `theme-${value}`, onchange: () => pick(value) });
    box.append(el('label', { htmlFor: input.id }, input, el('span', { textContent: t.names[value] })));
    return input;
  });
  const draw = () => inputs.forEach((i) => (i.checked = i.value === picked()));
  addEventListener('themechange', draw);
  draw();
  return box;
}
