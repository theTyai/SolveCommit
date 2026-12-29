import {
  buildMeta,
  bulkMessage,
  commitMessage,
  countSolved,
  entryFromMeta,
  firstReadme,
  folderFor,
  gitBlobSha,
  isoIn,
  metaFolder,
  oldFolderOf,
  readme,
  repoKey,
  solutionName,
  summary,
  withSummary,
} from './format';
import { log } from './log';
import { SyncError } from './state';
import { strings } from './strings';

const t = strings.github;

const API = 'https://api.github.com';
/** Files read at the same time. */
const AT_ONCE = 6;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** GitHub gave up on a request. `slow` tells the sync that a smaller push may get through. */
const tooSlow = () => Object.assign(new SyncError('network', t.slow), { slow: true });

/** Someone else pushed in the meantime, as opposed to a rule or a missing permission stopping the push. */
const branchMoved = (e) => e instanceof HttpError && (e.status === 422 || e.status === 409) && !/protect|rule/i.test(e.message);

export class GitHub {
  branch = '';
  author = null;
  /** { siteUrl } to keep the summary in the repo's README up to date with every push, or null. */
  summary = null;

  /** `auth` is how the person signed in: 'oauth', 'app' or 'token' (see auth.js). It only changes how errors are explained. */
  constructor(fetcher, now, repo, token, auth = 'token') {
    this.fetcher = fetcher;
    this.now = now;
    this.repo = repo;
    this.token = token;
    this.say =
      auth !== 'token'
        ? {
            ended: t.signInEnded,
            cannotWrite: auth === 'app' ? t.appCannotWrite : t.signInCannotWrite,
            cannotSee: auth === 'app' ? t.appCannotWrite : t.signInCannotSee,
          }
        : { ended: t.tokenEnded, cannotWrite: t.cannotWrite, cannotSee: t.cannotSee };
    // With a sign-in only another repo helps. A token may just lack the permission, so a new one is the way out.
    this.readOnly = auth === 'token' ? 'github-auth' : 'repo';
  }

  /** Who the token belongs to: { login, name, avatar }. */
  async me() {
    const user = await this.call('GET', '/user');
    return { login: user.login, name: user.name || user.login, avatar: user.avatar_url ?? '' };
  }

  async call(method, path, body) {
    let res;
    try {
      res = await this.fetcher(API + path, {
        method,
        cache: 'no-store',
        headers: {
          authorization: `Bearer ${this.token}`,
          accept: 'application/vnd.github+json',
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(25_000),
      });
    } catch (e) {
      if (e?.name === 'TimeoutError') throw tooSlow();
      throw new SyncError('network', strings.errors.unreachable('GitHub'));
    }
    if (res.ok) return res.json();

    const message = (await res.json().catch(() => null))?.message ?? '';
    if (res.status === 401) {
      throw new SyncError('github-auth', this.say.ended);
    }
    const wait = Number(res.headers.get('retry-after'));
    const reset = res.headers.get('x-ratelimit-remaining') === '0' ? Number(res.headers.get('x-ratelimit-reset')) : 0;
    if (res.status === 429 || (res.status === 403 && (wait || reset || /rate limit/i.test(message)))) {
      throw new SyncError('rate', strings.errors.slowDown('GitHub'), wait ? this.now() + wait : reset || this.now() + 120);
    }
    if (res.status === 403) {
      throw new SyncError(this.readOnly, this.say.cannotWrite(this.repo));
    }
    if (/timed out/i.test(message)) throw tooSlow();
    if (res.status >= 500) throw Object.assign(new SyncError('network', strings.errors.http('GitHub', res.status)), { slow: true });
    throw new HttpError(res.status, message);
  }

  /** Confirms the repo exists and the token can push to it. */
  async connect() {
    if (this.branch) return;
    let repo;
    try {
      repo = await this.call('GET', `/repos/${this.repo}`);
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) {
        throw new SyncError('repo', this.say.cannotSee(this.repo));
      }
      throw e;
    }
    if (repo.permissions && !repo.permissions.push) {
      throw new SyncError(this.readOnly, this.say.cannotWrite(this.repo));
    }
    if (repo.archived) throw new SyncError('repo', t.archived(this.repo));
    // GitHub forwards the old name of a renamed repo. From here on the current one is used.
    this.repo = repo.full_name ?? this.repo;
    const user = await this.call('GET', '/user');
    // This address links commits to the account without exposing a real email.
    this.author = { name: user.name || user.login, email: `${user.id}+${user.login}@users.noreply.github.com` };
    this.branch = repo.default_branch;
  }

