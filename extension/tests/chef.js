/** CodeChef as far as the extension reads it, with the markup and answers its real site gave in December 2026. */
export class CodeChefStandIn {
  subs = [];
  /** Who the browser is signed in as, or ''. Signed out, contest solutions are still shown and practice ones are not. */
  user = 'chef';
  users = ['chef'];
  /** Contests by code: { start, end }. */
  contests = {};
  perPage = 3;
  /** How many of the next requests are answered with "slow down". */
  limited = 0;
  /** Submissions the history doesn't show yet. */
  late = new Set();
  /** Set to change the history table into something unknown. */
  broken = false;
  log = [];

  constructor(time) {
    this.time = time;
  }
  add(id, code, result = 'accepted', path = `/problems/${code}`, extra = {}) {
    this.subs.push({ id, code, result, path, ts: this.time(id), ...extra });
  }
  visible(s) {
    return this.user === 'chef' || /^\/(START|COOK)/.test(s.path);
  }
  row(s) {
    const link = this.visible(s)
      ? `<a  class = 'centered' href='/viewsolution/${s.id}' target='_blank'>View</a>`
      : "<a class='disabled'>View</a>";
    const score = s.result === 'accepted' ? '(100)' : '';
    return `<tr ><td  title='10:02 PM 15/12/26'>
      <span class='tooltips'><i class='fa fa-clock-o'></i><span class='tooltiptext'>10:02 PM 15/12/26</span></span></td><td  title='${s.code}'><a href='${s.path}' title='' target='_blank'>${s.code}</a></td><td  title='${score}'><span title='${s.result}'style='display: flex;'><img src='https://cdn.codechef.com/misc/tick-icon.gif'  alt='status icon'><span>${score}</span></span></td><td  title='C++'>C++</td><td class="centered" title='View'>${link}</td></tr>`;
  }
  /** Returns { status, body } or, for a page, { status, html, url }. */
  handle(url) {
    const u = new URL(url);
    this.log.push(u.pathname);
    if (this.limited > 0) {
      this.limited--;
      return { status: 429, html: 'Just a moment...' };
    }
    const ok = (body) => ({ status: 200, body });
    const missing = { status: 404, body: { status: 'error', message: 'Not found' } };
    let m;
    if (u.pathname === '/api/user/me') return ok({ status: 'success', user: { username: this.user } });
    if ((m = /^\/users\/(.+)$/.exec(u.pathname))) {
      return { status: 200, html: '<title>CodeChef</title>', url: this.users.includes(m[1]) ? url : 'https://www.codechef.com/' };
    }
    if (u.pathname === '/recent/user') {
      const all = (u.searchParams.get('user_handle') === 'chef' ? this.subs : []).filter((s) => !this.late.has(s.id));
      all.sort((a, b) => b.id - a.id);
      const pages = Math.max(1, Math.ceil(all.length / this.perPage));
      const page = Math.min(Number(u.searchParams.get('page')), pages - 1);
      const rows = all.slice(page * this.perPage, (page + 1) * this.perPage).map((s) => this.row(s));
      const none = "<tr ><td colspan='5' title='No Recent Activity'><div align='center'>No Recent Activity</div></td></tr>";
      const table = `<table class="dataTable" ><thead><tr><th  >Time</th></tr></thead><tbody>${rows.join('') || none}</tbody></table>`;
      return ok({ max_page: pages, content: this.broken ? table.replaceAll('/problems/', '/tasks/') : table });
    }
    if ((m = /^\/api\/contests\/(\w+)$/.exec(u.pathname))) {
      const time = this.contests[m[1]];
      return time ? ok({ status: 'success', time }) : { ...missing, body: { status: 'error', message: 'No such contest exists.' } };
    }
    if ((m = /^\/api\/contests\/(\w+)\/problems\/(\w+)$/.exec(u.pathname))) {
      // Course projects are only found inside their course.
      if (m[2].startsWith('JAPRO') !== m[1].startsWith('JAPRO')) return missing;
      return ok({
        status: 'success',
        problem_name: m[2] === 'BEAUTY_SUM' ? 'Beauty Sum' : `Problem ${m[2]}`,
        difficulty_rating: m[2].startsWith('JAPRO') ? '-1' : '1402',
        problem_author: 'setter_9',
        user_tags: ['Greedy', 'setter_9', 'start270'],
        computed_tags: ['Algorithms'],
      });
    }
    m = /^\/api\/submission-(details|code)\/(\d+)$/.exec(u.pathname);
    const s = m && this.subs.find((x) => x.id === Number(m[2]));
    if (!s) return missing;
    if (!this.visible(s)) return { status: 403, body: { status: 'error', message: 'Access denied' } };
    if (m[1] === 'code') {
      const language = s.project
        ? { short_name: 'Labs', extension: 'labs', full_name: '' }
        : { short_name: 'C++', extension: 'cpp', full_name: 'C++ 17' };
      return ok({ status: 'success', data: { code: s.project ?? `// chef ${s.id}`, language } });
    }
    return ok({
      status: 'success',
      data: {
        other_details: {
          submissionId: String(s.id),
          problemUrl: s.path,
          submissionDate: s.ts * 1000,
          submissionOwnerHandle: s.owner ?? 'chef',
          languageShortName: 'C++',
          submissionMemory: '6.9M',
          submissionTime: '0.91',
          difficultyRating: s.project ? '-1' : '1402',
        },
        submitResult: { result_code: s.result === 'accepted' ? 'accepted' : 'wrong' },
      },
    });
  }
}
