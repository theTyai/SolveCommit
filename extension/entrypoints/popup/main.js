import { browser } from 'wxt/browser';
import { $, clock, el, meter, now, outside, send } from '../../lib/dom';
import { mark } from '../../lib/marks';
import { ORIGINS, SITE_NAMES } from '../../lib/platforms';
import { isReady, leetcodeOn, loadConfig, loadNews, loadPlatforms, saveNews, siteOn, updateConfig } from '../../lib/store';
import { fillText, strings } from '../../lib/strings';
import { ago, latestPushes, overall, platformView } from '../../lib/views';

const t = strings.popup;

function drawWelcome(config) {
  const [title, body, button] = !config
    ? [t.welcomeTitle, t.welcome, t.setUp]
    : !config.token && config.repo
      ? [t.disconnectedTitle, t.disconnected, strings.status.reconnect]
      : [t.finishTitle, t.finish, t.finishButton];
  $('welcome-title').textContent = title;
  $('welcome-text').textContent = body;
  $('welcome-button').textContent = button;
}

const isOn = (config, site) => (site === 'leetcode' ? leetcodeOn(config) : siteOn(config, site));

/** Switches a platform on or off. One that was never set up, or has no access, is set up on the SolveCommit page. */
async function switchPlatform(site, on) {
  const config = await loadConfig();
  const known = site === 'leetcode' || site === 'cses' || config[site]?.handle;
  if (on && !(known && (await browser.permissions.contains({ origins: [ORIGINS[site]] })))) {
    await browser.tabs.create({ url: browser.runtime.getURL('/options.html#settings/platforms') });
    return window.close();
  }
  await updateConfig((c) => ({ [site]: { importSince: 0, ...c[site], enabled: on } }));
  // Its record stays, so what was solved meanwhile is all there is to read.
  if (on) send({ type: 'configured', reset: [] });
}

/** The name of a platform and its switch. The last one that is on can't be switched off. */
function head(site, on, last, ...between) {
  const toggle = el('input', { type: 'checkbox', className: 'toggle', id: `switch-${site}`, checked: on, disabled: on && last });
  toggle.setAttribute('aria-label', t.on(SITE_NAMES[site]));
  if (on && last) toggle.title = t.lastOne;
  toggle.onchange = () => void switchPlatform(site, toggle.checked);
  return el('div', { className: 'line' }, mark(site), el('h2', { textContent: SITE_NAMES[site] }), ...between, toggle);
}

const offRow = (site) => el('li', { className: 'platform off' }, head(site, false, false));

/** One platform: name, counts, meter, what is going on, and the button that helps. */
function platformRow(v, last) {
  const { github, leetcode, older } = v.counts;
  const count = el('span', { className: 'count', textContent: v.known ? t.onGitHub(github, leetcode) : t.unknownCount });
  if (v.known) count.setAttribute('aria-label', t.onGitHubLabel(v.name, github, leetcode));
  const row = el(
    'li',
    { className: 'platform' },
    head(v.site, true, last, count),
    meter(github, leetcode),
    el('p', { className: v.tone === 'bad' ? 'say bad' : 'say', textContent: v.text }),
    v.detail ? el('p', { className: 'detail', textContent: v.detail }) : null,
    v.notes.length ? el('ul', { className: 'notes' }, ...v.notes.map((n) => el('li', { textContent: n }))) : null,
  );
  if (v.fix) row.append(el('a', { className: 'button', href: v.fix.href, textContent: v.fix.label, ...outside }));
  if (older && !v.running) {
    row.append(el('button', { className: 'import', textContent: t.import(older), onclick: () => send({ type: 'import', site: v.site }) }));
  }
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
  $('site').hidden = !config?.siteUrl;
  if (config?.siteUrl) $('site').href = config.siteUrl;
  $('repo').hidden = !config?.repo;
  if (config?.repo) {
    $('repo').href = `https://github.com/${config.repo}`;
  }
  if (!ready) return drawWelcome(config);

  const platforms = await loadPlatforms(config);
  const views = platforms.map((p) => platformView(p.site, p.state, { ...p, now: now(), clock }));
  const all = overall(views);
  if ($('overall').textContent !== all.text) $('overall').textContent = all.text;
  $('status').textContent = all.status;
  $('status').className = all.tone;
  $('deploy').hidden = Boolean(config.siteUrl) || !['current', 'outdated', 'custom'].includes(config.site?.state);

  // Redrawing replaces the rows, so keep the keyboard where it was.
  const active = $('platforms').contains(document.activeElement) ? document.activeElement : null;
  const at = active ? [...$('platforms').children].findIndex((r) => r.contains(active)) : -1;
  const off = Object.keys(ORIGINS).filter((site) => !isOn(config, site));
  $('platforms').replaceChildren(...views.map((v) => platformRow(v, views.length === 1)), ...off.map(offRow));
  if (active?.id) $(active.id)?.focus();
  else if (at >= 0) $('platforms').children[at]?.querySelector('button, a')?.focus();

  const busy = views.some((v) => v.running);
  $('sync').textContent = busy ? t.syncing : t.syncNow;
  $('sync').disabled = busy;
  const checked = Math.max(0, ...views.map((v) => v.lastOk));
  $('checked').textContent = checked && !busy ? t.ago(ago(now() - checked)) : '';

  const recent = latestPushes(platforms, $('deploy').hidden ? 5 : 3);
  $('recent-empty').hidden = recent.length > 0;
  $('recent').hidden = !recent.length;
  $('recent').replaceChildren(...recent.map((r) => recentRow(r, `https://github.com/${config.repo}`)));
}

fillText();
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
