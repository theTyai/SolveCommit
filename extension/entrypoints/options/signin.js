/** Signing in to GitHub, and what happens right after. */
import { browser } from 'wxt/browser';
import { signInWithApp } from '../../lib/auth';
import { GITHUB_SCOPES, usesApp } from '../../lib/config';
import { requestCode, waitForToken } from '../../lib/device';
import { el, now, send } from '../../lib/dom';
import { GitHub } from '../../lib/github';
import { openRepo } from '../../lib/repos';
import { SyncError } from '../../lib/state';
import * as store from '../../lib/store';
import { strings } from '../../lib/strings';
import { API, app, attempt, here, problem, refresh, save, sleep, web } from './app';

const t = strings.page.welcome;
const c = strings.page.code;

/** Keeps a new token, and goes on where the person was. Throws when the repo they had can't be written to any more. */
async function useGrant({ token, ...rest }, kind) {
  const gh = new GitHub(web, now, app.config?.repo ?? '', token, kind);
  const me = await gh.me();
  await save((old) => ({
    version: 3,
    timeZone: here,
    importSince: 0,
    leetcode: { enabled: true },
    setupDone: false,
    onboarded: false,
    ...old,
    token,
    auth: { kind, ...me, ...rest },
  }));
  await store.addActivity({ at: now(), kind: 'connected', title: me.login });
  if (app.config.repo) {
    try {
      await openRepo(gh);
    } catch (e) {
      // Another account, or one without access: the repo step explains and offers others.
      if (e.kind !== 'repo') throw e;
      await save({ repoTrouble: true });
    }
    // Clears "sign-in ended" and picks up what was solved meanwhile.
    send({ type: 'configured', reset: [] });
  }
  await refresh();
}

/** Signs in with a code pasted on GitHub. The code is copied and GitHub opened, so there is one thing to do: paste it. */
async function withCode(box, scope, signal) {
  const code = await requestCode(web, now, { scope });
  const state = el('p', { className: 'hint', role: 'status', textContent: c.waiting });
  const text = el('p');
  const button = el('button', { className: 'main', type: 'button' });
  let tab;
  const copy = () =>
    navigator.clipboard.writeText(code.userCode).then(
      () => true,
      () => false,
    );
  const open = async () => {
    if (tab && (await browser.tabs.update(tab.id, { active: true }).catch(() => null))) return;
    tab = await browser.tabs.create({ url: code.url });
  };
  const show = (copied) => {
    text.textContent = copied ? c.copied : c.notCopied;
    button.textContent = copied ? c.again : c.open;
  };
  button.onclick = async () => {
    show(await copy());
    await open();
  };
  const copied = await copy();
  show(copied);
  box.replaceChildren(
    el('h2', { textContent: c.title }),
    el('output', { id: 'code', textContent: code.userCode }),
    text,
    el(
      'div',
      { className: 'row' },
      button,
      el('button', { type: 'button', textContent: strings.page.cancel, onclick: () => signal.stop() }),
    ),
    state,
  );
  box.hidden = false;
  if (copied) await open();
  else button.focus();
  const cancelled = new Promise((r) => signal.addEventListener('abort', r));
  const grant = await waitForToken(web, now, (ms) => Promise.race([sleep(ms), cancelled]), code, { signal });
  // Back to where they came from. The tab that asked is this one.
  const self = await browser.tabs.getCurrent().catch(() => null);
  if (self) void browser.tabs.update(self.id, { active: true }).catch(() => {});
  return grant;
}

/**
 * The button "Continue with GitHub", with everything it needs: { button, box, out }. Used on the welcome screen, for
 * wider access, and in Settings. `then` runs once the person is signed in. `busy` hears when it starts, and when it failed.
 */
export function signInParts({ label = t.button, scope = GITHUB_SCOPES, then, busy }) {
  const box = el('div', { className: 'code-box', hidden: true });
  const out = problem();
  const button = el('button', { id: 'sign-in', className: 'main', type: 'button', textContent: label });
  button.onclick = async () => {
    // Ask while the click still counts. github.com is needed for the sign-in only.
    const byApp = usesApp() && scope === GITHUB_SCOPES;
    const access = browser.permissions.request({ origins: byApp ? [API] : [API, 'https://github.com/*'] }).catch(() => false);
    const stop = new AbortController();
    stop.signal.stop = () => stop.abort();
    busy?.(true);
    const ok = await attempt(button, out, t.opening, async () => {
      if (!(await access)) throw new SyncError('access', t.needAccess);
      let kind = 'oauth';
      let grant;
      if (byApp) {
        try {
          grant = await signInWithApp(browser.identity, web, now);
          kind = 'app';
        } catch (e) {
          // Our server is out of reach. The way without it still works, if github.com may be used.
          if (e.kind !== 'network' || !(await browser.permissions.contains({ origins: ['https://github.com/*'] }))) throw e;
        }
      }
      if (!grant) {
        button.hidden = true;
        grant = await withCode(box, scope, stop.signal);
      }
      await useGrant(grant, kind);
    });
    box.hidden = true;
    box.replaceChildren();
    button.hidden = false;
    if (ok) return then?.();
    busy?.(false);
    button.focus();
  };
  return { button, box, out };
}

/** Screen 1. `kind` is 'new', 'back' after Disconnect, or 'ended' when GitHub turned the sign-in down. */
export function welcome(kind, then, busy) {
  const { button, box, out } = signInParts({ then, busy });
  const repo = app.config?.repo;
  const [title, text] = { new: [t.title, t.text], back: [t.backTitle, t.backText(repo)], ended: [t.endedTitle, t.endedText(repo)] }[kind];
  return {
    node: el(
      'section',
      { className: 'welcome' },
      el(
        'div',
        {},
        el('h1', { textContent: title }),
        el('p', { className: 'lead', textContent: text }),
        button,
        box,
        out,
        el('p', { className: 'hint' }, usesApp() ? t.scopeApp : t.scope, ' ', t.next),
      ),
      kind === 'new' ? field() : null,
    ),
  };
}

/** A year of cells filling in, the way a repository does. Decoration. */
function field() {
  const cells = el('div', { className: 'field-of-days', 'aria-hidden': 'true' });
  let seed = 7;
  for (let i = 0; i < 7 * 24; i++) {
    seed = (seed * 16807) % 2147483647;
    const week = Math.floor(i / 7);
    const luck = (seed % 1000) / 1000;
    const level = luck < 0.62 - week / 52 ? 0 : 1 + (seed % 4);
    const cell = el('i', { className: `h${level}` });
    cell.style.setProperty('--wait', `${week * 45 + (i % 7) * 12}ms`);
    cells.append(cell);
  }
  return cells;
}
