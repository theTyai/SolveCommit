/** A stand-in for LeetCode and GitHub. GitHub's side stores real trees and commits, so tests can check what ends up in the repo. */
import { createHash } from 'node:crypto';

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
  /** The one repo that exists. */
  repo = 'theTyai/GrindStuck';
  empty = false;
  isPrivate = false;
  /** Whether the sign-in may make repos. */
  canCreate = true;
  /** What GitHub says about the last deployment: a status such as 'success', or null for none. */
  deployed = null;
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

  card() {
    return {
      full_name: this.repo,
      name: this.repo.split('/')[1],
      owner: { login: this.repo.split('/')[0] },
      private: this.isPrivate,
      default_branch: 'main',
      description: 'My solutions',
      pushed_at: '2026-12-26T00:00:00Z',
      permissions: { push: true },
    };
  }

  github(method, u, headers, body) {
    const ok = (b, status = 200) => ({ status, body: b });
    const no = (status, message) => ({ status, body: { message } });
    if (headers.authorization !== `Bearer ${this.token}`) return no(401, 'Bad credentials');
    if (u.pathname === '/user')
      return ok({ id: 42, login: 'theTyai', name: null, avatar_url: 'https://avatars.githubusercontent.com/u/42?v=4' });
    if (u.pathname === '/user/repos' && method === 'POST') {
      if (!this.canCreate) return no(403, 'Resource not accessible by integration');
      if (`theTyai/${body.name}` === this.repo) return no(422, 'Repository creation failed.');
      // The old repo's commits stay reachable, under its own name.
      this.kept = { repo: this.repo, main: this.main };
      this.repo = `theTyai/${body.name}`;
      this.isPrivate = body.private;
      const tree = this.addTree(new Map([['README.md', this.addBlob(`# ${body.name}\n`)]]));
      this.main = this.addCommit({ message: 'Initial commit', tree, parents: [], author: { date: '2026-12-27T00:00:00Z' } });
      return ok(this.card(), 201);
    }
    if (u.pathname === '/user/repos') {
      return ok([
        { full_name: 'someone/readonly', permissions: { push: false } },
        { full_name: 'theTyai/old', permissions: { push: true }, archived: true },
        { full_name: 'theTyai/notes', permissions: { push: true }, pushed_at: '2025-01-01T00:00:00Z' },
        this.card(),
      ]);
    }
    if (u.pathname === '/user/installations') return ok({ installations: [{ id: 9 }] });
    if (u.pathname === '/user/installations/9/repositories') return ok({ repositories: [this.card()] });
    const path = u.pathname.replace(`/repos/${this.repo}`, '');
    if (path === u.pathname) return no(404, 'Not Found');
    if (method !== 'GET' && !this.canWrite) return no(403, 'Resource not accessible by personal access token');
    if (path === '') return ok({ ...this.card(), permissions: { push: true } });
    if (path === '/deployments') return ok(this.deployed ? [{ id: 5, created_at: '2026-12-27T00:00:00Z' }] : []);
    if (path === '/deployments/5/statuses') return ok([{ state: this.deployed, created_at: '2026-12-27T00:01:00Z' }]);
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
