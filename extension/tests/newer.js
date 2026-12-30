/** CSES and GeeksforGeeks as far as the extension reads them. The parts seen without an account are as the sites gave them in December 2026. */
const cell = (name, value) => `<tr><td>${name}:</td><td>${value}</td></tr>`;
const time = (ts, hours) => new Date((ts + hours * 3600) * 1000).toISOString().slice(0, 19).replace('T', ' ');

export class CsesStandIn {
  user = 'grinder';
  tasks = [
    ['1068', 'Weird Algorithm', 'Introductory Problems'],
    ['1083', 'Missing Number', 'Introductory Problems'],
    ['1192', 'Counting Rooms', 'Graph Algorithms'],
    ['1193', 'Labyrinth', 'Graph Algorithms'],
  ];
  subs = [];
  /** How many submissions a problem's own page lists. */
  shown = 3;
  broken = false;
  log = [];
  add(id, task, ts, extra = {}) {
    this.subs.push({
      id,
      task,
      ts,
      result: 'ACCEPTED',
      status: 'READY',
      language: 'C++17',
      code: `#include <vector>\n// cses ${id}\n`,
      ...extra,
    });
  }
  page(body, status = 200) {
    const account = this.user
      ? `<a class="account" href="/user/77">${this.user}</a> <span>&mdash;</span> <a href="/logout">Logout</a>`
      : '<a class="account" href="/login">Login</a>';
    return { status, html: `<!DOCTYPE html><div class="controls">${account}</div>\n<div class="content">${body}</div>` };
  }
  of = (task) => this.subs.filter((s) => s.task === task).sort((a, b) => b.id - a.id);
  handle(url) {
    const { pathname } = new URL(url);
    this.log.push(pathname);
    let m;
    if (/^\/problemset\/(list\/)?$/.test(pathname)) {
      const sections = Map.groupBy(this.tasks, (t) => t[2]);
      const row = ([id, title]) => {
        const all = this.user ? this.of(id) : [];
        const mark = all.some((s) => s.result === 'ACCEPTED') ? 'full' : all.length ? 'zero' : '';
        return `<li class="task"><a href="/problemset/task/${id}">${title}</a><span class="detail">188078 / 196257</span> <span class="task-score icon ${mark}"></span>`;
      };
      if (this.broken) return this.page('<main>New here</main>');
      return this.page(
        `<h2>General</h2><ul class="task-list"><li class="text"><a href="/problemset/text/2433">Introduction</a></ul>` +
          [...sections].map(([name, ts]) => `<h2>${name}</h2><ul class="task-list">${ts.map(row).join('')}</ul>`).join(''),
      );
    }
    if ((m = /^\/problemset\/task\/(\d+)\/?$/.exec(pathname))) {
      const links = (this.user ? this.of(m[1]) : []).slice(0, this.shown).map((s) => {
        const mark = s.result === 'ACCEPTED' ? 'full' : 'zero';
        return `<a class="" href="/problemset/result/${s.id}/">${time(s.ts, 2)}<span class="task-score icon ${mark}"></span></a>`;
      });
      return this.page(
        `<div class="md"><p>Text</p><pre>7</pre></div><div class="nav sidebar"><h4>Your submissions</h4>${links.join('')}</div>`,
      );
    }
    if ((m = /^\/problemset\/view\/(\d+)\/$/.exec(pathname))) {
      const rows = this.of(m[1]).map(
        (s) =>
          `<tr><td>${time(s.ts, 2)}</td><td>${s.language}</td><td class="task-score icon ${s.result === 'ACCEPTED' ? 'full' : 'zero'}"></td><td><a class="details-link" href="/problemset/result/${s.id}/">&gt;</a></td></tr>`,
      );
      return this.page(`<table class="wide">${rows.join('')}</table>`);
    }
    const s = (m = /^\/problemset\/result\/(\d+)\/$/.exec(pathname)) && this.subs.find((x) => x.id === Number(m[1]));
    if (!s || !this.user) return this.page('Not Found', this.user ? 404 : 200);
    const code = s.code.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    return this
      .page(`<table class="summary-table">${cell('Task', `<a href="/problemset/task/${s.task}">${this.tasks.find((t) => t[0] === s.task)[1]}</a>`)}
      ${cell('Sender', `<a href="/user/77">${s.sender ?? 'grinder'}</a>`)}${cell('Submission time', `${time(s.ts, 2)} +0200`)}${cell('Language', s.language)}
      ${cell('Status', `<span id="status">${s.status}</span>`)}${cell('Result', `<span class="inline-score verdict">${s.result}</span>`)}</table>
      <h4>Test results</h4><table><tr><td>#1</td><td>ACCEPTED</td><td>0.01 s</td></tr><tr><td>#2</td><td>ACCEPTED</td><td>0.12 s</td></tr></table>
      <h4>Code</h4><pre class="prettyprint linenums resize-horizontal">${code}</pre>
      <h4>Test details</h4><samp><pre>3 10 5</pre></samp>`);
  }
}

