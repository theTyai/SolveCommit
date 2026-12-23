/** A stand-in for LeetCode and GitHub. GitHub's side stores real trees and commits, so tests can check what ends up in the repo. */
import { createHash } from 'node:crypto';
import { SITE_TEMPLATE } from '../lib/config';

const QUESTIONS = {
  'two-sum': [1, 'Two Sum', 'Easy'],
  'min-cost-climbing-stairs': [746, 'Min Cost Climbing Stairs', 'Easy'],
  'house-robber': [198, 'House Robber', 'Medium'],
  'valid-arrangement-of-pairs': [2097, 'Valid Arrangement of Pairs', 'Hard'],
  'duplicate-emails': [182, 'Duplicate Emails', 'Easy'],
};
/** problem-7 and so on, for tests that need many different problems. */
const question = (slug) => {
  const n = /^problem-(\d+)$/.exec(slug)?.[1];
  return QUESTIONS[slug] ?? (n ? [5000 + Number(n), `Problem ${n}`, 'Easy'] : undefined);
};
const LANGS = { cpp: 'C++', postgresql: 'PostgreSQL', zig: 'Zig', python3: 'Python3' };

export class World {
  user = 'grinder';
  subs = [];
  token = 'github_pat_good';
  canWrite = true;
  /** The public repo the site is copied from, at the pinned commit: path -> text. */
  template = {
    'site/package.json': '{ "name": "grindstuck-site" }\n',
    'site/src/App.jsx': 'export const App = () => "GrindStuck Ünïcode ✓";\n',
    'site/vercel.json': '{}\n',
    'site/dist/old.js': 'built',
    'leetcode/0001-two-sum/meta.json': '{ "private": "not yours" }',
    LICENSE: 'MIT License\n',
  };
  /** The one repo that exists. */
  repo = 'theTyai/GrindStuck';
  empty = false;
  /** Device flow: the answers to give, in order, while the person hasn't approved. The last one repeats. */
  device = { answers: [], asked: 0, clientId: null, scope: null };
  requireLeetCodeOrigin = false;
  blobs = new Map();
  trees = new Map();
  commits = new Map();
  main = '';
  log = [];
  /** How many times a solution's code was read from LeetCode. */
  leetDetails = 0;
  /** Return a reply to override the normal one. Throw to drop the connection. */
  intercept = () => {};