  /** Proves the token can write. Stores one loose blob that no branch points at, so nothing shows up in the repo. */
  async checkWrite() {
    await this.connect();
    await this.head();
    try {
      await this.call('POST', `/repos/${this.repo}/git/blobs`, { content: 'SolveCommit access check', encoding: 'utf-8' });
    } catch (e) {
      if (e instanceof HttpError) {
        throw new SyncError(this.readOnly, this.say.cannotWrite(this.repo));
      }
      throw e;
    }
  }

  async head() {
    try {
      const ref = await this.call('GET', `/repos/${this.repo}/git/ref/heads/${this.branch}`);
      const commit = await this.call('GET', `/repos/${this.repo}/git/commits/${ref.object.sha}`);
      return { commit: commit.sha, tree: commit.tree.sha };
    } catch (e) {
      if (e instanceof HttpError && (e.status === 404 || e.status === 409)) {
        throw new SyncError('empty', t.empty(this.repo));
      }
      throw e;
    }
  }

  async tree(sha) {
    const listing = await this.call('GET', `/repos/${this.repo}/git/trees/${sha}?recursive=1`);
    if (listing.truncated) throw new SyncError('other', t.tooManyFiles(this.repo));
    return listing.tree.filter((f) => f.type === 'blob').map((f) => ({ path: f.path, sha: f.sha }));
  }

