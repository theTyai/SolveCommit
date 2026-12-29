import { browser } from 'wxt/browser';
import { $, clock, el, meter, now, outside, send } from '../../lib/dom';
import { icon } from '../../lib/icons';
import { mark } from '../../lib/marks';
import { HANDLE, ORIGINS, SITE_NAMES, USES_HANDLE } from '../../lib/platforms';
import { isReady, loadConfig, loadNews, loadPlatforms, saveNews, updateConfig } from '../../lib/store';
import { fillText, strings } from '../../lib/strings';
import { themeButton } from '../../lib/theme';
import { ago, latestPushes, overall, platformView } from '../../lib/views';

const t = strings.popup;
/** The platform whose username is being written, or null. */
let editing = null;

function drawWelcome(config) {
  const [title, body, button] = !config
    ? [t.welcomeTitle, t.welcome, t.setUp]
    : !config.token && config.repo
      ? [t.disconnectedTitle, t.disconnected, strings.status.reconnect]
      : [t.finishTitle, t.finish, t.finishButton];
  $('welcome-title').textContent = title;
  $('welcome-text').textContent = body;
  $('welcome-button').textContent = button;
  $('picks').hidden = Boolean(config?.repo);
}

/** Which platforms someone uses, before anything is set up. Setup starts with them switched on. */
function drawPicks() {
  const chosen = new Set(JSON.parse(localStorage.getItem('platforms') ?? '["leetcode"]'));
  for (const [site, name] of Object.entries(SITE_NAMES)) {
    const input = el('input', { type: 'checkbox', id: `pick-${site}`, checked: chosen.has(site) });
    input.onchange = () => {
      chosen[input.checked ? 'add' : 'delete'](site);
      localStorage.setItem('platforms', JSON.stringify([...chosen]));
    };
    $('picks').append(el('label', { htmlFor: input.id }, input, mark(site), el('span', { textContent: t.short[site] ?? name })));
  }
}

/**
 * Switches a platform on, with `handle` where it needs one. The background does the switching: the browser may close the
 * popup to ask for access. Call it in a click.
 */
function switchOn(site, handle) {
  const wanted = updateConfig((c) => ({ [site]: { ...c[site], wanted: handle ?? true } }));
  const access = browser.permissions.request({ origins: [ORIGINS[site]] }).catch(() => false);
  editing = null;
  return Promise.all([access, wanted]).then(([yes]) => {
    if (yes) return send({ type: 'wanted' });
    return updateConfig((c) => ({ [site]: { ...c[site], wanted: undefined } }));
  });
}

function toggled(config, site, on) {
  if (!on) return void updateConfig((c) => ({ [site]: { importSince: 0, ...c[site], enabled: false } }));
  if (USES_HANDLE.includes(site) && !config[site]?.handle) {
    editing = site;
    return void draw();
  }
  void switchOn(site).then(draw);
}

/** Writing a username, right where the platform is. */
function handleForm(config, site) {
  const input = el('input', { id: `handle-${site}`, value: config[site]?.handle ?? '', autocomplete: 'off', spellcheck: false });
  const out = el('p', { className: 'bad', role: 'alert' });
  const form = el(
    'form',
    { className: 'handle-form', noValidate: true },
    el('label', { htmlFor: input.id, textContent: t.username(SITE_NAMES[site]) }),
    el('div', {}, input, el('button', { className: 'main', textContent: t.save })),
    out,
    site === 'codeforces' && !config.codeforces?.key ? el('p', { className: 'soft', textContent: t.keyHint }) : null,
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    const handle = input.value.trim();
    if (HANDLE.test(handle)) return void switchOn(site, handle).then(draw);
    out.textContent = t.badUsername(SITE_NAMES[site]);
    input.focus();
  };
  form.onkeydown = (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    editing = null;
    void draw();
  };
  return form;
}

