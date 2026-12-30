import { browser } from 'wxt/browser';
import { freshConfig } from '../lib/auth';
import { CodeChef } from '../lib/codechef';
import { Codeforces } from '../lib/codeforces';
import { Cses } from '../lib/cses';
import { CONTEST_PAGE_HOLD, contestSlugFromUrl } from '../lib/contest';
import { courseFromUrl, GeeksforGeeks, reopenCourses } from '../lib/gfg';
import { GitHub } from '../lib/github';
import { LeetCode } from '../lib/leetcode';
import { log } from '../lib/log';
import { migrateConfig } from '../lib/migrate';
import { checkPortfolio, ensurePortfolio, personFrom } from '../lib/portfolio';
import * as store from '../lib/store';
import { ORIGINS } from '../lib/platforms';
import { emptyState } from '../lib/state';
import { strings } from '../lib/strings';
import { runSync, sameTarget } from '../lib/sync';
import { platformView } from '../lib/views';

const now = () => Math.floor(Date.now() / 1000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const web = (...args) => fetch(...args);

/** CodeChef's page asks for a verdict every 1 to 5 seconds. Silence for longer than that means it has the answer. */
const VERDICT_QUIET = 7000;
const READERS = { codeforces: Codeforces, codechef: CodeChef, cses: Cses, geeksforgeeks: GeeksforGeeks };

export default defineBackground(() => {
  let current = null;
  let again = false;
  let hint;
  let verdict;
  /** The platform being synced right now: { site, config, state, stopped }. */
  let run = null;

  /** Only one sync runs at a time. A request that arrives during one triggers another right after it. */
  function sync() {
    if (current) {
      again = true;
      return current;
    }
    // Firefox stops an idle background page after about 30 seconds, and waiting on the
    // network does not count as busy. Any extension call does, so one runs every 20 seconds.
    const keepAlive = setInterval(() => {
      void browser.runtime.getPlatformInfo();
      // Waiting out a "slow down" can take minutes. This sign of life keeps the popup from calling it stopped.
      if (run?.state.running) {
        run.state.heartbeat = now();
        void saveRecord(run.site, run.state);
      }
    }, 20_000);
    current = (async () => {
      do {
        again = false;
        try {
          await once();
        } catch (e) {
          await report(e, null);
        }
      } while (again);
    })().finally(() => {
      clearInterval(keepAlive);
      current = null;
    });
    return current;
  }

  const loadRecord = (site) => (site ? store.loadSiteState(site) : store.loadState());
  const saveRecord = (site, state) => (site ? store.saveSiteState(site, state) : store.saveState(state));

  /** Something broke outside the sync itself. It goes to the popup, never only to a console nobody reads. Returns when to try again. */
  async function report(e, site) {
    log(e);
    const state = await loadRecord(site);
    const message = e?.message || String(e);
    state.running = false;
    state.error = {
      kind: 'other',
      message: strings.errors.unexpected(message),
      tries: (state.error?.tries ?? 0) + 1,
      nextAt: now() + 60,
      step: state.step || strings.sync.starting,
      at: now(),
    };
    await saveRecord(site, state);
    await badge();
    await wakeAt(now() + 60);
    return now() + 60;
  }

  /** One pass over every site that is switched on. Each has its own record, so one failing never holds up the others. */
  async function once() {
    let config = await store.loadConfig();
    if (!store.isReady(config)) return badge();
    try {
      config = await freshConfig(store, web, now);
    } catch (e) {
      // The sync below says what is wrong: GitHub turns the old token down. A connection that is down just means later.
      log('Renewing the sign-in failed:', e.message);
    }
    // If the browser puts us to sleep halfway through, this brings us back.
    await browser.alarms.create('resume', { delayInMinutes: 1, periodInMinutes: 1 });
    const wakes = [];
    const sites = [...(store.leetcodeOn(config) ? [null] : []), ...store.OTHER_SITES.filter((s) => store.siteOn(config, s))];
    // The platform someone just solved something on goes first.
    const nudged = await store.loadNudges();
    sites.sort((a, b) => Boolean(nudged[b]?.length) - Boolean(nudged[a]?.length));
    for (const site of sites) {
      // Settings may have been saved while the platform before this one was syncing.
      const latest = await store.loadConfig();
      if (!store.isReady(latest)) break;
      if (!(site ? store.siteOn(latest, site) : store.leetcodeOn(latest))) continue;
      try {
        wakes.push(await runSite(latest, site));
      } catch (e) {
        wakes.push(await report(e, site));
      }
      const { stopped } = run ?? {};
      run = null;
      // The page that changed the settings starts the next sync itself, once the records are ready for it.
      if (stopped) break;
    }
    const later = await portfolio();
    if (later) wakes.push(later);
    await browser.alarms.clear('resume');
    const next = wakes.filter(Boolean).sort((a, b) => a - b)[0];
    if (next) await wakeAt(next);
    await badge();
  }

  /**
   * The portfolio website, once the solutions are up: every commit makes the person's host build it again, so it goes
   * last. Returns when to try again, or 0.
   */
  async function portfolio() {
    const config = await store.loadConfig();
    if (!store.isReady(config) || !['pending', 'check'].includes(config.site?.state)) return 0;
    const mine = (run = { portfolio: true, config, state: {}, stopped: false });
    const ask = (...args) => (mine.stopped ? Promise.reject(new Error('stopped')) : web(...args));
    const hub = new GitHub(ask, now, config.repo, config.token, config.auth?.kind);
    const keep = (site) => store.updateConfig((c) => (c.repo === config.repo && c.token ? { site } : {}));
    try {
      if (config.site.state === 'check') await keep(await checkPortfolio(hub));
      else {
        const { state, mine: changed } = await ensurePortfolio(hub, (await mayShareName()) ? personFrom(config) : null);
        await keep({ state: state === 'added' ? 'current' : state, mine: changed });
        if (state === 'added') await store.addActivity({ at: now(), kind: 'site' });
      }
      return 0;
    } catch (e) {
      if (mine.stopped) return 0;
      log('The portfolio website:', e.message);
      await keep({ ...config.site, error: e.message || strings.errors.unknown });
      return Math.max(e.retryAt ?? 0, now() + 300);
    } finally {
      run = null;
    }
  }

  /** Firefox lets people decide whether an extension may send their name anywhere. Without it the website shows the repo's owner. */
  const mayShareName = async () =>
    !import.meta.env.FIREFOX || (await browser.permissions.contains({ data_collection: ['personallyIdentifyingInfo'] }).catch(() => false));

  /** Settings from version 1 know the account's name but not its picture. Asked for once. */
  async function fillAccount() {
    const config = await store.loadConfig();
    if (!config?.token || config.auth?.avatar !== undefined) return;
    try {
      const me = await new GitHub(web, now, config.repo, config.token, config.auth?.kind).me();
      await store.updateConfig((c) => (c.token === config.token ? { auth: { ...c.auth, ...me } } : {}));
    } catch (e) {
      log('No account details:', e.message);
    }
  }

  /** Syncs LeetCode (site null) or one of the other sites. Returns when to look again, or 0. */
  async function runSite(config, site) {
    const state = await loadRecord(site);
    if (state.error?.kind === 'rate' && state.error.nextAt > now()) return state.error.nextAt;
    const conf = site ? config[site] : config;
    const mine = (run = { site, config, state, stopped: false });
    // Not one more request once the person has disconnected or chosen another repo.
    const ask = (...args) => (mine.stopped ? Promise.reject(new Error('stopped')) : web(...args));
    let src;
    if (!site) {
      await allowLeetCodeRequests();
      src = new LeetCode(ask, now);
    } else src = new READERS[site](ask, now, conf, sleep);
    // A site's own import date and account, with the repo settings shared by all.
    const siteConfig = site
      ? { repo: config.repo, token: config.token, timeZone: config.timeZone, importSince: conf.importSince ?? 0, username: conf.username }
      : config;
    const nudges = (site && (await store.loadNudges())[site]) ?? [];
    if (site === 'geeksforgeeks') {
      src.courses = await store.loadCourses();
      reopenCourses(state, src.courses);
    }
    const waiting = [];
    let lastStep = '';
    const hub = new GitHub(ask, now, config.repo, config.token, config.auth?.kind);
    if (config.prefs?.readme) hub.summary = { siteUrl: config.siteUrl };
    const next = await runSync({
      src,
      hub,
      stopped: () => mine.stopped,
      config: siteConfig,
      state,
      nudges,
      waiting,
      holds: site ? state.holds : await store.loadHolds(),
      save: async () => {
        if (state.step !== lastStep) log(src.name ?? 'LeetCode', (lastStep = state.step));
        await saveRecord(site, state);
        await badge();
      },
      pushed: (solves) =>
        store.addActivity({ at: now(), kind: 'pushed', site: site ?? 'leetcode', n: solves.length, title: solves.at(-1).question.title }),
      // Only the username is ours to write. The settings page may have changed the rest meanwhile.
      saveConfig: async () => {
        const latest = await store.loadConfig();
        if (!latest || mine.stopped) return;
        if (!site) await store.saveConfig({ ...latest, username: siteConfig.username });
        else if (latest[site]) await store.saveConfig({ ...latest, [site]: { ...latest[site], username: siteConfig.username } });
      },
      now,
      sleep,
    });
    if (nudges.length && !state.error && !mine.stopped) {
      const left = (await store.loadNudges())[site] ?? [];
      await store.saveNudges(
        site,
        left.filter((id) => waiting.includes(id) || !nudges.includes(id)),
      );
    }
    // The repo was renamed on GitHub: follow it.
    if (hub.repo !== config.repo && !mine.stopped) {
      await store.updateConfig((latest) => (latest.repo === config.repo ? { repo: hub.repo } : {}));
    }
    if (state.error && state.error.tries === 1 && state.error.kind !== 'rate')
      await store.addActivity({ at: now(), kind: 'failed', site: site ?? 'leetcode', message: state.error.message });
    if (state.error) log(src.name ?? 'LeetCode', 'stopped while:', state.error.step, '-', state.error.message);
    return next;
  }

  const wakeAt = (ts) => browser.alarms.create('wake', { when: Math.max(ts, now() + 5) * 1000 });

  /** "!" when only the person can fix something, else how many problems still have to be pushed. */
  async function badge() {
    const config = await store.loadConfig();
    let text = '';
    if (!store.isReady(config)) text = '!';
    else {
      const views = (await store.loadPlatforms(config)).map((p) => platformView(p.site, p.state, { ...p, now: now(), clock: String }));
      const missing = views.reduce((n, v) => n + v.counts.waiting + v.counts.failed - v.counts.unread, 0);
      if (views.some((v) => v.tone === 'bad' && v.errorKind && v.errorKind !== 'network')) text = '!';
      else if (missing) text = String(missing);
    }
    await browser.action.setBadgeBackgroundColor({ color: text === '!' ? '#f63737' : '#2c2c2c' });
    await browser.action.setBadgeTextColor?.({ color: '#ffffff' });
    await browser.action.setBadgeText({ text });
  }

  /** LeetCode only answers requests that come from its own site, so ours are labelled that way. */
  async function allowLeetCodeRequests() {
    const self = new URL(browser.runtime.getURL('/popup.html')).hostname;
    const set = (header, value) => ({ header, operation: 'set', value });
    await browser.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [1],
      addRules: [
        {
          id: 1,
          condition: { urlFilter: '|https://leetcode.com/graphql', initiatorDomains: [self], resourceTypes: ['xmlhttprequest'] },
          action: {
            type: 'modifyHeaders',
            requestHeaders: [set('origin', 'https://leetcode.com'), set('referer', 'https://leetcode.com/')],
          },
        },
      ],
    });
  }

  /** A start nobody pressed a button for. */
  const autoStart = async () => {
    if (store.autoSync(await store.loadConfig())) await sync();
  };

  // --- What starts a sync ---

  // 1. A submission, seen on the network. This works on every LeetCode page, and
  //    it is only a nudge: the real answer always comes from the history.
  browser.webRequest.onCompleted.addListener(
    (details) => {
      const judged = /\/submissions\/detail\/\d+\//.test(details.url);
      const submitted = /\/submit\/?(\?|$)/.test(details.url);
      if (!judged && !submitted) return;
      const contestSlug = contestSlugFromUrl(details.url);
      void (async () => {
        if (contestSlug) {
          const holds = await store.loadHolds();
          for (const [slug, until] of Object.entries(holds)) if (until < now()) delete holds[slug];
          holds[contestSlug] = now() + CONTEST_PAGE_HOLD;
          await store.saveHolds(holds);
        }
        await browser.alarms.create('hint', { delayInMinutes: 0.5 });
      })();
      clearTimeout(hint);
      hint = setTimeout(() => void autoStart(), 2500);
    },
    { urls: ['https://leetcode.com/*/submit*', 'https://leetcode.com/submissions/detail/*'] },
  );

  const nudge = async (site, id) => {
    const ids = (await store.loadNudges())[site] ?? [];
    if (!ids.includes(id)) await store.saveNudges(site, [...ids, id]);
    await browser.alarms.create('hint', { delayInMinutes: 0.5 });
  };

  // A submission on one of the other platforms. Judging takes a while there, so look twice.
  // These only fire once the person has switched the site on and allowed access to it.
  browser.webRequest.onCompleted.addListener(
    (details) => {
      if (details.method !== 'POST') return;
      void browser.alarms.create('hint', { delayInMinutes: 0.5 });
      void browser.alarms.create('hint-late', { delayInMinutes: 2 });
    },
    {
      urls: [
        'https://codeforces.com/*submit*',
        'https://www.codechef.com/api/ide/submit*',
        'https://www.codechef.com/*submit*',
        'https://cses.fi/course/send.php*',
        'https://cses.fi/problemset/submit*',
      ],
    },
  );

  // On CSES the browser goes to the submission's page, whose address has its number. GeeksforGeeks' page asks for the
  // verdict until it is there, as CodeChef's does.
  browser.webRequest.onCompleted.addListener(
    (details) => {
      // Our own reading of these pages is no sign of a new solve.
      if (details.tabId < 0) return;
      const id = Number(/\/problemset\/result\/(\d+)/.exec(details.url)?.[1]);
      if (id) void nudge('cses', id);
      else void browser.alarms.create('hint', { delayInMinutes: 0.5 });
      clearTimeout(verdict);
      verdict = setTimeout(() => void autoStart(), VERDICT_QUIET);
    },
    { urls: ['https://cses.fi/problemset/result/*', 'https://*.geeksforgeeks.org/api/*/problems/submission/submit/result/*'] },
  );

  // GeeksforGeeks may show a problem of a course only to requests that name the course. When the person opens one there,
  // the page's own requests do, so SolveCommit remembers it and asks the same way, with the person's own sign-in.
  browser.webRequest.onCompleted.addListener(
    (details) => {
      const course = details.tabId >= 0 && details.statusCode === 200 && courseFromUrl(details.url);
      if (!course) return;
      void (async () => {
        if (!store.siteOn(await store.loadConfig(), 'geeksforgeeks') || !(await store.addCourse(course))) return;
        await browser.alarms.create('hint', { delayInMinutes: 0.5 });
        clearTimeout(hint);
        hint = setTimeout(() => void autoStart(), 2500);
      })();
    },
    { urls: ['https://*.geeksforgeeks.org/api/*/problems/*batch_slug=*'] },
  );

  // After a submission, CodeChef's page asks for the verdict every few seconds until it is there. Once the asking stops,
  // it is in, and the solve can be saved at once. The alarm does the same if the browser puts us to sleep before that.
  browser.webRequest.onCompleted.addListener(
    (details) => {
      const id = Number(new URL(details.url).searchParams.get('solution_id'));
      if (details.method !== 'GET' || !id) return;
      void nudge('codechef', id);
      clearTimeout(verdict);
      verdict = setTimeout(() => void autoStart(), VERDICT_QUIET);
    },
    { urls: ['https://www.codechef.com/api/ide/submit?*'] },
  );

  // 2. Every 30 minutes, plus any wake-up we asked for.
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'resume' && current) return; // still going, nothing to resume
    // A sync that was cut off is finished whoever started it.
    void (alarm.name === 'resume' ? sync() : autoStart());
  });

  // 3. The browser starting, or the extension being installed or updated.
  browser.runtime.onStartup.addListener(() => void start());
  browser.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
    void (async () => {
      if (reason === 'update' && previousVersion !== browser.runtime.getManifest().version) {
        await store.saveNews(browser.runtime.getManifest().version);
        // Settings from older versions are written back in the new shape once. Reading them works either way.
        // This version may come with a newer portfolio website, so the one in the repo is compared again.
        if (await store.loadConfig())
          await store.updateConfig((c) => ({
            site: ['current', 'outdated', 'custom'].includes(c.site?.state) ? { state: 'check' } : c.site,
          }));
      }
      await start();
    })();
    if (reason === 'install') void browser.tabs.create({ url: browser.runtime.getURL('/options.html') });
  });

  // Disconnecting, or choosing another repo or account, stops a sync that is still working with the old settings.
  browser.storage.onChanged.addListener((changes) => {
    if (!run || !changes.config) return;
    const next = migrateConfig(changes.config.newValue);
    const same = run.portfolio ? next?.token === run.config.token && next.repo === run.config.repo : sameTarget(run.config, next, run.site);
    if (!same) run.stopped = true;
  });

  /** Switches on what was picked in the popup and is allowed by now. Returns the platforms whose record starts again, or null. */
  async function switchWanted() {
    const config = await store.loadConfig();
    const ready = [];
    for (const site of Object.keys(ORIGINS))
      if (config?.[site]?.wanted && (await browser.permissions.contains({ origins: [ORIGINS[site]] }))) ready.push(site);
    const reset = [];
    let changed = false;
    await store.updateConfig((c) => {
      const change = {};
      for (const site of ready) {
        const { wanted, ...old } = c[site];
        if (!wanted) continue;
        changed = true;
        const other = typeof wanted === 'string' && wanted !== old.handle;
        if (other) reset.push(site);
        change[site] = { importSince: 0, ...old, enabled: true, ...(other && { handle: wanted, importSince: 0, username: undefined }) };
      }
      return change;
    });
    return changed ? reset : null;
  }

  // 4. The buttons, and access that was just given.
  let switching = Promise.resolve();
  const wanted = () => {
    // One at a time: the popup and the browser both say so.
    switching = switching.then(async () => {
      const reset = (await store.loadConfig()) && (await switchWanted());
      if (reset) act({ type: 'configured', reset });
    });
  };
  browser.permissions.onAdded.addListener(wanted);
  browser.runtime.onMessage.addListener((message) => {
    if (message.type === 'wanted') wanted();
    else act(message);
  });
  function act(message) {
    void (async () => {
      if (message.type === 'import') {
        await store.updateConfig((config) => {
          const change = {};
          if (!message.site || message.site === 'leetcode' || message.site === 'all') change.importSince = 0;
          for (const site of store.OTHER_SITES) {
            if (config[site] && (message.site === site || message.site === 'all')) change[site] = { ...config[site], importSince: 0 };
          }
          return change;
        });
      }
      if (message.type === 'courses') await current;
      if (message.type === 'configured') {
        await current;
        // A platform with another account, or in another repo, starts its record again. What was read about problems stays true.
        for (const site of message.reset ?? []) {
          if (site === 'leetcode') await store.saveState({ ...emptyState(), questions: (await store.loadState()).questions });
          else await store.saveSiteState(site, { ...emptyState(), holds: {} });
        }
      }
      // Pressing a button retries failed solves and stopped platforms straight away.
      if (!current) {
        const retry = (state) => {
          for (const f of Object.values(state.failures)) f.nextAt = 0;
          if (message.type === 'courses') for (const f of Object.values(state.failures)) f.course = false;
          // New settings may be the very fix. A site that asked us to slow down still gets its rest.
          if (message.type === 'configured' && state.error?.kind !== 'rate') state.error = null;
          return state;
        };
        await store.saveState(retry(await store.loadState()));
        for (const site of store.OTHER_SITES)
          if (store.siteOn(await store.loadConfig(), site)) await store.saveSiteState(site, retry(await store.loadSiteState(site)));
      }
      await start(true);
    })();
  }

  async function start(asked = false) {
    await browser.alarms.create('regular', { delayInMinutes: 30, periodInMinutes: 30 });
    void fillAccount();
    await (asked ? sync() : autoStart());
  }
});
