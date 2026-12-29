/** Which platforms to save from. Used in setup and in Settings. */
import { browser } from 'wxt/browser';
import { CodeChef } from '../../lib/codechef';
import { Codeforces } from '../../lib/codeforces';
import { Cses } from '../../lib/cses';
import { el, now, outside, send } from '../../lib/dom';
import { GeeksforGeeks } from '../../lib/gfg';
import { mark } from '../../lib/marks';
import { SyncError } from '../../lib/state';
import * as store from '../../lib/store';
import { ORIGINS, SITE_NAMES } from '../../lib/platforms';
import { strings } from '../../lib/strings';
import { app, attempt, field, mistake, plainInput, problem, refresh, save, sleep, web } from './app';

const t = strings.page.platforms;
const NAME_DATA = { data_collection: ['personallyIdentifyingInfo'] };
const usesHandle = { codeforces: true, codechef: true, geeksforgeeks: true };

/**
 * `first` in setup, where `before` runs ahead of saving, in the same press of the button, and `askName` also asks
 * Firefox whether the person's name may be sent to GitHub. `then` runs after saving.
 */
export function platformForm({ first = false, before, askName = false, then } = {}) {
  const { config } = app;
  const out = problem();
  const said = el('p', { className: 'said', role: 'status' });
  const boxes = Object.fromEntries(
    Object.keys(ORIGINS).map((site) => [
      site,
      el('input', {
        type: 'checkbox',
        id: `on-${site}`,
        className: 'toggle',
        checked: site === 'leetcode' ? store.leetcodeOn(config) : store.siteOn(config, site),
      }),
    ]),
  );
  const cf = config.codeforces ?? {};
  const inputs = {
    codeforces: plainInput('cf-handle', { value: cf.handle ?? '' }),
    cfKey: plainInput('cf-key', { placeholder: cf.key ? t.saved : '' }),
    cfSecret: plainInput('cf-secret', { type: 'password', placeholder: cf.secret ? t.saved : '' }),
    codechef: plainInput('cc-handle', { value: config.codechef?.handle ?? '' }),
    geeksforgeeks: plainInput('gg-handle', { value: config.geeksforgeeks?.handle ?? '' }),
  };
  const dropKey = el('input', { type: 'checkbox', id: 'cf-drop' });
  inputs.dropKey = dropKey;
  const key = el(
    'details',
    { open: Boolean(cf.key) },
    el('summary', { textContent: t.cfMore }),
    el(
      'p',
      { className: 'hint' },
      `${t.cfWhy} `,
      el('a', { href: 'https://codeforces.com/settings/api', textContent: t.cfMake, ...outside }),
    ),
    el('div', { className: 'pair' }, field(t.cfKey, inputs.cfKey), field(t.cfSecret, inputs.cfSecret)),
    cf.key ? el('label', { className: 'switch', htmlFor: 'cf-drop' }, dropKey, el('span', { textContent: t.removeKey })) : null,
  );
  const more = {
    codeforces: el('div', { className: 'under' }, field(t.cfHandle, inputs.codeforces), key),
    codechef: el('div', { className: 'under' }, field(t.ccHandle, inputs.codechef)),
    geeksforgeeks: el(
      'div',
      { className: 'under' },
      field(t.ggHandle, inputs.geeksforgeeks),
      el('p', { className: 'hint', textContent: t.experimentalText }),
    ),
  };
  const show = () => {
    for (const site of Object.keys(more)) more[site].hidden = !boxes[site].checked;
  };
  for (const [site, input] of Object.entries(boxes))
    input.onchange = () => {
      show();
      // Straight on to the one thing it needs.
      if (input.checked && usesHandle[site] && !inputs[site].value) inputs[site].focus();
    };
  show();

  const row = (site) =>
    el(
      'li',
      {},
      el(
        'label',
        { className: 'platform-card', htmlFor: `on-${site}` },
        mark(site),
        el(
          'span',
          { className: 'platform-text' },
          el(
            'b',
            { textContent: t[site] },
            site === 'geeksforgeeks' ? el('span', { className: 'tag', textContent: t.experimental }) : null,
          ),
          el('span', { textContent: t[`${site}Hint`] }),
        ),
        boxes[site],
      ),
      more[site],
    );
  const button = el('button', { id: 'platforms-save', className: 'main', textContent: first ? t.start : t.save });
  const form = el(
    'form',
    { className: 'platform-form', noValidate: true },
    el('ul', {}, Object.keys(ORIGINS).map(row)),
    first ? el('p', { className: 'hint', textContent: t.leethub }) : null,
    button,
    said,
    out,
  );

  let asked = false;
  form.onsubmit = async (event) => {
    event.preventDefault();
    said.textContent = '';
    const chosen = Object.keys(ORIGINS).filter((x) => boxes[x].checked);
    // Firefox lets people switch site access off, and most platforms are only asked for once switched on. Ask while the
    // click still counts. It returns at once without asking when access is already there.
    const origins = chosen.map((x) => ORIGINS[x]);
    // One question for both in Firefox. Someone who says no to it gets asked for the platforms alone the next time.
    const withName = import.meta.env.FIREFOX && askName && !asked;
    asked = true;
    const access =
      origins.length || withName ? browser.permissions.request({ origins, ...(withName && NAME_DATA) }).catch(() => false) : true;
    const allowed = async () => (await access) || (withName && (await browser.permissions.contains({ origins })));
    let note = '';
    const ok = await attempt(button, out, strings.page.working, async (label) => {
      const checked = check({ chosen, boxes, inputs, before: await store.loadConfig() });
      if (!(await allowed())) throw new SyncError('access', t.needAccess(chosen.map((x) => SITE_NAMES[x]).join(', ')));
      await before?.(label);
      note = await savePlatforms({ ...checked, chosen, label });
    });
    if (!ok) return;
    inputs.cfKey.value = inputs.cfSecret.value = '';
    dropKey.checked = false;
    inputs.cfKey.placeholder = inputs.cfSecret.placeholder = app.config.codeforces?.key ? t.saved : '';
    said.textContent = note || (first ? '' : t.isSaved);
    await then?.();
  };
  return form;
}