/** One platform: its name and username, how it is going, the counts, and its switch. The last one on can't be switched off. */
function platformRow(config, site, v, last) {
  const toggle = el('input', {
    type: 'checkbox',
    className: 'toggle',
    id: `switch-${site}`,
    checked: Boolean(v),
    disabled: Boolean(v) && last,
  });
  toggle.setAttribute('aria-label', t.on(SITE_NAMES[site]));
  if (toggle.disabled) toggle.title = t.lastOne;
  toggle.onchange = () => toggled(config, site, toggle.checked);
  const handle = v && config[site]?.handle;
  const name = el(
    'h3',
    {},
    SITE_NAMES[site],
    handle
      ? el('button', {
          type: 'button',
          className: 'handle',
          textContent: handle,
          title: t.change,
          'aria-label': `${t.change}: ${handle}`,
          onclick: () => {
            editing = editing === site ? null : site;
            void draw();
          },
        })
      : null,
  );
  const more = el('div', { className: 'more' });
  const row = el('li', { className: v ? 'platform' : 'platform off', 'data-site': site });
  const say = el('p', { className: v?.tone === 'bad' ? 'say bad' : 'say', textContent: v ? v.text : t.off });
  let count = null;
  if (v) {
    const { github, leetcode, older } = v.counts;
    count = el('span', { className: 'count', textContent: v.known ? t.onGitHub(github, leetcode) : t.unknownCount });
    if (v.known) count.setAttribute('aria-label', t.onGitHubLabel(v.name, github, leetcode));
    if (v.known && github < leetcode) more.append(meter(github, leetcode));
    if (v.detail) more.append(el('p', { className: 'detail', textContent: v.detail }));
    if (v.notes.length) more.append(el('ul', { className: 'notes' }, ...v.notes.map((n) => el('li', { textContent: n }))));
    if (v.fix) more.append(el('a', { className: 'button', href: v.fix.href, textContent: v.fix.label, ...outside }));
    if (older && !v.running)
      more.append(el('button', { className: 'import', textContent: t.import(older), onclick: () => send({ type: 'import', site }) }));
  }
  if (editing === site) more.append(handleForm(config, site));
  row.append(el('div', { className: 'line' }, mark(site), el('div', { className: 'what' }, name, say), count, toggle), more);
  return row;
}

function recentRow(r, repoUrl) {
  // Codeforces and CodeChef have ratings instead of a difficulty, so their mark stays grey.
  const difficulty = ['Easy', 'Medium', 'Hard'].includes(r.difficulty) ? r.difficulty : '';
  return el(
    'li',
    {},
    el(
      'a',
      { href: `${repoUrl}/tree/HEAD/${r.folder}`, ...outside },
      el('i', { className: difficulty, title: r.difficulty ?? '' }),
      el('span', { className: 'number', textContent: String(r.number) }),
      el('span', { className: 'title', textContent: r.title }),
    ),
  );
}

async function draw() {
  const config = await loadConfig();
  const ready = isReady(config);
  $('welcome').hidden = ready;
  $('ready').hidden = !ready;
  if (!ready) return drawWelcome(config);
  $('site').hidden = !config.siteUrl;
  if (config.siteUrl) $('site').href = config.siteUrl;
  $('repo').href = `https://github.com/${config.repo}`;
  $('repo').textContent = $('repo').title = config.repo;

  const platforms = await loadPlatforms(config);
  const views = platforms.map((p) => platformView(p.site, p.state, { ...p, now: now(), clock }));
  const all = overall(views);
  if ($('overall').textContent !== all.text) $('overall').textContent = all.text;
  $('status').textContent = all.status;
  $('status').className = `pill ${all.tone}`;
  $('deploy').hidden = Boolean(config.siteUrl) || !['current', 'outdated', 'custom'].includes(config.site?.state);

  // Redrawing replaces the rows. Someone who is writing is left alone, and the keyboard stays where it was.
  const active = $('platforms').contains(document.activeElement) ? document.activeElement : null;
  if (!editing || !$(`handle-${editing}`)) {
    const at = active?.closest('li')?.dataset.site;
    const by = Object.fromEntries(views.map((v) => [v.site, v]));
    $('platforms').replaceChildren(...Object.keys(ORIGINS).map((site) => platformRow(config, site, by[site], views.length === 1)));
    if (editing) $(`handle-${editing}`).focus();
    else if (active?.id) $(active.id)?.focus();
    else if (at) $('platforms').querySelector(`[data-site="${at}"] :is(button, a, input)`)?.focus();
  }

  const busy = views.some((v) => v.running);
  $('sync').textContent = busy ? t.syncing : t.syncNow;
  $('sync').disabled = busy;
  const checked = Math.max(0, ...views.map((v) => v.lastOk));
  $('checked').textContent = checked && !busy ? t.ago(ago(now() - checked)) : '';

  const recent = latestPushes(platforms, 3);
  $('recent-empty').hidden = recent.length > 0;
  $('recent').hidden = !recent.length;
  $('recent').replaceChildren(...recent.map((r) => recentRow(r, `https://github.com/${config.repo}`)));
}

fillText();
$('repo-icon').append(icon('repo'));
$('tools').append(
  themeButton(),
  el(
    'a',
    { className: 'icon-button', href: '/options.html#settings', target: '_blank', title: t.settings, 'aria-label': t.settings },
    icon('settings'),
  ),
);
drawPicks();
$('version').textContent = `v${browser.runtime.getManifest().version}`;
$('sync').onclick = () => send({ type: 'sync' });
void loadNews().then((version) => {
  $('news').hidden = !version;
  if (version) $('news').textContent = t.updated(version);
});
$('news').onclick = () => void saveNews(null);
browser.storage.onChanged.addListener(() => void draw());
setInterval(() => void draw(), 15_000); // so a sync that went quiet shows up as stopped
void draw();
