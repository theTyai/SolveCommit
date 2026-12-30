/** The dashboard: what is saved, what is going on, and the portfolio website. */
import { el, meter, now, outside, send } from '../../lib/dom';
import { mark } from '../../lib/marks';
import { lastDeployment } from '../../lib/portfolio';
import * as store from '../../lib/store';
import { strings } from '../../lib/strings';
import { solvedAt } from '../../lib/sync';
import { activityText, ago, calendar, latestPushes, overall } from '../../lib/views';
import { app, avatar, hostOf, hub, save } from './app';

const t = strings.page.dashboard;
const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const heat = (n) => (n === 0 ? 0 : n === 1 ? 1 : n < 4 ? 2 : n < 6 ? 3 : 4);
const link = (href) => (href.startsWith('https') ? outside : {});

/** Puts a new list in place only when it says something else, so that keyboard focus and selections survive. */
function keep(node, key, make) {
  const text = JSON.stringify(key);
  if (node.dataset.key === text) return;
  node.dataset.key = text;
  node.replaceChildren(...[make()].flat().filter(Boolean));
}

function platformRow(v) {
  const { github, leetcode, older } = v.counts;
  return el(
    'li',
    {},
    el(
      'div',
      { className: 'line' },
      el(
        'span',
        { className: 'named' },
        mark(v.site),
        el('b', { textContent: v.name }),
        el('span', { className: 'hint', textContent: v.handle }),
      ),
      el('span', { textContent: v.known ? strings.popup.onGitHub(github, leetcode) : '–' }),
    ),
    github < leetcode ? meter(github, leetcode) : null,
    el('p', { className: v.tone === 'bad' ? 'bad' : 'hint', textContent: v.text }),
    ...v.notes.map((n) => el('p', { className: 'hint', textContent: n })),
    v.fix ? el('a', { className: 'button small', href: v.fix.href, textContent: v.fix.label, ...link(v.fix.href) }) : null,
    v.course.length
      ? el(
          'details',
          { className: 'course' },
          el('summary', { textContent: t.course(v.course.length) }),
          el('p', { className: 'hint', textContent: t.courseHint }),
          el(
            'ul',
            {},
            ...v.course.map((c) =>
              el(
                'li',
                {},
                el('a', { href: c.url, textContent: c.title, ...outside }),
                el('span', { className: 'hint', textContent: c.why }),
              ),
            ),
          ),
          el('button', {
            type: 'button',
            className: 'small',
            textContent: t.tryAgain,
            disabled: v.running,
            onclick: () => send({ type: 'courses', site: v.site }),
          }),
        )
      : null,
    older && !v.running
      ? el('button', {
          type: 'button',
          className: 'small',
          textContent: t.import(older),
          onclick: () => send({ type: 'import', site: v.site }),
        })
      : null,
  );
}

function solutionRow(r, repo) {
  const level = ['Easy', 'Medium', 'Hard'].includes(r.difficulty) ? r.difficulty : '';
  return el(
    'li',
    {},
    el(
      'a',
      { href: `https://github.com/${repo}/tree/HEAD/${r.folder}`, ...outside },
      el('i', { className: level, title: r.difficulty ?? '' }),
      el('span', { className: 'number', textContent: String(r.number) }),
      el('span', { className: 'title', textContent: r.title }),
    ),
    solvedAt(r) ? el('time', { textContent: ago(now() - solvedAt(r)) }) : null,
  );
}

/** What is said about the website, and the buttons that go with it. */
function portfolioParts(config, deployment) {
  const site = config.site ?? {};
  const x = t.site;
  const parts = [];
  if (config.siteUrl) {
    parts.push(el('p', { textContent: x.live(hostOf(config.siteUrl)) }));
    if (deployment?.state === 'failed') parts.push(el('p', { className: 'bad', textContent: x.failed }));
    if (deployment?.state === 'building') parts.push(el('p', { className: 'hint', textContent: x.building }));
    if (deployment?.state === 'live') parts.push(el('p', { className: 'hint', textContent: x.built(ago(now() - deployment.at)) }));
  } else if (['pending', 'check', 'off', 'custom'].includes(site.state)) parts.push(el('p', { textContent: x[site.state] }));
  else parts.push(el('p', { textContent: x.ready }));
  if (site.error) parts.push(el('p', { className: 'bad', textContent: site.error }));
  if (site.state === 'outdated') parts.push(el('p', { className: 'hint', textContent: x.outdated }));

  const buttons = [];
  if (config.siteUrl) buttons.push(el('a', { className: 'button', href: config.siteUrl, textContent: t.openSite, ...outside }));
  if (site.state === 'off')
    buttons.push(
      el('button', {
        id: 'add-site',
        type: 'button',
        className: 'main',
        textContent: t.add,
        onclick: async () => {
          await save({ site: { state: 'pending' } });
          send({ type: 'sync' });
        },
      }),
    );
  else if (!config.siteUrl && site.state !== 'pending')
    buttons.push(el('a', { className: 'button main', href: '#deploy', textContent: t.deploy }));
  if (site.state === 'outdated') buttons.push(el('a', { className: 'button', href: '#settings/site', textContent: t.update }));
  parts.push(el('div', { className: 'row' }, buttons));
  return parts;
}