  async blob(sha) {
    const b = await this.call('GET', `/repos/${this.repo}/git/blobs/${sha}`);
    const bytes = Uint8Array.from(atob(String(b.content).replace(/\s/g, '')), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  /**
   * What the repo holds of one platform, by problem slug. The repo itself is the record, so it can't drift.
   * Only meta.json files that changed since last time are downloaded.
   */
  async index(cache, site = 'leetcode') {
    await this.connect();
    const { tree } = await this.head();
    const repo = {};
    const next = {};
    const metas = (await this.tree(tree)).filter((f) => f.path.startsWith(`${site}/`) && metaFolder(f.path));
    const unread = metas.filter((f) => !cache[f.sha]);
    const fresh = {};
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        for (let f; (f = unread.pop());) fresh[f.sha] = entryFromMeta(await this.blob(f.sha));
      }),
    );
    for (const f of metas) {
      const folder = metaFolder(f.path);
      const entry = cache[f.sha] ?? fresh[f.sha];
      // A meta.json that can't be read counts as missing, so the problem is pushed again and the file fixed.
      if (!entry) continue;
      next[f.sha] = entry;
      const have = repo[entry.slug];
      if (!have || entry.ts > have.ts) repo[entry.slug] = { folder, id: entry.id, ts: entry.ts };
    }
    return { repo, cache: next };
  }

  /**
   * One commit with these solves, dated when the latest of them was solved. The folder keeps only the latest accepted
   * solution. A file that is already there with the same content is left out, and with nothing left there is no commit.
   */
  async push(solves, timeZone) {
    await this.connect();
    for (let attempt = 0; ; attempt++) {
      const head = await this.head();
      // path -> blob sha, kept up to date as the batch builds on itself
      const files = new Map((await this.tree(head.tree)).map((f) => [f.path, f.sha]));
      const metas = new Map();
      const result = { pushed: [], failed: [], metas: {} };
      const changes = [];
      const changed = [];

      for (const s of solves) {
        const q = s.question;
        const folder = folderFor(q);
        // The same problem under another folder name, e.g. saved with a wrong number. It moves here.
        const others = [...new Set([...files.keys()].map((p) => oldFolderOf(p, q, folder)).filter(Boolean))];
        let old;
        try {
          old = metas.has(folder) ? metas.get(folder) : await this.readMeta([folder, ...others], files);
        } catch (e) {
          if (e instanceof SyncError) throw e;
          result.failed.push({ id: s.id, message: e.message });
          continue;
        }
        // An older submission never replaces a newer one that is already there.
        if (old?.latest && typeof old.latest.id === 'number' && old.latest.id > s.id) {
          result.pushed.push(s);
          continue;
        }
        const meta = buildMeta(old, s);
        metas.set(folder, meta);
        const name = solutionName(s.lang);
        const put = (path, content) => ({ path, mode: '100644', type: 'blob', content });
        const drop = (path) => ({ path, mode: '100644', type: 'blob', sha: null });
        const metaText = JSON.stringify(meta, null, 2) + '\n';
        const wanted = [put(`${folder}/${name}`, s.code.endsWith('\n') ? s.code : s.code + '\n'), put(`${folder}/meta.json`, metaText)];
        if (!files.has(`${folder}/README.md`)) wanted.push(put(`${folder}/README.md`, readme(q)));
        const gone = [];
        for (const p of files.keys()) {
          const inFolder = p.startsWith(`${folder}/`) && /^solution\.[^/]+$/.test(p.slice(folder.length + 1)) && p !== `${folder}/${name}`;
          const elsewhere = others.some((o) => p.startsWith(`${o}/`));
          if (inFolder || elsewhere) gone.push(p);
        }
        const own = gone.map(drop);
        for (const f of wanted) if (files.get(f.path) !== (await gitBlobSha(f.content))) own.push(f);
        gone.forEach((p) => files.delete(p));
        for (const p of [`${folder}/${name}`, `${folder}/meta.json`, `${folder}/README.md`]) files.set(p, files.get(p) ?? '');
        if (own.length) {
          changes.push(...own);
          changed.push(s);
        }
        result.pushed.push(s);
        result.metas[await gitBlobSha(metaText)] = { slug: repoKey(q), id: s.id, ts: s.ts };
      }

      if (!changes.length) return result;
      if (this.summary) changes.push(...(await this.readmeChange(files, true)));
      const latest = changed.reduce((a, b) => (b.ts > a.ts ? b : a));
      const message = changed.length > 1 ? bulkMessage(changed) : commitMessage(latest);
      const { commit } = await this.commit(head.tree, head.commit, changes, message, isoIn(latest.ts, timeZone));
      if (await this.moveTo(commit, attempt)) return result;
    }
  }

  /** One commit with the changes that `plan` picks, given the files that are there (path -> blob sha). None: no commit. */
  async update(plan, message) {
    await this.connect();
    for (let attempt = 0; ; attempt++) {
      const head = await this.head();
      const changes = await plan(new Map((await this.tree(head.tree)).map((f) => [f.path, f.sha])));
      if (!changes.length) return;
      const { commit } = await this.commit(head.tree, head.commit, changes, message, new Date(this.now() * 1000).toISOString());
      if (await this.moveTo(commit, attempt)) return;
    }
  }

  /** The change that brings the README's summary up to date, or takes it out. None when it already says so. */
  async readmeChange(files, on) {
    const path = [...files.keys()].find((p) => /^readme\.md$/i.test(p)) ?? 'README.md';
    const old = files.get(path) ? await this.blob(files.get(path)) : '';
    if (!old && !on) return [];
    const text = withSummary(
      old || firstReadme(this.repo.split('/')[1]),
      on ? summary(countSolved(files.keys()), this.summary?.siteUrl) : '',
    );
    return text === old ? [] : [{ path, mode: '100644', type: 'blob', content: text }];
  }

  /** Puts the summary into the README, or takes it out, in a commit of its own. */
  async setSummary(on, siteUrl = '') {
    this.summary = { siteUrl };
    await this.update((files) => this.readmeChange(files, on), t.summaryCommit);
  }

  /** Moves the branch to a new commit. False when someone else pushed in the meantime: start again on top of theirs. */
  async moveTo(commit, attempt) {
    try {
      await this.call('PATCH', `/repos/${this.repo}/git/refs/heads/${this.branch}`, { sha: commit, force: false });
      return true;
    } catch (e) {
      if (branchMoved(e) && attempt < 4) return false;
      if (e instanceof HttpError) throw new SyncError('other', t.refused(e.message));
      throw e;
    }
  }

  /** A README, for a repo that has no commit yet. */
  async firstCommit() {
    const name = this.repo.split('/')[1];
    await this.call('PUT', `/repos/${this.repo}/contents/README.md`, { message: 'Add README', content: btoa(firstReadme(name)) });
  }

  async commit(...args) {
    try {
      return await this.writeCommit(...args);
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      log('GitHub refused a commit:', e.status, e.message);
      throw new SyncError('other', t.commitFailed(e.status));
    }
  }

  async writeCommit(base, parent, changes, message, date) {
    const newTree = await this.call('POST', `/repos/${this.repo}/git/trees`, { base_tree: base, tree: changes });
    const who = { ...this.author, date };
    const newCommit = await this.call('POST', `/repos/${this.repo}/git/commits`, {
      message,
      tree: newTree.sha,
      parents: [parent],
      author: who,
      committer: who,
    });
    return { tree: newTree.sha, commit: newCommit.sha };
  }

  /** The first readable meta.json among these folders. Files written earlier in this batch aren't on GitHub yet, so they're skipped. */
  async readMeta(folders, files) {
    for (const folder of folders) {
      const sha = files.get(`${folder}/meta.json`);
      if (!sha) continue;
      try {
        const meta = JSON.parse(await this.blob(sha));
        if (meta && typeof meta === 'object' && !Array.isArray(meta)) return meta;
      } catch (e) {
        if (e instanceof SyncError) throw e;
      }
      // Not valid JSON: it gets replaced with a good one.
    }
    return null;
  }
}
