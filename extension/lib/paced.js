/** Requests to a site that has no API for this, at a pace it is fine with, and with patience when it asks for more time. */
import { SyncError } from './state';
import { strings } from './strings';

/** Waits after a "slow down" answer before asking again, in seconds. A little randomness keeps retries apart. */
const BACKOFF = [10, 30, 90];
/** Waits after an outage or a dropped connection. Most are over in seconds. */
const OUTAGE = [3, 10];
/** A page that checks for a person instead of answering. We never try to get past one: the person opens the site. */
const CHECK = /just a moment|challenge-platform|captcha|verify you are human/i;

export class Paced {
  last = 0;

  /** `person` is what to say when the site checks for one. */
  constructor({ name, gap, fetcher, now, sleep, person = strings.errors.person(name) }) {
    Object.assign(this, { name, gap, fetcher, now, sleep, person });
  }

  /** One request with the browser's sign-in on that site. Returns the answer, whatever it says, except "slow down" and outages. */
  async ask(url, init = {}, attempt = 0) {
    const wait = this.last + this.gap - Date.now();
    if (wait > 0) await this.sleep(wait);
    this.last = Date.now();
    const again = async () => {
      await this.sleep(OUTAGE[attempt] * 1000);
      return this.ask(url, init, attempt + 1);
    };
    let res;
    try {
      res = await this.fetcher(url, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(25_000), ...init });
    } catch {
      if (attempt < OUTAGE.length) return again();
      throw new SyncError('network', strings.errors.unreachable(this.name));
    }
    if (res.status === 429) {
      const asked = Number(res.headers.get('retry-after')) || 0;
      if (attempt >= BACKOFF.length) throw new SyncError('rate', strings.errors.slowDown(this.name), this.now() + Math.max(asked, 600));
      await this.sleep(Math.max(asked, BACKOFF[attempt]) * (1 + Math.random() * 0.3) * 1000);
      return this.ask(url, init, attempt + 1);
    }
    if (res.status === 403 || res.status === 503) {
      const page = /html/.test(res.headers.get('content-type') ?? '') ? await res.clone().text() : '';
      if (CHECK.test(page)) throw new SyncError('blocked', this.person);
    }
    if (res.status >= 500 && attempt < OUTAGE.length) return again();
    if (res.status >= 500) throw new SyncError('network', strings.errors.http(this.name, res.status));
    return res;
  }
}

const NAMED = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ' };
/** "a &lt; b" -> "a < b". The background has no page to do it with. */
export const unescapeHtml = (text) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (NAMED[name.toLowerCase()] ?? all),
  );

/** The words of a piece of a page, without its tags. */
export const textOf = (html) =>
  unescapeHtml(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
