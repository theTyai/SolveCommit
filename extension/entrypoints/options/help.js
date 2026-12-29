/** Questions, what's new, and links. */
import { browser } from 'wxt/browser';
import { changelog } from '../../lib/changelog';
import { WEBSITE } from '../../lib/config';
import { el, outside } from '../../lib/dom';
import * as store from '../../lib/store';
import { strings } from '../../lib/strings';

const t = strings.page.help;

export function help(part) {
  void store.saveNews(null);
  const links = [
    [t.website, `${WEBSITE}/`],
    [t.faq, `${WEBSITE}/faq`],
    [t.privacy, `${WEBSITE}/privacy`],
    [t.problem, 'https://github.com/theTyai/SolveCommit/issues'],
  ];
  return {
    node: el(
      'section',
      { className: 'narrow help card' },
      el('h1', { textContent: t.title }),
      t.questions.map(([q, a]) => el('details', {}, el('summary', { textContent: q }), el('p', { textContent: a }))),
      el(
        'details',
        { id: 'changes', open: part === 'new' },
        el('summary', { textContent: t.changes }),
        changelog.map(({ version, date, changes }) =>
          el(
            'div',
            {},
            el('h3', { textContent: `${version}, ${date}` }),
            el(
              'ul',
              {},
              changes.map((c) => el('li', { textContent: c })),
            ),
          ),
        ),
      ),
      el(
        'p',
        { className: 'row' },
        links.map(([text, href]) => el('a', { href, textContent: text, ...outside })),
      ),
      el('p', { className: 'hint', textContent: t.version(browser.runtime.getManifest().version) }),
    ),
  };
}
