/** Settings: one section per subject. Each has its own address, such as #settings/repo. */
import { accessPage, installPage, revoke } from '../../lib/auth';
import { PRIVATE_SCOPES } from '../../lib/config';
import { el, now, outside, send } from '../../lib/dom';
import { updatePortfolio } from '../../lib/portfolio';
import { cleanProfile, loadProfile, PROFILE_FIELDS, saveProfile } from '../../lib/profile';
import { SyncError } from '../../lib/state';
import * as store from '../../lib/store';
import { strings } from '../../lib/strings';
import { themePicker } from '../../lib/theme';
import { app, askForName, attempt, avatar, confirm, field, go, here, hub, mistake, plainInput, problem, refresh, save, web } from './app';
import { addressForm } from './deploy';
import { platformForm } from './platforms';
import { repoPicker } from './repo';
import { signInParts } from './signin';

const t = strings.page.settings;
const said = () => el('p', { className: 'said', role: 'status' });

function account(redraw) {
  const { auth } = app.config;
  const token = auth?.kind === 'token';
  const again = token ? signInParts({ label: t.signInInstead, then: redraw }) : null;
  if (again) again.button.className = '';
  const disconnect = el('button', { id: 'disconnect', type: 'button', textContent: t.disconnect });
  disconnect.onclick = async () => {
    if (!(await confirm({ title: t.disconnectAsk, text: [t.disconnectText, t.revokeNote], button: t.disconnect }))) return;
    const { config } = app;
    // Saved first, so that a running sync stops at once.
    await save((c) => ({ token: '', auth: { kind: c.auth?.kind, login: c.auth?.login } }));
    void revoke(web, config);
    await redraw();
  };
  const logout = el('button', { id: 'logout', type: 'button', className: 'danger', textContent: t.logout });
  logout.onclick = async () => {
    if (!(await confirm({ title: t.logoutAsk, text: [t.logoutText, t.revokeNote], button: t.logout }))) return;
    const { config } = app;
    // The token goes first and everything else after it: a sync that is just stopping may still write its record.
    await save({ token: '' });
    void revoke(web, config);
    await new Promise((r) => setTimeout(r, 300));
    await store.clearAll();
    await refresh();
    go('welcome');
  };
  return [
    el(
      'div',
      { className: 'person' },
      avatar(auth, 48),
      el(
        'div',
        {},
        el('b', { textContent: auth?.name || auth?.login || '' }),
        el('span', { textContent: `${auth?.login ?? ''}. ${t.signedIn[auth?.kind] ?? ''}` }),
      ),
    ),
    token ? el('p', { className: 'hint', textContent: t.tokenNote }) : null,
    again ? el('div', {}, again.button, again.box, again.out) : null,
    el(
      'p',
      { className: 'row' },
      auth?.login ? el('a', { href: `https://github.com/${auth.login}`, textContent: t.profileLink, ...outside }) : null,
      el('a', { href: accessPage(auth), textContent: t.access, ...outside }),
    ),
    el(
      'div',
      { className: 'choices' },
      el('div', {}, el('p', { textContent: t.disconnectText }), disconnect),
      el('div', {}, el('p', { textContent: t.logoutText }), logout),
    ),
  ];
}

function repository(redraw, ctx) {
  const { repo, auth } = app.config;
  const box = el('div', {});
  const change = el('button', { id: 'change-repo', type: 'button', textContent: t.change });
  const summary = el(
    'div',
    {},
    el('p', {}, el('a', { href: `https://github.com/${repo}`, textContent: repo, ...outside })),
    el('p', { className: 'hint', textContent: t.repoText }),
    el(
      'div',
      { className: 'row' },
      change,
      auth?.kind === 'app' ? el('a', { href: installPage(), textContent: t.moreAccess, ...outside }) : null,
    ),
  );
  change.onclick = () => {
    const picker = repoPicker({
      then: async () => {
        await redraw();
        if (!app.config.onboarded) go('import');
      },
      cancel: () => {
        picker.leave();
        box.replaceChildren(summary);
        change.focus();
      },
    });
    ctx.leave.push(picker.leave);
    picker.node.querySelector('h1').replaceWith(el('h3', { textContent: strings.page.repo.title }));
    box.replaceChildren(picker.node);
  };
  box.append(summary);
  if (auth?.kind === 'oauth' && !auth.scopes?.includes('repo')) {
    const wider = signInParts({ label: t.allowPrivate, scope: PRIVATE_SCOPES, then: redraw });
    wider.button.className = '';
    wider.button.id = 'allow-private';
    box.append(
      el(
        'div',
        { className: 'aside' },
        el('p', { className: 'hint', textContent: strings.page.repo.privateWarn }),
        wider.button,
        wider.box,
        wider.out,
      ),
    );
  }
  return [box];
}