/** What was typed, or a mistake with the cursor on it. */
function check({ chosen, boxes, inputs, before }) {
  if (!chosen.length) throw mistake(t.none, boxes.leetcode);
  const on = (site) => chosen.includes(site);
  const text = (name) => inputs[name].value.trim();
  const saved = inputs.dropKey.checked ? {} : (before.codeforces ?? {});
  const conf = {
    codeforces: { handle: text('codeforces'), key: text('cfKey') || saved.key || '', secret: text('cfSecret') || saved.secret || '' },
    codechef: { handle: text('codechef') },
    cses: {},
    geeksforgeeks: { handle: text('geeksforgeeks') },
  };
  const bad = { codeforces: t.cfHandleBad, codechef: t.ccHandleBad, geeksforgeeks: t.ggHandleBad };
  for (const site of Object.keys(bad)) if (on(site) && !/^[\w.-]+$/.test(conf[site].handle)) throw mistake(bad[site], inputs[site]);
  const { key, secret } = conf.codeforces;
  if (on('codeforces') && secret && !key) throw mistake(t.cfKeyMissing, inputs.cfKey);
  if (on('codeforces') && key && !secret) throw mistake(t.cfSecretMissing, inputs.cfSecret);
  return { conf };
}

/** Tries the platforms out, then saves the choice. Returns something the person should know, or ''. */
async function savePlatforms({ chosen, conf, label }) {
  const before = await store.loadConfig();
  const on = (site) => chosen.includes(site);
  label(t.checking(chosen.map((x) => SITE_NAMES[x]).join(', ')));
  const readers = { codeforces: Codeforces, codechef: CodeChef, cses: Cses, geeksforgeeks: GeeksforGeeks };
  // Each is another site, so they are asked at the same time.
  const notes = await Promise.all(
    Object.entries(readers)
      .filter(([site]) => on(site))
      .map(async ([site, Reader]) => {
        try {
          await new Reader(web, now, conf[site], sleep).me();
          return '';
        } catch (e) {
          // A missing sign-in is fixed in another tab. Everything else stops here.
          if (e.kind !== 'signin') throw e;
          return e.message;
        }
      }),
  );

  // A platform that is new, or now under another account, starts its record again, with its whole history.
  const reset = [];
  // Signed in with another account: pressing Save is how to switch to it.
  const other = (site) => on(site) && app.platforms.some((x) => x.site === site && x.state.error?.kind === 'wrong-account');
  const leetcodeNew = other('leetcode') || (on('leetcode') && !store.leetcodeOn(before));
  if (leetcodeNew) reset.push('leetcode');
  await save((old) => {
    const site = (name) => {
      const was = old[name];
      const kept = old.setupDone && was?.enabled && was.handle === conf[name].handle && !(name === 'cses' && other(name));
      if (on(name) && !kept) reset.push(name);
      return {
        ...conf[name],
        enabled: on(name),
        importSince: kept ? (was.importSince ?? 0) : 0,
        ...(kept && was.username ? { username: was.username } : {}),
      };
    };
    return {
      ...(leetcodeNew ? { username: undefined, importSince: 0 } : {}),
      leetcode: { enabled: on('leetcode') },
      ...Object.fromEntries(store.OTHER_SITES.map((x) => [x, site(x)])),
      // People who set up before 2.1 weren't told about the summary, so for them it waits in Settings.
      ...(old.setupDone ? {} : { prefs: { readme: true, ...old.prefs } }),
      setupDone: true,
    };
  });
  send({ type: 'configured', reset });
  await refresh();
  return notes.filter(Boolean).join(' ');
}
