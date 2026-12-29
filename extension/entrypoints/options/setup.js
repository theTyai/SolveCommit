/** Setup on one screen: the repository, the platforms, and one button. */
import { browser } from 'wxt/browser';
import { installPage } from '../../lib/auth';
import { el } from '../../lib/dom';
import { strings } from '../../lib/strings';
import { app, mistake } from './app';
import { platformForm } from './platforms';
import { repoPicker, useRepo } from './repo';

const t = strings.page.setup;

export function setupScreen({ then }) {
  const opened = el('p', { className: 'hint', role: 'status' });
  let sent = false;
  const picker = repoPicker({
    inline: true,
    chosen: app.config.repoTrouble ? undefined : app.config.repo,
    // Signed in, but no repository is open to us yet: GitHub's page for that is the only way on, so it opens by itself.
    onEmpty: () => {
      if (sent || app.config.auth?.kind !== 'app') return;
      sent = true;
      opened.textContent = t.opened;
      void browser.tabs.create({ url: installPage() });
    },
    onList: () => (opened.textContent = ''),
  });
  const form = platformForm({
    first: true,
    askName: true,
    before: async () => {
      const name = picker.picked();
      if (!name) throw mistake(t.pickRepo, picker.node.querySelector('input'));
      await useRepo(name);
    },
    then,
  });
  const part = (id, title, ...inside) =>
    el(
      'section',
      { id, className: 'card', 'aria-labelledby': `${id}-title` },
      el('h2', { id: `${id}-title`, textContent: title }),
      ...inside,
    );
  return {
    node: el(
      'div',
      { className: 'setup' },
      el('h1', { textContent: t.title }),
      el('p', { className: 'lead', textContent: t.text }),
      el('div', { className: 'setup-parts' }, part('setup-repo', t.repo, opened, picker.node), part('setup-platforms', t.platforms, form)),
    ),
    leave: picker.leave,
  };
}
