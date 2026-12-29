/** Which screen to show. The address (#dashboard, #settings/repo, …) picks it, once onboarding is behind the person. */
import { browser } from 'wxt/browser';
import { $, el } from '../../lib/dom';
import { fillText, strings } from '../../lib/strings';
import { themeButton } from '../../lib/theme';
import { app, avatar, refresh } from './app';
import { dashboard } from './dashboard';
import { deployScreen } from './deploy';
import { help } from './help';
import { doneScreen, importScreen } from './importing';
import { repoPicker } from './repo';
import { settings } from './settings';
import { setupScreen } from './setup';
import { welcome } from './signin';

const t = strings.page;
let screen = null;
let shown = '';
/** On the way through GitHub: the welcome screen is still there, but the step is the next one. */
let signingIn = false;

/** { id, step } of the screen that is due. `step` is the place in onboarding, or undefined after it. */
function due() {
  const { config, views } = app;
  const [route, part] = location.hash.slice(1).split('/');
  if (route === 'help') return { id: 'help', part };
  const ended = views.some((v) => v.errorKind === 'github-auth' && !v.running);
  if (!config?.token) return { id: config?.repo ? 'back' : 'new', step: config?.repo ? undefined : Number(signingIn) };
  if (ended) return { id: 'ended' };
  if (!config.setupDone) return { id: 'setup', step: 2 };
  if (!config.repo || config.repoTrouble) return { id: 'repo', step: 2 };
  if (route === 'settings') return { id: 'settings', part };
  if (!config.onboarded) return { id: 'import', step: 3 };
  if (route === 'done') return { id: 'done', step: 4 };
  if (route === 'deploy') return { id: 'deploy' };
  return { id: 'dashboard' };
}

const make = {
  new: () => {
    const busy = (yes) => {
      signingIn = yes;
      frame({ id: 'new', step: Number(yes) });
    };
    const then = () => {
      signingIn = false;
      return draw();
    };
    return welcome('new', then, busy);
  },
  back: () => welcome('back', draw),
  ended: () => welcome('ended', draw),
  repo: () => {
    const picker = repoPicker({ then: draw });
    picker.node.classList.add('card');
    return picker;
  },
  setup: () => setupScreen({ then: draw }),
  import: importScreen,
  done: doneScreen,
  deploy: deployScreen,
  dashboard,
  settings: () => settings({ redraw: () => draw(true) }),
  help: ({ part }) => help(part),
};

function frame({ id, step }) {
  const inside = step === undefined && !['back', 'ended'].includes(id) && app.config?.onboarded;
  $('nav').hidden = !inside;
  $('nav').replaceChildren(
    ...Object.entries(t.nav).map(([route, name]) =>
      el('a', { href: `#${route}`, textContent: name, 'aria-current': route === id ? 'page' : undefined }),
    ),
  );
  $('steps').hidden = step === undefined;
  if (step !== undefined) {
    $('steps').setAttribute('aria-label', t.stepOf(step + 1, t.steps.length, t.steps[step]));
    $('steps').replaceChildren(
      ...t.steps.map((name, i) =>
        el(
          'li',
          { className: i < step ? 'done' : i === step ? 'now' : '', 'aria-current': i === step ? 'step' : undefined },
          el('i'),
          el('span', { textContent: name }),
        ),
      ),
    );
  }
  const { auth, token } = app.config ?? {};
  $('who').replaceChildren(...(token && auth?.login ? [avatar(auth, 28), el('span', { textContent: auth.login })] : []));
}

/** Shows the screen that is due. `again` builds it anew even if it is the one on show. */
async function draw(again = false) {
  await refresh();
  const next = due();
  const key = `${next.id}`;
  frame(next);
  if (key !== shown || again) {
    screen?.leave?.();
    const first = !shown;
    shown = key;
    screen = make[next.id](next);
    $('main').replaceChildren(screen.node);
    const title = $('main').querySelector('h1')?.textContent;
    document.title = title && next.id !== 'new' ? `${title} · ${t.title}` : t.title;
    if (!first) {
      scrollTo(0, 0);
      $('main').focus({ preventScroll: true });
    }
  } else screen.update?.();
  if (next.id === 'settings' && next.part) {
    const at = $(`s-${next.part}`);
    at?.scrollIntoView();
    at?.querySelector('h2').focus({ preventScroll: true });
  }
}

/** Storage changes many times a second during an import. Only the look of the screen follows, a few times a second. */
let waiting = false;
async function follow() {
  if (waiting) return;
  waiting = true;
  await new Promise((r) => setTimeout(r, 200));
  waiting = false;
  await refresh();
  const next = due();
  // Signing in and choosing a repo change the settings halfway through. Those screens move on by themselves.
  const busy = ['new', 'back', 'ended', 'repo', 'setup'].includes(shown);
  if (next.id !== shown && !busy) return draw();
  frame(busy ? { id: shown, step: { new: Number(signingIn), repo: 2, setup: 2 }[shown] } : next);
  screen?.update?.();
}

fillText();
$('tools').append(themeButton());
addEventListener('hashchange', () => void draw());
browser.storage.onChanged.addListener(() => void follow());
// Times such as "3 min ago", and a sync that went quiet.
setInterval(() => void follow(), 15_000);
void draw();
