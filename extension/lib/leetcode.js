/**
 * Every call to LeetCode lives in this file. The endpoint is the one their own
 * site uses. It is not a public API, so if LeetCode changes it, fix it here.
 */
import { SyncError } from './state';
import { strings } from './strings';

const URL_GRAPHQL = 'https://leetcode.com/graphql/';

const Q_ME = `query { userStatus { isSignedIn username } }`;
const Q_HISTORY = `query ($offset: Int!, $limit: Int!, $slug: String) {
  submissionList(offset: $offset, limit: $limit, questionSlug: $slug) {
    hasNext
    submissions { id timestamp statusDisplay isPending title titleSlug }
  }
}`;
const Q_QUESTION = `query ($slug: String!) {
  question(titleSlug: $slug) { questionFrontendId title titleSlug difficulty acRate topicTags { name slug } }
}`;
const Q_DETAILS = `query ($id: Int!) {
  submissionDetails(submissionId: $id) {
    code timestamp runtime runtimeDisplay runtimePercentile memory memoryDisplay memoryPercentile
    lang { name verboseName }
  }
}`;

export class LeetCode {
  constructor(fetcher, now) {
    this.fetcher = fetcher;
    this.now = now;
  }

  async query(query, variables = {}) {
    let res;
    try {
      res = await this.fetcher(URL_GRAPHQL, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(25_000),
      });
    } catch {
      throw new SyncError('network', strings.errors.unreachable('LeetCode'));
    }
    if (res.status === 429 || res.status === 403) {
      throw new SyncError('rate', strings.errors.slowDown('LeetCode'), this.now() + 120);
    }
    if (!res.ok) throw new SyncError('network', strings.errors.http('LeetCode', res.status));
    const body = await res.json().catch(() => null);
    if (!body?.data) {
      const why = body?.errors?.[0]?.message;
      throw new SyncError('other', strings.leetcode.unreadable(why));
    }
    return body.data;
  }

  /** Signed-in username, or null. */
  async me() {
    const { userStatus } = await this.query(Q_ME);
    return userStatus?.isSignedIn ? userStatus.username : null;
  }

  async history(offset, limit = 20) {
    const { submissionList } = await this.query(Q_HISTORY, { offset, limit });
    if (!Array.isArray(submissionList?.submissions)) {
      throw new SyncError('other', strings.leetcode.noHistory);
    }
    return {
      hasNext: Boolean(submissionList.hasNext),
      items: submissionList.submissions.map((s) => ({
        id: Number(s.id),
        ts: Number(s.timestamp),
        slug: s.titleSlug,
        title: s.title,
        accepted: s.statusDisplay === 'Accepted',
        // LeetCode sends the text "Not Pending" once judging is over.
        pending: Boolean(s.isPending && s.isPending !== 'Not Pending'),
      })),
    };
  }

  async question(slug) {
    const { question: q } = await this.query(Q_QUESTION, { slug });
    if (!q) throw new Error(strings.leetcode.noDetails(slug));
    return {
      id: Number(q.questionFrontendId),
      slug: q.titleSlug,
      title: q.title,
      difficulty: q.difficulty,
      topics: q.topicTags ?? [],
      acceptance: typeof q.acRate === 'number' ? Math.round(q.acRate * 10) / 10 : null,
    };
  }

  async solve(id, question, history = []) {
    const { submissionDetails: d } = await this.query(Q_DETAILS, { id });
    if (!d || typeof d.code !== 'string') throw new Error(strings.leetcode.noCode);
    const num = (x) => (typeof x === 'number' ? x : null);
    return {
      id,
      ts: Number(d.timestamp),
      code: d.code,
      lang: d.lang?.name ?? 'unknown',
      langName: d.lang?.verboseName ?? 'Unknown language',
      runtime: d.runtimeDisplay ?? null,
      runtimeMs: num(d.runtime),
      runtimeBeats: num(d.runtimePercentile),
      memory: d.memoryDisplay ?? null,
      memoryBytes: num(d.memory),
      memoryBeats: num(d.memoryPercentile),
      question,
      history: history.some((h) => h.id === id) ? history : [...history, { id, ts: Number(d.timestamp) }],
    };
  }
}
