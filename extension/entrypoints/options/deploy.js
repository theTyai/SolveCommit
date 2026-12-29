/** Putting the website online, step by step, and saving its address. */
import { el, outside } from '../../lib/dom';
import { parseSiteUrl } from '../../lib/repos';
import { strings } from '../../lib/strings';
import { app, attempt, field, hostOf, mistake, plainInput, problem, save } from './app';

const t = strings.page.deploy;
const s = strings.page.settings;
const STEPS = ['import', 'root', 'build', 'deploy', 'address'];

/** A value to paste somewhere else, with a button that copies it. */
function copyable(text) {
  const button = el('button', { type: 'button', textContent: strings.page.copy });
  button.onclick = async () => {
    await navigator.clipboard.writeText(text).catch(() => {});
    button.textContent = strings.page.copied;
    setTimeout(() => (button.textContent = strings.page.copy), 1500);
  };
  return el('span', { className: 'copyable' }, el('code', { textContent: text }), button);
}

/** The field for the address of the deployed website. `then` runs with the saved address. */
export function addressForm(then) {
  const input = plainInput('site-url', { type: 'url', placeholder: 'https://solutions-you.vercel.app', value: app.config.siteUrl ?? '' });
  const out = problem();
  const said = el('p', { className: 'said', role: 'status' });
  const button = el('button', { textContent: s.urlSave });
  const form = el('form', { id: 'address-form', noValidate: true }, field(s.url, input, s.urlHint), button, said, out);
  form.onsubmit = async (event) => {
    event.preventDefault();
    said.textContent = '';
    await attempt(button, out, strings.page.working, async () => {
      const typed = input.value.trim();
      const siteUrl = typed ? parseSiteUrl(typed) : '';
      if (siteUrl === null) throw mistake(strings.repo.badSite, input);
      await save({ siteUrl });
      input.value = siteUrl;
      said.textContent = siteUrl ? s.urlSaved : s.urlRemoved;
      then?.(siteUrl);
    });
  };
  return form;
}

export function deployScreen() {
  const { repo } = app.config;
  const ticks = new Map();
  const count = el('p', { className: 'count', role: 'status' });
  const live = el('p', { className: 'said', role: 'status' });
  const done = () => new Set(app.config.deployed ?? []);
  const mark = async (step, on) => {
    const now = done();
    now[on ? 'add' : 'delete'](step);
    await save({ deployed: STEPS.filter((x) => now.has(x)) });
    draw();
  };
  const extra = {
    import: () =>
      el(
        'p',
        { className: 'row' },
        copyable(repo.split('/')[1]),
        el('a', { className: 'button main', href: 'https://vercel.com/new', textContent: t.open, ...outside }),
      ),
    root: () => el('p', {}, copyable('site')),
    address: () => addressForm((url) => void mark('address', Boolean(url))),
  };
  const items = STEPS.map((step) => {
    const [title, text] = t.steps[step];
    const tick = el('input', {
      type: 'checkbox',
      id: `step-${step}`,
      'aria-label': t.mark(title),
      onchange: () => void mark(step, tick.checked),
    });
    // Saving the address is what ticks the last one.
    if (step === 'address') tick.disabled = true;
    ticks.set(step, tick);
    return el('li', {}, tick, el('div', {}, el('h2', { textContent: title }), el('p', { textContent: text }), extra[step]?.()));
  });
  function draw() {
    const now = done();
    if (app.config.siteUrl) now.add('address');
    for (const [step, tick] of ticks) tick.checked = now.has(step);
    count.textContent = t.progress(now.size, STEPS.length);
    live.textContent = app.config.siteUrl ? t.live(hostOf(app.config.siteUrl)) : '';
  }
  draw();
  const early = app.config.site?.state === 'pending' || app.config.site?.state === 'off';
  return {
    node: el(
      'section',
      { className: 'narrow card' },
      el('h1', { textContent: t.title }),
      el('p', { className: 'lead', textContent: t.why }),
      el('p', { textContent: early ? t.notYet : t.optional }),
      count,
      el('ol', { className: 'checklist' }, items),
      live,
      el('p', {}, el('a', { href: '#dashboard', textContent: t.back })),
    ),
    update: draw,
  };
}
