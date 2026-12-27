/** Which platforms to save from. Used in onboarding and in Settings. */
import { browser } from 'wxt/browser';
import { CodeChef } from '../../lib/codechef';
import { Codeforces } from '../../lib/codeforces';
import { el, now, outside, send } from '../../lib/dom';
import { SyncError } from '../../lib/state';
import * as store from '../../lib/store';
import { strings } from '../../lib/strings';
import { app, attempt, field, mistake, plainInput, problem, refresh, save, sleep, web } from './app';

const t = strings.page.platforms;
const ORIGINS = { leetcode: 'https://leetcode.com/*', codeforces: 'https://codeforces.com/*', codechef: 'https://www.codechef.com/*' };

/** `first` in onboarding. `then` runs after saving. */
export function platformForm({ first = false, then } = {}) {
  const { config } = app;
  const out = problem();
  const said = el('p', { className: 'said', role: 'status' });
  const box = (site, checked) => el('input', { type: 'checkbox', id: `on-${site}`, checked });
  const boxes = {
    leetcode: box('leetcode', store.leetcodeOn(config)),
    codeforces: box('codeforces', store.siteOn(config, 'codeforces')),
    codechef: box('codechef', store.siteOn(config, 'codechef')),
  };
  const cf = config.codeforces ?? {};
  const inputs = {
    cfHandle: plainInput('cf-handle', { value: cf.handle ?? '' }),
    cfKey: plainInput('cf-key', { placeholder: cf.key ? t.saved : '' }),
    cfSecret: plainInput('cf-secret', { type: 'password', placeholder: cf.secret ? t.saved : '' }),
    ccHandle: plainInput('cc-handle', { value: config.codechef?.handle ?? '' }),
  };
  const more = {
    codeforces: el(
      'div',
      { className: 'under' },
      field(t.cfHandle, inputs.cfHandle),
      el(
        'p',
        { className: 'hint' },
        `${t.cfWhy} `,
        el('a', { href: 'https://codeforces.com/settings/api', textContent: t.cfMake, ...outside }),
      ),
      el('div', { className: 'pair' }, field(t.cfKey, inputs.cfKey), field(t.cfSecret, inputs.cfSecret)),
    ),
    codechef: el('div', { className: 'under' }, field(t.ccHandle, inputs.ccHandle)),
  };
  const show = () => {
    for (const site of store.OTHER_SITES) more[site].hidden = !boxes[site].checked;
  };
  for (const input of Object.values(boxes)) input.onchange = show;
  show();

  const row = (site, hint) =>
    el(
      'li',
      {},
      el(
        'label',
        { className: 'switch', htmlFor: `on-${site}` },
        boxes[site],
        el('span', {}, el('b', { textContent: t[site] }), el('span', { textContent: hint })),
      ),
      more[site],
    );
  const button = el('button', { id: 'platforms-save', className: 'main', textContent: first ? t.start : t.save });
  const form = el(
    'form',
    { className: 'platform-form', noValidate: true },
    el('ul', {}, row('leetcode', t.leetcodeHint), row('codeforces', t.codeforcesHint), row('codechef', t.codechefHint)),
    first ? el('p', { className: 'hint', textContent: t.leethub }) : null,
    button,
    said,
    out,
  );

  form.onsubmit = async (event) => {
    event.preventDefault();
    said.textContent = '';
    const chosen = Object.keys(ORIGINS).filter((x) => boxes[x].checked);
    // Firefox lets people switch site access off, and Codeforces and CodeChef are only asked for once switched on.
    // Ask while the click still counts. It returns at once without asking when access is already there.
    const access = chosen.length ? browser.permissions.request({ origins: chosen.map((x) => ORIGINS[x]) }).catch(() => false) : true;
    let note = '';
    const ok = await attempt(button, out, strings.page.working, async (label) => {
      note = await savePlatforms({ chosen, boxes, inputs, access, label });
    });
    if (!ok) return;
    inputs.cfKey.value = inputs.cfSecret.value = '';
    if (boxes.codeforces.checked) inputs.cfKey.placeholder = inputs.cfSecret.placeholder = t.saved;
    said.textContent = note || (first ? '' : t.isSaved);
    await then?.();
  };
  return form;
}

/** Checks and saves the choice. Returns something the person should know, or ''. */
async function savePlatforms({ chosen, boxes, inputs, access, label }) {
  const before = await store.loadConfig();
  const on = Object.fromEntries(Object.keys(boxes).map((x) => [x, chosen.includes(x)]));
  const cf = {
    handle: inputs.cfHandle.value.trim(),
    key: inputs.cfKey.value.trim() || before.codeforces?.key || '',
    secret: inputs.cfSecret.value.trim() || before.codeforces?.secret || '',
  };
  const cc = { handle: inputs.ccHandle.value.trim() };
  if (!chosen.length) throw mistake(t.none, boxes.leetcode);
  if (on.codeforces && !/^[\w.-]+$/.test(cf.handle)) throw mistake(t.cfHandleBad, inputs.cfHandle);
  if (on.codeforces && !cf.key) throw mistake(t.cfKeyMissing, inputs.cfKey);
  if (on.codeforces && !cf.secret) throw mistake(t.cfSecretMissing, inputs.cfSecret);
  if (on.codechef && !/^[\w.]+$/.test(cc.handle)) throw mistake(t.ccHandleBad, inputs.ccHandle);
  if (!(await access))
    throw new SyncError('access', t.needAccess(chosen.map((x) => new URL(ORIGINS[x].replace('*', '')).hostname).join(', ')));

  if (on.codeforces) {
    label(t.checking('Codeforces'));
    await new Codeforces(web, now, cf, sleep).me();
  }
  let note = '';
  if (on.codechef) {
    label(t.checking('CodeChef'));
    try {
      await new CodeChef(web, now, cc, sleep).me();
    } catch (e) {
      // A missing CodeChef sign-in is fixed in another tab. Everything else stops here.
      if (e.kind !== 'signin') throw e;
      note = e.message;
    }
  }

  // A platform that is new, or now under another account, starts its record again, with its whole history.
  const reset = [];
  // Signed in to LeetCode with another account: pressing Save is how to switch to it.
  const switching = on.leetcode && app.platforms.some((x) => x.site === 'leetcode' && x.state.error?.kind === 'wrong-account');
  const wasOff = on.leetcode && !store.leetcodeOn(before);
  if (switching || wasOff) reset.push('leetcode');
  await save((old) => {
    const site = (name, conf) => {
      const was = old[name];
      const kept = old.setupDone && was?.enabled && was.handle === conf.handle;
      if (on[name] && !kept) reset.push(name);
      return {
        ...conf,
        enabled: on[name],
        importSince: kept ? (was.importSince ?? 0) : 0,
        ...(kept && was.username ? { username: was.username } : {}),
      };
    };
    return {
      ...(switching || wasOff ? { username: undefined, importSince: 0 } : {}),
      leetcode: { enabled: on.leetcode },
      codeforces: site('codeforces', cf),
      codechef: site('codechef', cc),
      setupDone: true,
    };
  });
  send({ type: 'configured', reset });
  await refresh();
  return note;
}

/** The first half of screen 4. */
export const platformScreen = (then) => ({
  node: el(
    'section',
    { className: 'narrow' },
    el('h1', { textContent: t.title }),
    el('p', { className: 'lead', textContent: t.text }),
    platformForm({ first: true, then }),
  ),
});