export function dashboard() {
  const status = el('p', { className: 'status' });
  const text = el('p', { className: 'lead', role: 'status' });
  const last = el('p', { className: 'hint' });
  const sync = el('button', { id: 'sync', type: 'button', className: 'main', onclick: () => send({ type: 'sync' }) });
  const person = el('div', { className: 'person' });
  const days = el('div', { className: 'calendar' });
  const daysText = el('p', { className: 'hint' });
  const total = el('span', { className: 'hint' });
  const platforms = el('ul', { id: 'platforms', className: 'platforms' });
  const latest = el('ol', { id: 'latest', className: 'latest' });
  const activity = el('ul', { id: 'activity', className: 'activity' });
  const portfolio = el('div', { id: 'portfolio' });
  let deployment = null;

  function update() {
    const { config, views } = app;
    const all = overall(views);
    status.className = `status ${all.tone}`;
    status.dataset.tone = all.tone;
    status.textContent = all.status;
    if (text.textContent !== all.text) text.textContent = all.text;
    const lastOk = Math.max(0, ...views.map((v) => v.lastOk));
    last.textContent = `${lastOk ? t.last(ago(now() - lastOk)) : t.never}${store.autoSync(config) ? '' : ` ${t.paused}`}`;
    const busy = views.some((v) => v.running);
    sync.disabled = busy;
    sync.textContent = busy ? t.syncing : t.sync;

    keep(person, [config.auth, config.repo], () => [
      avatar(config.auth, 48),
      el(
        'div',
        {},
        el('b', { textContent: config.auth?.name || config.auth?.login || 'GitHub' }),
        el('a', { id: 'open-repo', href: `https://github.com/${config.repo}`, title: t.openRepo, textContent: config.repo, ...outside }),
      ),
    ]);

    const weeks = calendar(app.platforms, now());
    const flat = weeks.flat();
    daysText.textContent = t.calendarSum(
      flat.reduce((n, d) => n + d.n, 0),
      flat.filter((d) => d.n).length,
    );
    keep(days, flat, () =>
      weeks.map((w) =>
        el(
          'div',
          {},
          w.map((d) => el('i', { className: `h${heat(d.n)}`, title: t.day(d.n, DAY.format(new Date(d.day))) })),
        ),
      ),
    );

    total.textContent = t.total(views.reduce((n, v) => n + v.counts.github, 0));
    keep(platforms, views, () => views.map(platformRow));
    const solved = latestPushes(app.platforms, 8);
    keep(latest, [solved, Math.floor(now() / 60)], () =>
      solved.length ? solved.map((r) => solutionRow(r, config.repo)) : el('li', { className: 'hint', textContent: t.latestEmpty }),
    );
    const lines = app.activity.slice(0, 8);
    keep(activity, [lines, Math.floor(now() / 60)], () =>
      lines.length
        ? lines.map((a) =>
            el(
              'li',
              { className: a.kind === 'failed' ? 'bad' : '' },
              el('span', { textContent: activityText(a) }),
              el('time', { textContent: ago(now() - a.at) }),
            ),
          )
        : el('li', { className: 'hint', textContent: t.activityEmpty }),
    );
    keep(portfolio, [config.site, config.siteUrl, deployment], () => portfolioParts(config, deployment));
  }
  update();
  if (app.config.siteUrl)
    void (async () => {
      deployment = await lastDeployment(await hub()).catch(() => null);
      update();
    })().catch(() => {});

  const part = (id, title, ...inside) => {
    const h = el('h2', { id: `${id}-title` }, title);
    return el(
      'section',
      { className: 'card', 'aria-labelledby': `${id}-title` },
      el('header', {}, h, id === 'platforms' ? total : null),
      ...inside,
    );
  };
  return {
    node: el(
      'div',
      { className: 'dashboard' },
      el(
        'div',
        { className: 'now card' },
        el('div', {}, el('h1', { className: 'sr', textContent: strings.page.nav.dashboard }), status, text, last),
        el('div', { className: 'now-side' }, person, sync),
      ),
      el('section', { className: 'days card', 'aria-label': t.calendar }, el('div', { 'aria-hidden': 'true' }, days), daysText),
      el(
        'div',
        { className: 'columns' },
        el('div', {}, part('platforms', t.platforms, platforms), part('portfolio', t.portfolio, portfolio)),
        el('div', {}, part('latest', t.latest, latest), part('activity', t.activity, activity)),
      ),
    ),
    update,
  };
}
