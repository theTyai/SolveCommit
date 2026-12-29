/** Choosing the one repository, or making it. */
import { installPage } from '../../lib/auth';
import { PRIVATE_SCOPES } from '../../lib/config';
import { el, now, outside, send } from '../../lib/dom';
import { createRepo, listRepos, lookInside, newRepoPage, openRepo, parseRepo, repoName } from '../../lib/repos';
import * as store from '../../lib/store';
import { strings } from '../../lib/strings';
import { app, askForName, attempt, confirm, field, hub, plainInput, problem, refresh, save } from './app';
import { signInParts } from './signin';

const t = strings.page.repo;
const s = strings.page.settings;
const SHOWN = 30;

/** Whether this sign-in reaches private repos. */
const seesPrivate = () => app.config.auth?.kind !== 'oauth' || app.config.auth.scopes?.includes('repo');

/** Makes `name` the repo everything goes to. The old one is left exactly as it is. */
export async function useRepo(name) {
  const gh = await hub(name);
  await openRepo(gh);
  // GitHub names ignore case, so "me/Repo" and "me/repo" are one repo.
  const changed = app.config.repo?.toLowerCase() !== gh.repo.toLowerCase();
  if (changed) {
    const again = { importSince: 0, username: undefined };
    await save((old) => ({
      repo: gh.repo,
      siteUrl: '',
      profile: undefined,
      deployed: [],
      site: { state: 'pending' },
      onboarded: false,
      ...again,
      ...Object.fromEntries(store.OTHER_SITES.filter((x) => old[x]).map((x) => [x, { ...old[x], ...again }])),
    }));
    await store.addActivity({ at: now(), kind: 'repo', title: gh.repo });
  }
  await save({ repoTrouble: false });
  send({ type: 'configured', reset: changed ? ['leetcode', ...store.OTHER_SITES] : [] });
  await refresh();
}

/**
 * Finding or making a repo. "Change repository" in Settings has a button of its own, and `then` runs once a repo was
 * chosen. In setup it is `inline`: the screen around it asks `picked()` when its button is pressed. There `chosen` is
 * the repo to start with, `onEmpty` hears that none can be used yet, and `onList` that there are some.
 */
