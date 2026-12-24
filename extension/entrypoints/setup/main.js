import { browser } from 'wxt/browser';
import { changelog } from '../../lib/changelog';
import { CodeChef } from '../../lib/codechef';
import { Codeforces } from '../../lib/codeforces';
import { canSignIn, GITHUB_CLIENT_ID, WEBSITE } from '../../lib/config';
import { requestCode, waitForToken } from '../../lib/device';
import { $, clock, el, meter, now, send } from '../../lib/dom';
import { GitHub } from '../../lib/github';
import { cleanProfile, loadProfile, PROFILE_FIELDS, saveProfile } from '../../lib/profile';
import { listRepos, openRepo, parseRepo, parseSiteUrl } from '../../lib/repos';
import { addSite } from '../../lib/site';
import { SyncError } from '../../lib/state';
import * as store from '../../lib/store';
import { fillText, strings } from '../../lib/strings';
import { platformView } from '../../lib/views';

const t = strings.setup;
const STEPS = ['connect', 'repo', 'platforms', 'history'];
/** The optional parts sit below the steps and don't count as steps. */
const PARTS = [...STEPS, 'profile', 'site'];
const API = 'https://api.github.com/*';
const ORIGINS = { leetcode: 'https://leetcode.com/*', codeforces: 'https://codeforces.com/*', codechef: 'https://www.codechef.com/*' };
const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
const web = (...args) => fetch(...args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let config = await store.loadConfig();
let platforms = [];
/** The step that is unfolded. */
let open = null;

const hubFor = (c, repo = c.repo ?? '') => new GitHub(web, now, repo, c.token, c.auth?.kind);
const part = (step, selector) => $(step).querySelector(selector);

function say(step, message = '') {
  part(step, '.problem').textContent = message;
}

/** Runs a step's work with its button off, and shows what went wrong in that step. Returns whether it worked. */
async function attempt(step, button, label, work) {
  say(step);
  const before = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try {
    await work((text) => (button.textContent = text));
    return true;
  } catch (e) {
    if (e.kind !== 'cancelled') say(step, e.message || strings.errors.unknown);
    e.field?.focus();
    return false;
  } finally {
    button.disabled = false;
    if (button.textContent !== before) button.textContent = before;
    render();
  }
}

/** A mistake in one field: explained in the step, with the cursor in the field. */
const mistake = (message, field) => Object.assign(new SyncError('input', message), { field });

async function save(change) {
  config = await store.updateConfig(change);
}

// --- Where things stand ---

/** { status: 'done' | 'todo' | 'bad' | 'locked', note } for every step. */
function standing() {
  const token = Boolean(config?.token);
  const ended = token && platforms.some((p) => p.state.error?.kind === 'github-auth' && !p.state.running);
  const noRepo = token && platforms.some((p) => ['repo', 'empty'].includes(p.state.error?.kind) && !p.state.running);
  const login = config?.auth?.login;
  const views = platforms.map((p) => platformView(p.site, p.state, { ...p, now: now(), clock }));
  const older = views.reduce((n, v) => n + v.counts.older, 0);
  const left = views.reduce((n, v) => n + v.counts.waiting + v.counts.failed, 0);
  const read = views.length > 0 && platforms.every((p) => p.state.fullScanDone);
  const locked = { status: 'locked', note: t.locked };
  return {
    connect: ended
      ? { status: 'bad', note: t.connect.ended }
      : token
        ? { status: 'done', note: config.auth?.kind === 'oauth' ? t.connect.done(login) : t.connect.doneToken(login) }
        : { status: 'todo', note: '' },
    repo: !token
      ? locked
      : !config.repo
        ? { status: 'todo', note: '' }
        : noRepo
          ? { status: 'bad', note: t.repo.trouble(config.repo) }
          : { status: 'done', note: t.repo.done(config.repo) },
    platforms:
      !token || !config.repo
        ? locked
        : config.setupDone
          ? { status: 'done', note: views.map((v) => v.name).join(', ') }
          : { status: 'todo', note: '' },
    history: !store.isReady(config)
      ? locked
      : !read || left || views.some((v) => v.running)
        ? { status: 'todo', note: t.history.running }
        : older
          ? { status: 'todo', note: t.history.waiting(older) }
          : { status: 'done', note: t.history.done },
    profile:
      !token || !config.repo
        ? locked
        : config.profile
          ? { status: 'done', note: t.profile.savedNote(config.profile.name) }
          : { status: 'todo', note: t.profile.optional },
    site:
      !token || !config.repo
        ? locked
        : config.siteUrl
          ? { status: 'done', note: config.siteUrl.replace(/^https:\/\/|\/$/g, '') }
          : { status: 'todo', note: config.siteAdded ? t.site.added : t.site.optional },
    views,
  };
}

function render() {
  const at = standing();
  const cells = $('cells').children;
  let done = 0;
  PARTS.forEach((step, i) => {
    const { status, note } = at[step];
    if (cells[i]) {
      cells[i].className = status;
      if (status === 'done') done++;
    }
    $(step).className = `step ${status}`;
    const head = part(step, '.head');
    head.disabled = status === 'locked';
    if (part(step, '.state').textContent !== note) part(step, '.state').textContent = note;
    const unfolded = open === step && status !== 'locked';
    head.setAttribute('aria-expanded', String(unfolded));
    $(`${step}-body`).hidden = !unfolded;
  });
  const progress = t.progress(done, STEPS.length);
  if ($('progress-text').textContent !== progress) $('progress-text').textContent = progress;
  renderConnect(at.connect.status);
  renderRepo();
  $('platforms-button').textContent ||= t.platforms.button;
  if (!$('platforms-button').disabled) $('platforms-button').textContent = config?.setupDone ? t.platforms.save : t.platforms.button;
  renderHistory(at.views);
  $('profile-public').textContent = t.profile.public(config?.repo ?? '');
  renderSite();
}

/** Unfolds a step and moves the keyboard there. */
function goTo(step, focus = true) {
  open = step;
  if (step === 'repo') void fillRepos();
  render();
  if (step === 'profile') void fillProfile();
  if (!focus) return;
  part(step, '.head').focus({ preventScroll: true });
  $(step).scrollIntoView({ block: 'start' });
}

/** On to the next step that still needs something. */
function next(after) {
  const at = standing();
  const rest = STEPS.slice(STEPS.indexOf(after) + 1);
  goTo(rest.find((s) => ['todo', 'bad'].includes(at[s].status)) ?? 'history');
}

// --- 1. Connect GitHub ---

let signIn = null;

function renderConnect(status) {
  const connected = status === 'done';
  $('connected').hidden = !connected;
  $('sign-in').hidden = connected || !canSignIn();
  $('advanced').hidden = connected;
  // Without the OAuth App the token is the only way in, so it isn't tucked away.
  if (!canSignIn()) {
    $('advanced').open = true;
    $('advanced').querySelector('summary').textContent = t.connect.tokenOnly;
  }
  $('sign-in-button').hidden = Boolean(signIn);
  $('code-box').hidden = !signIn;
  $('revoke').href =
    config?.auth?.kind === 'oauth'
      ? `https://github.com/settings/connections/applications/${GITHUB_CLIENT_ID}`
      : 'https://github.com/settings/personal-access-tokens';
}

/** Checks a new token, keeps it, and carries on where setup had got to. */
async function useToken(token, kind) {
  const hub = new GitHub(web, now, config?.repo ?? '', token, kind);
  const me = await hub.me();
  await save((old) => ({
    version: 2,
    timeZone: here,
    importSince: 0,
    leetcode: { enabled: true },
    setupDone: false,
    ...old,
    token,
    auth: { kind, login: me.login },
  }));
  if (config.repo) {
    try {
      await openRepo(hub);
    } catch (e) {
      goTo('repo');
      say('repo', e.message);
      return;
    }
    // Clears "sign-in ended" and syncs what was solved meanwhile.
    send({ type: 'configured', reset: [] });
  }
  await refresh();
  say('repo');
  next('connect');
}

$('sign-in-button').onclick = async () => {
  // Ask while the click still counts. github.com is needed for the sign-in only.
  const access = browser.permissions.request({ origins: [API, 'https://github.com/*'] }).catch(() => false);
  await attempt('connect', $('sign-in-button'), t.working, async () => {
    if (!(await access)) throw new SyncError('access', t.connect.needAccess);
    const code = await requestCode(web, now);
    signIn = new AbortController();
    const cancelled = new Promise((r) => signIn.signal.addEventListener('abort', r));
    const pause = (ms) => Promise.race([sleep(ms), cancelled]);
    $('code').textContent = code.userCode;
    $('code-state').textContent = t.connect.waiting;
    $('code-open').onclick = async () => {
      await navigator.clipboard.writeText(code.userCode).then(
        () => ($('code-state').textContent = t.connect.copied),
        () => {},
      );
      void browser.tabs.create({ url: code.url });
    };
    render();
    $('code-open').focus();
    try {
      const { token } = await waitForToken(web, now, pause, code, { signal: signIn.signal });
      await useToken(token, 'oauth');
    } finally {
      signIn = null;
      $('code').textContent = '';
    }
  });
};
$('code-cancel').onclick = () => {
  signIn?.abort();
  signIn = null;
  // The button comes back once the wait has ended.
  setTimeout(() => $('sign-in-button').focus());
};

$('token-form').onsubmit = async (event) => {
  event.preventDefault();
  const access = browser.permissions.request({ origins: [API] }).catch(() => false);
  await attempt('connect', $('token-form').querySelector('button'), t.working, async () => {
    const token = $('token').value.trim();
    if (!token) throw mistake(t.connect.tokenMissing, $('token'));
    if (!(await access)) throw new SyncError('access', t.connect.needAccess);
    signIn?.abort();
    await useToken(token, 'token');
    $('token').value = '';
  });
};

$('disconnect').onclick = async () => {
  await save({ token: '', auth: {} });
  goTo('connect');
};

// --- 2. Repo ---

let listedFor = null;

/** Suggestions for the repo field. It works without them, so a failure here stays quiet. */
async function fillRepos() {
  if (!config?.token || listedFor === config.token) return;
  listedFor = config.token;
  try {
    $('repo-list').replaceChildren(...(await listRepos(hubFor(config))).map((name) => new Option(name, name)));
  } catch {
    listedFor = null;
  }
}

function renderRepo() {
  $('repo-change').hidden = !config?.repo;
}

async function useRepo(repo) {
  // GitHub names ignore case, so "me/Repo" and "me/repo" are one repo.
  const changed = config.repo?.toLowerCase() !== repo.toLowerCase();
  if (changed) {
    // A fresh record for the new repo: solves from now on, and older ones when they are imported.
    const start = { importSince: now(), username: undefined };
    await save((old) => ({
      repo,
      siteUrl: '',
      siteAdded: false,
      profile: undefined,
      ...start,
      ...Object.fromEntries(store.OTHER_SITES.filter((s) => old[s]).map((s) => [s, { ...old[s], ...start }])),
    }));
    $('site-url').value = '';
    clearSite();
  }
  send({ type: 'configured', reset: changed ? ['leetcode', ...store.OTHER_SITES] : [] });
  $('repo-pick').value = repo;
  next('repo');
}

$('pick-form').onsubmit = async (event) => {
  event.preventDefault();
  await attempt('repo', $('pick-form').querySelector('button'), t.working, async () => {
    const repo = parseRepo($('repo-pick').value);
    if (!repo) throw mistake(strings.repo.invalid, $('repo-pick'));
    const hub = hubFor(config, repo);
    await openRepo(hub);
    await useRepo(hub.repo);
  });
};

// --- 3. Platforms ---

const fields = { leetcode: $('on-leetcode'), codeforces: $('on-codeforces'), codechef: $('on-codechef') };
const showFields = () => {
  for (const site of store.OTHER_SITES) $(`${site}-fields`).hidden = !fields[site].checked;
};
for (const site of store.OTHER_SITES) fields[site].onchange = showFields;

$('platforms-form').onsubmit = async (event) => {
  event.preventDefault();
  const on = Object.fromEntries(Object.entries(fields).map(([site, box]) => [site, box.checked]));
  const chosen = Object.keys(ORIGINS).filter((s) => on[s]);
  // Firefox lets people switch site access off, and Codeforces and CodeChef are only asked for once switched on.
  // Ask while the click still counts. It returns at once without asking when access is already there.
  const access = chosen.length ? browser.permissions.request({ origins: chosen.map((s) => ORIGINS[s]) }).catch(() => false) : true;
  await attempt('platforms', $('platforms-button'), t.working, async (label) => {
    const before = await store.loadConfig();
    const p = t.platforms;
    const cf = {
      handle: $('cf-handle').value.trim(),
      key: $('cf-key').value.trim() || before.codeforces?.key || '',
      secret: $('cf-secret').value.trim() || before.codeforces?.secret || '',
    };
    const cc = { handle: $('cc-handle').value.trim() };
    if (!chosen.length) throw mistake(p.none, fields.leetcode);
    if (on.codeforces && !/^[\w.-]+$/.test(cf.handle)) throw mistake(p.cfHandleBad, $('cf-handle'));
    if (on.codeforces && !cf.key) throw mistake(p.cfKeyMissing, $('cf-key'));
    if (on.codeforces && !cf.secret) throw mistake(p.cfSecretMissing, $('cf-secret'));
    if (on.codechef && !/^[\w.]+$/.test(cc.handle)) throw mistake(p.ccHandleBad, $('cc-handle'));
    if (!(await access))
      throw new SyncError('access', p.needAccess(chosen.map((s) => new URL(ORIGINS[s].replace('*', '')).hostname).join(', ')));

    if (on.codeforces) {
      label(p.checking('Codeforces'));
      await new Codeforces(web, now, cf, sleep).me();
    }
    let note = '';
    if (on.codechef) {
      label(p.checking('CodeChef'));
      try {
        await new CodeChef(web, now, cc, sleep).me();
      } catch (e) {
        // A missing CodeChef sign-in is fixed in another tab. Everything else stops here.
        if (e.kind !== 'signin') throw e;
        note = e.message;
      }
    }

    // A site that is new, or now under another account, starts from today. Older solves wait for Import.
    const reset = [];
    // Signed in to LeetCode with another account: pressing Save is how to switch to it.
    const switching = on.leetcode && platforms.some((x) => x.site === 'leetcode' && x.state.error?.kind === 'wrong-account');
    if (switching) reset.push('leetcode');
    await save((old) => {
      const site = (name, conf) => {
        const was = old[name];
        const kept = old.setupDone && was?.enabled && was.handle === conf.handle;
        if (on[name] && !kept) reset.push(name);
        return {
          ...conf,
          enabled: on[name],
          importSince: kept ? (was.importSince ?? 0) : now(),
          ...(kept && was.username ? { username: was.username } : {}),
        };
      };
      return {
        timeZone: $('zone').value,
        ...(old.setupDone && !switching ? {} : { importSince: now() }),
        ...(switching ? { username: undefined } : {}),
        leetcode: { enabled: on.leetcode },
        codeforces: site('codeforces', cf),
        codechef: site('codechef', cc),
        setupDone: true,
      };
    });
    $('cf-key').value = $('cf-secret').value = '';
    if (on.codeforces) $('cf-key').placeholder = $('cf-secret').placeholder = p.saved;
    send({ type: 'configured', reset });
    await refresh();
    goTo('history');
    if (note) say('platforms', note);
  });
};

// --- Your profile (optional) ---

/** The repo whose profile is in the form. Until it has been read there is no form, so saving can't wipe what is there. */
let profileFor = null;

async function fillProfile() {
  const { repo } = config ?? {};
  if (!repo || profileFor === repo) return;
  $('profile-form').hidden = true;
  $('profile-result').textContent = t.profile.reading;
  await attempt('profile', $('profile-save'), t.profile.reading, async () => {
    const hub = hubFor(config);
    const saved = await loadProfile(hub);
    const me = saved ? null : await hub.me();
    if (config.repo !== repo) return;
    const values = saved ?? {
      name: me.name,
      github: me.login,
      leetcode: store.leetcodeOn(config) ? config.username : '',
      ...Object.fromEntries(store.OTHER_SITES.filter((s) => store.siteOn(config, s)).map((s) => [s, config[s].handle])),
    };
    for (const field of PROFILE_FIELDS) $(`profile-${field}`).value = typeof values[field] === 'string' ? values[field] : '';
    profileFor = repo;
    $('profile-form').hidden = false;
  });
  $('profile-result').textContent = '';
}

$('profile-form').onsubmit = async (event) => {
  event.preventDefault();
  $('profile-result').textContent = '';
  // Firefox asks before an extension sends a name anywhere, and only while the click still counts.
  const access = import.meta.env.FIREFOX
    ? browser.permissions.request({ data_collection: ['personallyIdentifyingInfo'] }).catch(() => false)
    : true;
  await attempt('profile', $('profile-save'), t.working, async () => {
    const { repo } = config;
    let profile;
    try {
      profile = cleanProfile(Object.fromEntries(new FormData($('profile-form'))));
    } catch (e) {
      throw mistake(e.message, $(`profile-${e.name}`));
    }
    if (!(await access)) throw new SyncError('access', t.profile.needAccess);
    const changed = await saveProfile(hubFor(config), profile);
    if (config.repo !== repo) return;
    await save({ profile: { name: profile.name ?? '' } });
    for (const field of PROFILE_FIELDS) $(`profile-${field}`).value = profile[field] ?? '';
    $('profile-result').textContent = changed ? t.profile.saved : t.profile.same;
  });
};

// --- Your site (optional) ---

/** The files the person was asked about, and their versions, while the question is open. */
let asked = null;

function clearSite() {
  asked = null;
  $('site-result').textContent = '';
}

function renderSite() {
  $('site-ask').hidden = !asked;
  $('site-add').hidden = Boolean(asked);
  if (!$('site-add').disabled) $('site-add').textContent = config?.siteAdded ? t.site.again : t.site.button;
  $('site-deploy').hidden = !config?.siteAdded || Boolean(config.siteUrl);
}

async function putSite(button, agreed) {
  $('site-result').textContent = '';
  await attempt('site', button, t.site.working, async () => {
    const { repo } = config;
    const result = await addSite(hubFor(config), agreed);
    if (config.repo !== repo) return;
    if (result.state === 'ask') {
      asked = result.seen;
      $('site-ask-text').textContent = t.site.ask(result.replace.length, result.add);
      $('site-files').replaceChildren(
        ...result.replace.map((path) =>
          el(
            'li',
            {},
            el('a', { href: `https://github.com/${repo}/blob/HEAD/${path}`, textContent: path, target: '_blank', rel: 'noreferrer' }),
          ),
        ),
      );
      return;
    }
    clearSite();
    await save({ siteAdded: true });
    $('site-result').textContent = result.state === 'same' ? t.site.isSame(repo) : t.site.isAdded(repo);
  });
  render();
  if (asked) $('site-ask-title').focus();
}

$('site-add').onclick = () => putSite($('site-add'), null);
$('site-replace').onclick = () => putSite($('site-replace'), asked);
$('site-keep').onclick = () => {
  clearSite();
  render();
  $('site-add').focus();
};

$('site-form').onsubmit = async (event) => {
  event.preventDefault();
  $('site-result').textContent = '';
  await attempt('site', $('site-form').querySelector('button'), t.working, async () => {
    const typed = $('site-url').value.trim();
    const siteUrl = typed ? parseSiteUrl(typed) : '';
    if (siteUrl === null) throw mistake(strings.repo.badSite, $('site-url'));
    await save({ siteUrl });
    $('site-url').value = siteUrl;
    $('site-result').textContent = t.site.saved;
  });
  render();
};

// --- 4. History ---

function renderHistory(views) {
  // Keep the keyboard on the same button when the rows are redrawn.
  const focused = document.activeElement?.dataset?.import;
  $('history-rows').replaceChildren(
    ...views.map((v) => {
      const { github, leetcode, older } = v.counts;
      const button =
        older && !v.running && v.known
          ? el('button', { textContent: t.history.import(older), onclick: () => send({ type: 'import', site: v.site }) })
          : null;
      if (button) button.dataset.import = v.site;
      return el(
        'li',
        {},
        el(
          'div',
          { className: 'line' },
          el('span', { textContent: v.known ? t.history.row(v.name, github, leetcode) : t.history.reading(v.name) }),
          button,
        ),
        meter(github, leetcode),
        el('p', { className: v.tone === 'bad' ? 'bad' : '', textContent: v.text }),
        v.fix ? el('a', { href: v.fix.href, textContent: v.fix.label, target: '_blank', rel: 'noreferrer' }) : null,
      );
    }),
  );
  if (focused) $('history-rows').querySelector(`[data-import="${focused}"]`)?.focus();
  const importable = views.filter((v) => v.counts.older && !v.running);
  $('import-all').hidden = importable.length < 2;
  $('import-all').textContent = t.history.importAll(importable.reduce((n, v) => n + v.counts.older, 0));
}
$('import-all').onclick = () => send({ type: 'import', site: 'all' });

// --- Start ---

async function refresh() {
  config = await store.loadConfig();
  platforms = store.isReady(config) ? await store.loadPlatforms(config) : [];
}

function fillForms() {
  const token = new URL('https://github.com/settings/personal-access-tokens/new');
  token.search = new URLSearchParams({
    name: 'SolveCommit',
    description: 'Saves my accepted solutions',
    contents: 'write',
    expires_in: '365',
  }).toString();
  $('make-token').href = token.href;
  for (const a of document.querySelectorAll('.new-repo'))
    a.href = `https://github.com/new?${new URLSearchParams({ name: 'solutions', description: strings.repo.description })}`;

  const zone = config?.timeZone ?? here;
  const zones = [...new Set([zone, here, ...Intl.supportedValuesOf('timeZone')])].sort();
  $('zone').append(...zones.map((z) => new Option(z.replaceAll('_', ' '), z, z === zone, z === zone)));

  $('repo-pick').value = config?.repo ?? '';
  $('site-url').value = config?.siteUrl ?? '';

  fields.leetcode.checked = store.leetcodeOn(config);
  for (const site of store.OTHER_SITES) fields[site].checked = store.siteOn(config, site);
  $('cf-handle').value = config?.codeforces?.handle ?? '';
  if (config?.codeforces?.key) $('cf-key').placeholder = $('cf-secret').placeholder = t.platforms.saved;
  $('cc-handle').value = config?.codechef?.handle ?? '';
  showFields();

  for (const a of document.querySelectorAll('.website')) a.href = `${WEBSITE}/${a.dataset.page}`;
  $('version').textContent = t.about.version(browser.runtime.getManifest().version);
  $('changelog').append(
    ...changelog.map(({ version, date, changes }) =>
      el('div', {}, el('h3', { textContent: `${version}, ${date}` }), el('ul', {}, ...changes.map((c) => el('li', { textContent: c })))),
    ),
  );
}

for (const step of PARTS) {
  part(step, '.head').onclick = () => {
    if (open === step) {
      open = null;
      render();
    } else goTo(step, false);
  };
}

/** Links from the popup land on the step, or the section, they are about. */
function followHash() {
  const target = location.hash.slice(1);
  if (target === 'about') {
    void store.saveNews(null);
    $('changes').open = true;
    $('about').scrollIntoView();
  } else if (PARTS.includes(target)) goTo(target);
}

fillText();
fillForms();
await refresh();
const start = standing();
goTo(STEPS.find((s) => ['todo', 'bad'].includes(start[s].status)) ?? 'history', false);
followHash();
addEventListener('hashchange', followHash);
browser.storage.onChanged.addListener(async () => {
  await refresh();
  render();
});