  constructor() {
    const tree = this.addTree(
      new Map([
        ['README.md', this.addBlob('# GrindStuck\n')],
        ['0747-min-cost-climbing-stairs/README.md', this.addBlob('old')],
      ]),
    );
    this.main = this.addCommit({ message: 'Initial commit', tree, parents: [], author: { date: '2026-12-04T00:00:00Z' } });
  }
  sha = (x) => createHash('sha1').update(x).digest('hex');
  addBlob(c) {
    const b = Buffer.from(c);
    const s = createHash('sha1')
      .update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b]))
      .digest('hex');
    this.blobs.set(s, c);
    return s;
  }
  addTree(t) {
    const s = this.sha('t' + JSON.stringify([...t].sort()));
    this.trees.set(s, t);
    return s;
  }
  addCommit(c) {
    const s = this.sha('c' + JSON.stringify(c));
    this.commits.set(s, { sha: s, ...c });
    return s;
  }

  files() {
    return Object.fromEntries([...this.trees.get(this.commits.get(this.main).tree)].map(([p, b]) => [p, this.blobs.get(b)]));
  }
  history() {
    const out = [];
    for (let c = this.commits.get(this.main); c; c = this.commits.get(c.parents[0])) out.push(c);
    return out.reverse();
  }
  /** The latest submission id saved for each problem, read from meta.json. */
  saved() {
    const out = {};
    for (const [p, c] of Object.entries(this.files())) {
      if (!p.endsWith('/meta.json')) continue;
      try {
        const m = JSON.parse(c);
        out[m.slug] = m.latest.id;
      } catch {
        /* broken on purpose */
      }
    }
    return out;
  }
  /** Someone else pushes to the same branch. */
  outsideCommit(path = 'notes.txt', text = 'hi') {
    const t = new Map(this.trees.get(this.commits.get(this.main).tree));
    t.set(path, this.addBlob(text));
    this.main = this.addCommit({
      message: 'outside',
      tree: this.addTree(t),
      parents: [this.main],
      author: { date: String(this.commits.size) },
    });
  }

  handle(method, url, headers, body) {
    const u = new URL(url);
    this.log.push(`${method} ${u.host}${u.pathname}`);
    const special = this.intercept(method, url, body);
    if (special) return special;
    if (u.host === 'github.com') return this.login(u, body);
    return u.host === 'leetcode.com' ? this.leetcode(headers, body) : this.github(method, u, headers, body);
  }

  leetcode(headers, { query, variables: v }) {
    if (this.requireLeetCodeOrigin && headers.origin !== 'https://leetcode.com') return { status: 403, body: 'CSRF' };
    const data = (d) => ({ status: 200, body: { data: d } });
    if (query.includes('userStatus')) return data({ userStatus: { isSignedIn: !!this.user, username: this.user ?? '' } });
    if (query.includes('submissionList')) {
      if (!this.user) return data({ submissionList: { hasNext: null, submissions: null } });
      const all = [...this.subs].sort((a, b) => b.id - a.id);
      return data({
        submissionList: {
          hasNext: v.offset + v.limit < all.length,
          submissions: all.slice(v.offset, v.offset + v.limit).map((s) => ({
            id: String(s.id),
            timestamp: String(s.ts),
            statusDisplay: s.status,
            isPending: s.pending ? 'Pending' : 'Not Pending',
            title: question(s.slug)[1],
            titleSlug: s.slug,
          })),
        },
      });
    }
    if (query.includes('submissionDetails')) {
      this.leetDetails++;
      const s = this.subs.find((x) => x.id === v.id);
      if (!this.user || !s || s.broken) return data({ submissionDetails: null });
      const lang = s.lang ?? 'cpp';
      return data({
        submissionDetails: {
          code: s.code ?? `// solution ${s.id}\nint main() {}`,
          timestamp: s.ts,
          runtime: 3,
          runtimeDisplay: '3 ms',
          runtimePercentile: 71.2345,
          memory: 17700000,
          memoryDisplay: '17.7 MB',
          memoryPercentile: lang === 'postgresql' ? null : 40.33,
          lang: { name: lang, verboseName: LANGS[lang] },
        },
      });
    }
    const q = question(v.slug);
    return data({
      question: q
        ? {
            questionFrontendId: String(q[0]),
            title: q[1],
            titleSlug: v.slug,
            difficulty: q[2],
            acRate: 68.99,
            topicTags: [{ name: 'Array', slug: 'array' }],
          }
        : null,
    });
  }

  /** GitHub's OAuth device flow. */
  login(u, body) {
    const p = new URLSearchParams(body);
    if (u.pathname === '/login/device/code') {
      Object.assign(this.device, { clientId: p.get('client_id'), scope: p.get('scope') });
      return {
        status: 200,
        body: {
          device_code: 'dev',
          user_code: 'WDJB-MJHT',
          verification_uri: 'https://github.com/login/device',
          expires_in: 900,
          interval: 5,
        },
      };
    }
    if (u.pathname === '/login/oauth/access_token') {
      this.device.asked++;
      const { answers } = this.device;
      const answer =
        answers.length > 1 ? answers.shift() : (answers[0] ?? { access_token: this.token, token_type: 'bearer', scope: 'public_repo' });
      return { status: 200, body: answer };
    }
    return { status: 404, body: { error: 'Not Found' } };
  }

  siteTemplate(path) {
    const git = `/repos/${SITE_TEMPLATE.repo}/git`;
    const list = (tree) => ({ status: 200, body: { truncated: false, tree } });
    const blob = ([p, text]) => ({ path: p, type: 'blob', sha: this.addBlob(text) });
    if (path === `${git}/commits/${SITE_TEMPLATE.commit}`) return { status: 200, body: { tree: { sha: 'pinned' } } };
    if (path === `${git}/trees/pinned`)
      return list([
        { path: 'site', type: 'tree', sha: 'pinnedsite' },
        { path: 'leetcode', type: 'tree', sha: 'x' },
        blob(['LICENSE', this.template.LICENSE]),
      ]);
    if (path === `${git}/trees/pinnedsite`)
      return list(
        Object.entries(this.template)
          .filter(([p]) => p.startsWith('site/'))
          .map(([p, text]) => blob([p.slice(5), text])),
      );
    const sha = path.startsWith(`${git}/blobs/`) && path.split('/').pop();
    if (!sha || !this.blobs.has(sha)) return null;
    return { status: 200, body: { encoding: 'base64', content: Buffer.from(this.blobs.get(sha)).toString('base64') } };
  }

  github(method, u, headers, body) {
    const ok = (b, status = 200) => ({ status, body: b });
    const no = (status, message) => ({ status, body: { message } });
    if (headers.authorization !== `Bearer ${this.token}`) return no(401, 'Bad credentials');
    if (u.pathname === '/user') return ok({ id: 42, login: 'theTyai', name: null });
    if (u.pathname === '/user/repos') {
      return ok([
        { full_name: this.repo, permissions: { push: true } },
        { full_name: 'someone/readonly', permissions: { push: false } },
        { full_name: 'theTyai/old', permissions: { push: true }, archived: true },
      ]);
    }
    const pinned = this.siteTemplate(u.pathname);
    if (pinned) return pinned;
    const path = u.pathname.replace(`/repos/${this.repo}`, '');
    if (path === u.pathname) return no(404, 'Not Found');
    if (method !== 'GET' && !this.canWrite) return no(403, 'Resource not accessible by personal access token');
    if (path === '') return ok({ default_branch: 'main', permissions: { push: true } });
    if (path === '/contents/README.md' && method === 'PUT') {
      this.empty = false;
      return ok({}, 201);
    }
    if (path === '/git/ref/heads/main') {
      return this.empty ? no(409, 'Git Repository is empty.') : ok({ object: { sha: this.main } });
    }
    if (path === '/git/blobs') return ok({ sha: this.addBlob(body.content) }, 201);
    let m;
    if (method === 'GET' && (m = /^\/git\/commits\/(\w+)$/.exec(path))) {
      const c = this.commits.get(m[1]);
      return ok({ sha: c.sha, tree: { sha: c.tree } });
    }
    if (method === 'GET' && (m = /^\/git\/trees\/(\w+)$/.exec(path)))
      return ok({ truncated: false, tree: [...this.trees.get(m[1])].map(([p, sha]) => ({ path: p, type: 'blob', sha })) });
    if (method === 'GET' && (m = /^\/git\/blobs\/(\w+)$/.exec(path))) {
      const c = this.blobs.get(m[1]);
      if (c === undefined) return no(404, 'Not Found');
      return ok({
        encoding: 'base64',
        content: Buffer.from(c)
          .toString('base64')
          .replace(/(.{60})/g, '$1\n'),
      });
    }
    if (method === 'POST' && path === '/git/trees') {
      const t = new Map(this.trees.get(body.base_tree));
      for (const f of body.tree) {
        if (f.sha === null) t.delete(f.path);
        else t.set(f.path, this.addBlob(f.content));
      }
      return ok({ sha: this.addTree(t) }, 201);
    }
    if (method === 'POST' && path === '/git/commits') return ok({ sha: this.addCommit(body) }, 201);
    if (method === 'PATCH' && path === '/git/refs/heads/main') {
      let c = this.commits.get(body.sha);
      while (c && c.sha !== this.main) c = this.commits.get(c.parents[0]);
      if (!c) return no(422, 'Update is not a fast forward');
      this.main = body.sha;
      return ok({});
    }
    return no(404, `mock has no ${method} ${path}`);
  }

  fetch = async (input, init) => {
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const text = init?.body ? String(init.body) : undefined;
    const r = this.handle(
      init?.method ?? 'GET',
      String(input),
      headers,
      text && headers['content-type']?.includes('form') ? text : text && JSON.parse(text),
    );
    const body = r.status === 204 ? null : typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    return new Response(body, { status: r.status, headers: r.headers });
  };
}