export function repoPicker({ then, cancel, inline = false, chosen, onEmpty, onList }) {
  let repos = null;
  let picked = null;
  let left = false;
  let look = 0;
  const from = app.config.repo;
  const byApp = app.config.auth?.kind === 'app';
  const out = problem();

  // --- Existing ---
  const search = plainInput('repo-search', { type: 'search', placeholder: t.search });
  search.setAttribute('aria-label', `${t.search}. ${t.searchHint}`);
  const list = el('ul', { className: 'repos' });
  const note = el('p', { className: 'hint', role: 'status' });
  const about = el('p', { className: 'about', role: 'status' });
  const use = el('button', { className: 'main', type: 'button', textContent: t.usePlain, disabled: true });

  async function pick(name) {
    picked = name;
    use.disabled = false;
    use.textContent = t.use(name);
    for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.repo === name));
    out.textContent = '';
    about.textContent = t.looking;
    const mine = ++look;
    let text;
    try {
      const { total, site } = await lookInside(await hub(name));
      text = total ? t.found(total, site) : site ? `${t.fresh} ${t.siteFolder}` : t.fresh;
    } catch (e) {
      // An empty repo is fine: it gets a README. Anything else is explained now rather than after the next click.
      text = e.kind === 'empty' ? t.fresh : e.message;
    }
    if (mine === look) about.textContent = text;
  }

  const row = (r) => {
    const button = el(
      'button',
      { type: 'button', 'data-repo': r.fullName, 'aria-pressed': String(picked === r.fullName), onclick: () => pick(r.fullName) },
      el('span', { className: 'repo-name' }, el('span', { textContent: `${r.owner}/` }), el('b', { textContent: r.name })),
      el('span', { className: r.private ? 'tag private' : 'tag', textContent: r.private ? t.private : t.public }),
      el('span', { className: 'repo-about', textContent: [r.description, r.branch && t.branch(r.branch)].filter(Boolean).join(', ') }),
    );
    return el('li', {}, button);
  };

  function draw() {
    if (!repos) return;
    const words = search.value.toLowerCase().trim();
    const found = repos.filter((r) => `${r.fullName} ${r.description}`.toLowerCase().includes(words));
    const typed = parseRepo(search.value);
    const rows = found.slice(0, SHOWN).map(row);
    // Someone with hundreds of repos, or one of an organisation, can still name it.
    if (typed && !found.some((r) => r.fullName.toLowerCase() === typed.toLowerCase()))
      rows.unshift(
        el(
          'li',
          {},
          el(
            'button',
            { type: 'button', 'data-repo': typed, 'aria-pressed': String(picked === typed), onclick: () => pick(typed) },
            el('b', { textContent: t.typed(typed) }),
          ),
        ),
      );
    list.replaceChildren(...rows);
    note.textContent = !repos.length ? t.none : !rows.length ? t.noMatch : found.length > SHOWN ? t.more(found.length - SHOWN) : '';
  }
  search.oninput = draw;

  async function load() {
    note.textContent = t.loading;
    try {
      repos = await listRepos(await hub(), app.config.auth?.kind);
      if (left) return;
      draw();
      if (!repos.length) onEmpty?.();
      else onList?.();
      // Nothing to choose between, or chosen before.
      const only = repos.length === 1 ? repos[0].fullName : null;
      const again = repos.find((r) => r.fullName.toLowerCase() === chosen?.toLowerCase())?.fullName;
      if (inline && !picked && (again ?? only)) void pick(again ?? only);
    } catch (e) {
      note.textContent = '';
      out.textContent = e.message;
    }
  }

  async function choose(button, name) {
    // Asked in the click. Without a yes the website shows the repo's owner instead.
    const mayName = askForName();
    const switching = from && from.toLowerCase() !== name().toLowerCase();
    await mayName;
    if (switching && !(await confirm({ title: s.switchAsk(name()), text: s.switchText(from, name()), button: s.switchButton }))) return;
    if (await attempt(button, out, strings.page.working, () => useRepo(name()))) await then();
  }
  use.onclick = () => choose(use, () => picked);

  const reload = el('button', { type: 'button', className: 'link', textContent: t.reload, onclick: load });
  const access = byApp
    ? el(
        'p',
        { className: 'hint' },
        `${t.giveAccessText} `,
        el('a', { href: installPage(), textContent: t.giveAccess, ...outside }),
        '. ',
        reload,
      )
    : null;
  const existing = el(
    'div',
    { id: 'pane-existing' },
    el('div', { className: 'field' }, search),
    list,
    note,
    access,
    about,
    inline ? null : use,
  );

  // --- New ---
  const name = plainInput('repo-name', { value: 'solutions', maxLength: 100 });
  const isPrivate = el('input', { type: 'radio', name: 'visibility', id: 'repo-private', disabled: !seesPrivate() });
  const isPublic = el('input', { type: 'radio', name: 'visibility', id: 'repo-public', checked: true });
  const create = el('button', { className: 'main', textContent: t.createButton });
  const instead = el('p', { hidden: true });
  const radio = (input, label, hint) =>
    el(
      'label',
      { className: 'choice', htmlFor: input.id },
      input,
      el('span', {}, el('b', { textContent: label }), el('span', { textContent: hint })),
    );
  const form = el(
    'form',
    { id: 'pane-new', hidden: true, noValidate: true },
    field(t.name, name),
    el(
      'fieldset',
      {},
      el('legend', { textContent: t.visibility }),
      radio(isPublic, t.public, t.publicHint),
      radio(isPrivate, t.private, t.privateHint),
    ),
    seesPrivate() ? null : morePrivate(then ?? (() => load())),
    create,
    instead,
  );
  let made = null;
  form.onsubmit = async (event) => {
    event.preventDefault();
    const mayName = inline ? null : askForName();
    instead.hidden = true;
    const worked = await attempt(create, out, strings.page.working, async () => {
      try {
        // Made already, and then something else went wrong: don't make a second one.
        made ??= await createRepo(await hub(), { name: name.value, isPrivate: isPrivate.checked });
      } catch (e) {
        if (e.kind === 'cannot-create') {
          instead.replaceChildren(
            el('a', { className: 'button', href: newRepoPage(repoName(name.value)), textContent: t.onGitHub, ...outside }),
            byApp ? el('span', { className: 'hint', textContent: ` ${t.thenAccess} ` }) : '',
            byApp ? el('a', { href: installPage(), textContent: t.giveAccess, ...outside }) : '',
          );
          instead.hidden = false;
        }
        e.field = e.kind === 'input' ? name : undefined;
        throw e;
      }
    });
    if (!worked) return;
    await mayName;
    if (inline) {
      await load();
      show(0);
      search.value = '';
      draw();
      return void (await pick(made.fullName));
    }
    void load();
    await choose(create, () => made.fullName);
  };
  name.oninput = () => {
    made = null;
    out.textContent = '';
  };

  // --- The two together ---
  const title = inline ? [] : [el('h1', { textContent: t.title }), el('p', { className: 'lead', textContent: t.text })];
  const panes = [existing, form];
  const tabs = [t.existing, t.create].map((label, i) =>
    el('button', {
      type: 'button',
      role: 'tab',
      textContent: label,
      'aria-selected': String(i === 0),
      'aria-controls': panes[i].id,
      onclick: () => show(i),
    }),
  );
  function show(i) {
    tabs.forEach((b, n) => b.setAttribute('aria-selected', String(n === i)));
    panes.forEach((p, n) => (p.hidden = n !== i));
    out.textContent = '';
  }
  panes.forEach((p) => p.setAttribute('role', 'tabpanel'));
  void load();
  // Back from giving access, or from making a repo, on GitHub.
  const onReturn = () => document.visibilityState === 'visible' && void load();
  document.addEventListener('visibilitychange', onReturn);

  return {
    node: el(
      'div',
      { className: 'narrow' },
      ...title,
      el('div', { className: 'tabs', role: 'tablist' }, tabs),
      existing,
      form,
      out,
      cancel ? el('button', { type: 'button', className: 'link', textContent: strings.page.cancel, onclick: cancel }) : null,
    ),
    picked: () => picked,
    leave: () => {
      left = true;
      document.removeEventListener('visibilitychange', onReturn);
    },
  };
}

/** Wider access, for people who signed in with the device flow and want a private repo. */
export function morePrivate(then) {
  const { button, box, out } = signInParts({ label: t.privateAllow, scope: PRIVATE_SCOPES, then });
  button.className = '';
  button.id = 'allow-private';
  return el(
    'div',
    { className: 'aside' },
    el('p', {}, t.privateOff, ' ', el('span', { className: 'hint', textContent: t.privateWarn })),
    button,
    box,
    out,
  );
}