export class GfgStandIn {
  signedIn = true;
  broken = false;
  /** Requests to answer with an outage, a host that is down, and an answer in another shape at the usual address. */
  outages = 0;
  down = '';
  moved = false;
  /** The submissions as a plain list, without DynamoDB's "Items". */
  plain = false;
  /** Problems whose submissions it won't show, by slug, and what it answers then. Its own pages know "Permission Denied.". */
  refuses = {};
  /** Problems of a course, by slug: { batch, track }. Shown only to requests that name it, as the course's own pages do. */
  courses = {};
  /** Retired problems, by slug: { to, keeps }. Their page redirects to a public copy, which may list the old submission. */
  copies = {};
  problems = [];
  log = [];
  add(problem, slug, title, level, ts, extra = {}) {
    this.problems.push({
      problem,
      slug,
      title,
      level,
      ts,
      sub: `s${problem}x${ts}`,
      code: `class Solution {} // gfg ${problem}`,
      ...extra,
    });
  }
  handle(url, init) {
    const { pathname, host, searchParams } = new URL(url);
    this.log.push(pathname);
    const ok = (body) => ({ status: 200, body });
    // Word for word what Yash's account got on 30 December 2026.
    const outside = { status: 403, body: { error: { code: 403, message: 'You do not have access to this problem' } } };
    const kept = (slug) => {
      const c = this.courses[slug];
      return c && (searchParams.get('batch_slug') !== c.batch || searchParams.get('track_slug') !== c.track);
    };
    if (host.startsWith('www.')) {
      let at = pathname.split('/')[2];
      while (this.copies[at]) at = this.copies[at].to;
      return { status: 200, html: '<title>Practice</title>', url: `https://${host}/problems/${at}/1` };
    }
    if (host.startsWith(`${this.down}.`) || this.outages-- > 0) return { status: 502, html: 'Bad gateway' };
    const ended = { status: 403, body: { error: { code: 403, message: 'Session Expired' } } };
    let m;
    if (/^\/api\/v[r1]\/user\/problems\/submissions\/$/.test(pathname)) {
      if (this.broken || (this.moved && pathname.includes('/vr/'))) return ok({ status: 'success', result: { Easy: { a: 1 } } });
      const mine = JSON.parse(init.body).handle === 'grinder' ? this.problems : [];
      const result = {};
      for (const p of mine)
        (result[p.level] ??= {})[p.problem] = { slug: p.slug, pname: p.title, lang: 'cpp', user_subtime: p.ts ? time(p.ts, 5.5) : null };
      return ok({ status: 'success', message: '', result, count: mine.length });
    }
    if ((m = /^\/api\/latest\/problems\/submissions\/([^/]+)\/$/.exec(pathname))) {
      if (!this.signedIn) return ended;
      const p = this.problems.find((x) => x.sub === m[1]);
      if (kept(p.slug) || (this.copies[p.slug] && !this.copies[p.slug].keeps)) return outside;
      return ok({ results: { user_code: p.code, language: 'cpp', handle: p.owner ?? 'grinder' } });
    }
    if ((m = /^\/api\/latest\/problems\/([^/]+)\/submissions\/user\/$/.exec(pathname))) {
      if (!this.signedIn) return ended;
      if (this.refuses[m[1]]) return this.refuses[m[1]];
      if (kept(m[1]) || this.copies[m[1]]) return outside;
      const Items = this.problems
        .filter((x) => x.slug === m[1] || (this.copies[x.slug]?.to === m[1] && this.copies[x.slug].keeps))
        .flatMap((p) => [
          { submission_id: 'wrong', subtime: time(p.ts + 60, 5.5), exec_status: '0', exec_status_text: 'Wrong', lang: 'cpp' },
          { submission_id: p.sub, subtime: time(p.ts || 1797280000, 5.5), exec_status: '1', exec_status_text: 'Correct', lang: 'cpp' },
        ]);
      return ok({ results: { submissions: this.plain ? Items.map(({ exec_status: _, ...s }) => s) : { Items } } });
    }
    if ((m = /^\/api\/latest\/problems\/([^/]+)\/$/.exec(pathname)))
      return ok({ results: { difficulty: 'Medium', tags: { company_tags: ['Amazon'], topic_tags: ['Arrays', 'Searching'] } } });
    return { status: 404, body: {} };
  }
}