function syncing(ctx) {
  const auto = el('input', { type: 'checkbox', id: 'auto', checked: store.autoSync(app.config) });
  auto.onchange = () => void save((c) => ({ prefs: { ...c.prefs, auto: auto.checked } }));
  const zone = app.config.timeZone ?? here;
  const zones = [...new Set([zone, here, ...Intl.supportedValuesOf('timeZone')])].sort();
  const select = el(
    'select',
    { id: 'zone' },
    zones.map((z) => new Option(z.replaceAll('_', ' '), z, z === zone, z === zone)),
  );
  select.onchange = () => void save({ timeZone: select.value });
  const buttons = el('div', { className: 'row' });
  const note = el('p', { className: 'hint' });
  let drawn = '';
  const update = () => {
    const failed = app.views.reduce((n, v) => n + v.counts.failed, 0);
    const older = app.views.reduce((n, v) => n + v.counts.older, 0);
    const busy = app.views.some((v) => v.running);
    note.textContent = older ? t.importHint : !failed && app.views.every((v) => v.tone === 'ok') ? t.nothingFailed : '';
    const key = `${failed} ${older} ${busy}`;
    if (key === drawn) return;
    drawn = key;
    buttons.replaceChildren(
      el('button', {
        type: 'button',
        id: 'sync-now',
        disabled: busy,
        textContent: busy ? strings.page.dashboard.syncing : t.manual,
        onclick: () => send({ type: 'sync' }),
      }),
      ...(failed
        ? [
            el('button', {
              type: 'button',
              id: 'retry',
              disabled: busy,
              textContent: t.retry(failed),
              onclick: () => send({ type: 'sync' }),
            }),
          ]
        : []),
      ...(older
        ? [
            el('button', {
              type: 'button',
              id: 'import-older',
              disabled: busy,
              textContent: t.importOlder(older),
              onclick: () => send({ type: 'import', site: 'all' }),
            }),
          ]
        : []),
    );
  };
  update();
  ctx.update.push(update);
  const readme = el('input', { type: 'checkbox', id: 'readme', checked: Boolean(app.config.prefs?.readme) });
  const result = said();
  const out = problem();
  readme.onchange = async () => {
    const on = readme.checked;
    result.textContent = '';
    readme.disabled = true;
    const ok = await attempt(el('button'), out, '', async () => (await hub()).setSummary(on, app.config.siteUrl));
    readme.disabled = false;
    if (!ok) return void (readme.checked = !on);
    await save((c) => ({ prefs: { ...c.prefs, readme: on } }));
    result.textContent = on ? t.readmeAdded : t.readmeGone;
  };
  return [
    el(
      'label',
      { className: 'switch', htmlFor: 'auto' },
      auto,
      el('span', {}, el('b', { textContent: t.auto }), el('span', { textContent: t.autoHint })),
    ),
    el(
      'label',
      { className: 'switch', htmlFor: 'readme' },
      readme,
      el('span', {}, el('b', { textContent: t.readme }), el('span', { textContent: t.readmeHint })),
    ),
    result,
    out,
    field(t.zone, select, t.zoneHint),
    buttons,
    note,
  ];
}

function profile() {
  const { repo } = app.config;
  const box = el('div', {});
  const out = problem();
  const result = said();
  const edit = el('button', { id: 'edit-profile', type: 'button', textContent: t.edit });
  edit.onclick = () =>
    attempt(edit, out, t.reading, async () => {
      const gh = await hub();
      // The form is only shown once the file has been read, so saving can't wipe what is there.
      const saved = await loadProfile(gh);
      const values = saved ?? {
        name: app.config.auth?.name,
        github: app.config.auth?.login,
        leetcode: store.leetcodeOn(app.config) ? app.config.username : '',
        ...Object.fromEntries(store.OTHER_SITES.filter((x) => store.siteOn(app.config, x)).map((x) => [x, app.config[x].handle ?? ''])),
      };
      const input = (name, props) =>
        plainInput(`profile-${name}`, { name, value: ['string', 'number'].includes(typeof values[name]) ? values[name] : '', ...props });
      const button = el('button', { id: 'profile-save', className: 'main', textContent: t.saveProfile });
      const form = el(
        'form',
        { noValidate: true },
        field(t.name, input('name', { maxLength: 60 })),
        field(t.bio, input('bio', { maxLength: 160 })),
        field(t.avatar, input('avatar', { type: 'url' }), t.avatarHint),
        field(t.goal, input('goal', { inputMode: 'numeric', maxLength: 3 }), t.goalHint),
        el('h3', { textContent: t.links }),
        el('p', { className: 'hint', textContent: t.linksHint }),
        el(
          'div',
          { className: 'pair' },
          Object.entries(t.fields).map(([name, label]) => field(label, input(name))),
        ),
        button,
      );
      form.onsubmit = async (event) => {
        event.preventDefault();
        result.textContent = '';
        // Firefox asks before an extension sends a name anywhere, and only while the click still counts.
        const access = askForName();
        await attempt(button, out, strings.page.working, async () => {
          let clean;
          try {
            clean = cleanProfile(Object.fromEntries(new FormData(form)));
          } catch (e) {
            throw mistake(e.message, form.elements[e.name]);
          }
          if (!(await access)) throw new SyncError('access', t.nameAccess);
          const changed = await saveProfile(await hub(repo), clean);
          await save({ profile: { name: clean.name ?? '' } });
          for (const name of PROFILE_FIELDS) form.elements[name].value = clean[name] ?? '';
          result.textContent = changed ? t.profileSaved : t.profileSame;
        });
      };
      box.replaceChildren(form);
      form.elements.name.focus();
    });
  box.append(edit);
  return [el('p', { textContent: t.profileText }), el('p', { className: 'hint', textContent: t.public(repo) }), box, result, out];
}

