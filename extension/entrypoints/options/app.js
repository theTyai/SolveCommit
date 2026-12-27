/** What every part of the SolveCommit page shares: the settings, a GitHub connection, and small pieces of the interface. */
import { browser } from 'wxt/browser';
import { freshConfig } from '../../lib/auth';
import { clock, el, now, send } from '../../lib/dom';
import { GitHub } from '../../lib/github';
import * as store from '../../lib/store';
import { strings } from '../../lib/strings';
import { platformView } from '../../lib/views';

export const web = (...args) => fetch(...args);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const API = 'https://api.github.com/*';
export const here = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** What is stored, read again on every change. */
export const app = { config: undefined, platforms: [], views: [], activity: [] };

export async function refresh() {
  app.config = await store.loadConfig();
  app.platforms = store.isReady(app.config) ? await store.loadPlatforms(app.config) : [];
  app.views = app.platforms.map((p) => platformView(p.site, p.state, { ...p, now: now(), clock }));
  app.activity = await store.loadActivity();
}

export async function save(change) {
  app.config = await store.updateConfig(change);
}

/** GitHub, with a token that is good for a while. */
export async function hub(repo) {
  const before = app.config?.token;
  const config = await freshConfig(store, web, now);
  // A sync that was using the old token has stopped, so it is started again.
  if (config.token !== before) send({ type: 'sync' });
  app.config = config;
  return new GitHub(web, now, repo ?? config.repo ?? '', config.token, config.auth?.kind);
}

/** Moves to another part of the page. */
export const go = (route) => {
  if (location.hash === `#${route}`) dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = route;
};

/** A place for what went wrong. Screen readers say it when it appears. */
export const problem = () => el('p', { className: 'problem', role: 'alert' });

/** A mistake in one field: explained, with the cursor in the field. */
export const mistake = (message, field) => Object.assign(new Error(message), { kind: 'input', field });

/** Runs a button's work with the button off, and says what went wrong in `out`. Returns whether it worked. */
export async function attempt(button, out, label, work) {
  out.textContent = '';
  const before = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try {
    await work((text) => (button.textContent = text));
    return true;
  } catch (e) {
    if (e.kind !== 'cancelled') out.textContent = e.message || strings.errors.unknown;
    e.field?.focus();
    return false;
  } finally {
    button.disabled = false;
    button.textContent = before;
  }
}

/** A labelled field. `hint` can be text or elements. */
export function field(label, input, hint) {
  const hintId = `${input.id}-hint`;
  if (hint) input.setAttribute('aria-describedby', hintId);
  return el(
    'div',
    { className: 'field' },
    el('label', { htmlFor: input.id, textContent: label }),
    hint ? el('p', { className: 'hint', id: hintId }, hint) : null,
    input,
  );
}
export const plainInput = (id, props = {}) => el('input', { id, autocomplete: 'off', spellcheck: false, ...props });

/** Asks before something that can't be taken back. Resolves to whether the person agreed. */
export function confirm({ title, text, button }) {
  const box = el(
    'dialog',
    { 'aria-labelledby': 'ask-title' },
    el(
      'form',
      { method: 'dialog' },
      el('h2', { id: 'ask-title', textContent: title }),
      ...[text].flat().map((t) => el('p', { textContent: t })),
      el(
        'div',
        { className: 'row' },
        el('button', { value: 'yes', className: 'main', textContent: button }),
        el('button', { value: '', textContent: strings.page.cancel }),
      ),
    ),
  );
  document.body.append(box);
  box.showModal();
  return new Promise((done) => {
    box.onclose = () => {
      box.remove();
      done(box.returnValue === 'yes');
    };
  });
}

/** A profile picture, or the first letter of the name while there is none. */
export function avatar(auth, size) {
  const letter = el('span', { className: 'avatar', textContent: (auth?.login ?? '?')[0].toUpperCase(), 'aria-hidden': 'true' });
  if (!auth?.avatar?.startsWith('https://')) return letter;
  const url = new URL(auth.avatar);
  url.searchParams.set('s', String(size * 2));
  const img = el('img', { className: 'avatar', src: url.href, alt: '', width: size, height: size, referrerPolicy: 'no-referrer' });
  img.onerror = () => img.replaceWith(letter);
  return img;
}

/** Asks Firefox whether the person's name may be sent to GitHub. Other browsers have no such question. Call it in a click. */
export const askForName = () =>
  import.meta.env.FIREFOX
    ? browser.permissions.request({ data_collection: ['personallyIdentifyingInfo'] }).catch(() => false)
    : Promise.resolve(true);

export const hostOf = (url) => new URL(url).host;
