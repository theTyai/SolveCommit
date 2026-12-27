import { browser } from 'wxt/browser';
import { $, clock, el, meter, now, outside, send } from '../../lib/dom';
import { isReady, loadConfig, loadNews, loadPlatforms, saveNews } from '../../lib/store';
import { fillText, strings } from '../../lib/strings';
import { latestPushes, overall, platformView } from '../../lib/views';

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

/** One platform: name, counts, meter, what is going on, and the button that helps. */
function platformRow(v) {
  const { github, leetcode, older } = v.counts;
  const count = el('span', { className: 'count', textContent: v.known ? t.onGitHub(github, leetcode) : t.unknownCount });
  if (v.known) count.setAttribute('aria-label', t.onGitHubLabel(v.name, github, leetcode));
  const row = el(
    'li',
    { className: 'platform' },
    el('div', { className: 'line' }, el('h2', {}, v.name), count),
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
  const rows = [...$('platforms').children];
  const at = rows.findIndex((r) => r.contains(document.activeElement));
  $('platforms').replaceChildren(...views.map(platformRow));
  if (at >= 0) $('platforms').children[at]?.querySelector('button, a')?.focus();

  const busy = views.some((v) => v.running);
  $('sync').textContent = busy ? t.syncing : t.syncNow;
  $('sync').disabled = busy;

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
