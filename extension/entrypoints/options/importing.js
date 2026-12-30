/** The first import: its progress, and the screen at the end. */
import { el, meter, outside, send } from '../../lib/dom';
import { strings } from '../../lib/strings';
import { importProgress, overall } from '../../lib/views';
import { app, go, save } from './app';

const t = strings.page.importing;
const d = strings.page.done;

/** Screens 4 and 5. */
export function importScreen() {
  const title = el('h1');
  const lead = el('p', { className: 'lead' });
  const list = el('ol', { className: 'progress' });
  const retry = el('button', { type: 'button', className: 'main', textContent: t.retry, onclick: () => send({ type: 'sync' }) });
  const skip = el('button', { type: 'button', textContent: t.skip, onclick: () => finish('dashboard') });
  const finish = async (route) => {
    await save({ onboarded: true });
    go(route);
  };
  let left = false;
  let stuck = false;
  let drawn = '';

  function update() {
    const p = importProgress(app.config, app.views);
    if (p.done && !left) {
      left = true;
      return void finish('done');
    }
    stuck = p.stuck;
    title.textContent = p.offline ? t.offlineTitle : p.stuck ? t.stuckTitle : t.title;
    lead.textContent = p.offline ? t.offlineText : p.stuck ? t.stuckText : t.text;
    retry.hidden = !p.stuck;
    // Redrawn only when something changed, so a link under the keyboard stays there.
    const now = JSON.stringify(p.steps);
    if (now === drawn) return;
    drawn = now;
    list.replaceChildren(
      ...p.steps.map((s) => {
        const bar = s.part === undefined || s.tone === 'done' ? null : meter(s.part, 1);
        return el(
          'li',
          { className: s.tone, 'data-step': s.id },
          el('i', { 'aria-hidden': 'true' }),
          el(
            'div',
            {},
            el('b', { textContent: s.text }),
            s.note ? el('span', { textContent: s.note }) : null,
            bar,
            s.fix
              ? el('a', {
                  className: 'button',
                  href: s.fix.href,
                  textContent: s.fix.label,
                  ...(s.fix.href.startsWith('https') ? outside : {}),
                })
              : null,
          ),
        );
      }),
    );
  }
  // Back from signing in to a platform: look again without being asked.
  const onReturn = () => document.visibilityState === 'visible' && stuck && send({ type: 'sync' });
  document.addEventListener('visibilitychange', onReturn);
  update();
  return {
    node: el(
      'section',
      { className: 'narrow card' },
      title,
      lead,
      list,
      el('div', { className: 'row' }, retry, skip),
      el('p', { className: 'hint', textContent: t.long }),
    ),
    update,
    leave: () => document.removeEventListener('visibilitychange', onReturn),
  };
}

/** Screen 6. */
export function doneScreen() {
  const facts = el('dl', { className: 'facts' });
  const update = () => {
    const { config, views } = app;
    const saved = views.reduce((n, v) => n + v.counts.github, 0);
    const unread = views.reduce((n, v) => n + v.counts.unread, 0);
    const all = overall(views);
    const rows = [
      [d.account, config.auth?.login ?? ''],
      [d.repo, el('a', { href: `https://github.com/${config.repo}`, textContent: config.repo, ...outside })],
      [d.imported, d.importedValue(saved)],
      ...(unread ? [[d.unread, d.unreadValue(unread)]] : []),
      [d.platforms, views.map((v) => `${v.name} ${v.counts.github}`).join(', ')],
      [d.status, all.status],
    ];
    facts.replaceChildren(...rows.map(([name, value]) => el('div', {}, el('dt', { textContent: name }), el('dd', {}, value))));
  };
  update();
  return {
    node: el(
      'section',
      { className: 'narrow finished card' },
      el('h1', { textContent: d.title }),
      el('p', { className: 'lead', textContent: d.text }),
      facts,
      el('p', { className: 'next', textContent: d.next }),
      el(
        'div',
        { className: 'row' },
        el('a', { id: 'deploy', className: 'button main', href: '#deploy', textContent: d.deploy }),
        el('a', { className: 'button', href: '#dashboard', textContent: d.later }),
      ),
      el('p', { className: 'hint', textContent: d.optional }),
    ),
    update,
  };
}