function website() {
  const out = problem();
  const result = said();
  const ask = el('div', { className: 'aside', hidden: true });
  const state = app.config.site?.state;
  const button = el('button', {
    id: 'site-update',
    type: 'button',
    className: state === 'outdated' ? 'main' : '',
    textContent: state === 'off' ? strings.page.dashboard.add : state === 'outdated' ? strings.page.dashboard.update : t.check,
  });
  const work = (b, agreed) =>
    attempt(b, out, t.adding, async () => {
      result.textContent = '';
      const { repo } = app.config;
      const answer = await updatePortfolio(await hub(), agreed);
      if (app.config.repo !== repo) return;
      if (answer.state === 'ask') {
        const replace = el('button', {
          id: 'site-replace',
          type: 'button',
          textContent: t.replace,
          onclick: () => work(replace, answer.seen),
        });
        const title = el('h3', { textContent: t.askTitle, tabIndex: -1 });
        const list = el(
          'ul',
          { className: 'paths' },
          answer.mine.map((p) => el('li', {}, el('a', { href: `https://github.com/${repo}/blob/HEAD/${p}`, textContent: p, ...outside }))),
        );
        ask.replaceChildren(
          title,
          el('p', { textContent: t.ask(answer.mine.length) }),
          list,
          el(
            'div',
            { className: 'row' },
            replace,
            el('button', {
              id: 'site-keep',
              type: 'button',
              className: 'main',
              textContent: t.keep,
              onclick: () => ((ask.hidden = true), button.focus()),
            }),
          ),
        );
        ask.hidden = false;
        await save({ site: { state: 'custom', mine: answer.mine } });
        title.focus();
        return;
      }
      ask.hidden = true;
      await save({ site: { state: 'current' } });
      if (answer.state === 'updated') await store.addActivity({ at: now(), kind: state === 'off' ? 'site' : 'updated' });
      result.textContent = answer.state === 'updated' ? t.added(repo) : t.updated;
    });
  button.onclick = () => work(button, null);
  return [
    el('p', { textContent: t.siteText }),
    state === 'outdated' ? el('p', { className: 'hint', textContent: strings.page.dashboard.site.outdated }) : null,
    el('div', { className: 'row' }, button, el('a', { href: '#deploy', textContent: t.guide })),
    ask,
    result,
    out,
    addressForm(),
  ];
}

export function settings({ redraw }) {
  const ctx = { update: [], leave: [] };
  const parts = {
    account: [t.account, account(redraw)],
    repo: [t.repo, repository(redraw, ctx)],
    platforms: [t.platforms, [platformForm()]],
    sync: [t.sync, syncing(ctx)],
    profile: [t.profile, profile()],
    site: [t.site, website()],
    look: [t.look, [el('p', { className: 'hint', textContent: t.lookText }), themePicker()]],
  };
  return {
    node: el(
      'div',
      { className: 'settings' },
      el(
        'nav',
        { 'aria-label': t.title },
        el('h1', { textContent: t.title }),
        el(
          'ul',
          {},
          Object.entries(parts).map(([id, [title]]) => el('li', {}, el('a', { href: `#settings/${id}`, textContent: title }))),
        ),
      ),
      el(
        'div',
        {},
        Object.entries(parts).map(([id, [title, inside]]) =>
          el(
            'section',
            { id: `s-${id}`, className: 'card', 'aria-labelledby': `s-${id}-title` },
            el('h2', { id: `s-${id}-title`, textContent: title, tabIndex: -1 }),
            inside,
          ),
        ),
      ),
    ),
    update: () => ctx.update.forEach((f) => f()),
    leave: () => ctx.leave.forEach((f) => f()),
  };
}
