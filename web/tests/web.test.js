import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { comparison, platformPage, PLATFORMS } from "../platforms.js";
import { checkConfig, fill, sitemap, timeline, withContents } from "../build.js";
import { difficulty, makeJourney, months, perDay, search, streaks, weeks } from "../public/js/journey.js";
import { lastPage, readStats } from "../public/js/stats.js";

const reply = (body, status = 200, headers = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers,
  });
const memory = () => {
  const kept = new Map();
  return {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, v),
  };
};
const github = (url) => {
  if (url.includes("/contributors"))
    return reply([{}], 200, {
      link: '<https://x?per_page=1&page=2>; rel="next", <https://x?per_page=1&page=7>; rel="last"',
    });
  if (url.includes("/releases")) return reply({ message: "Not Found" }, 404);
  return reply({ stargazers_count: 12, forks_count: 3, open_issues_count: 0 });
};
const numbers = {
  stars: 12,
  forks: 3,
  open: 0,
  contributors: 7,
  release: null,
};

test("pages: values, the block that applies, and no silent gaps", () => {
  assert.equal(fill("{{#if a}}yes {{v}}{{else}}no{{/if}}", { a: "x", v: 1 }), "yes 1");
  assert.equal(fill("{{#if a}}yes{{else}}no{{/if}}", { a: "" }), "no");
  assert.throws(() => fill("{{gone}}", {}), /gone/);
});

test("config: store links lead to the stores", () => {
  const good = { siteUrl: "https://a.b", firefoxUrl: "", chromeUrl: "", statsRepo: "a/b" };
  assert.equal(checkConfig(good), good);
  assert.throws(() => checkConfig({ ...good, firefoxUrl: "https://example.com" }), /firefoxUrl/);
  for (const siteUrl of [undefined, "http://a.b", "https://a.b/"]) assert.throws(() => checkConfig({ ...good, siteUrl }), /siteUrl/);
  assert.match(sitemap(good), /<loc>https:\/\/a\.b\/<\/loc>[\s\S]*<loc>https:\/\/a\.b\/privacy<\/loc>/);
  assert.throws(() => checkConfig({ ...good, statsRepo: "https://github.com/a/b" }), /statsRepo/);
});

test("platforms: a page for each, complete, and the same facts in the comparison", () => {
  const table = comparison();
  const known = ["name", "mark", "lead", "needs", "history", "fresh", "details", "contests", "left", "folder", "steps", "asks"];
  for (const [id, p] of Object.entries(PLATFORMS)) {
    for (const key of known) assert.ok(p[key]?.length, `${id} ${key}`);
    const page = platformPage(id);
    assert.ok(p.folder.startsWith(`${id}/`) && page.includes(p.folder));
    assert.ok(page.includes(p.needs) && table.includes(p.needs) && table.includes(`href="/${id}"`));
    for (const other of Object.keys(PLATFORMS)) assert.equal(page.includes(`href="/${other}"`), other !== id);
  }
  assert.match(sitemap({ siteUrl: "https://a.b" }), /a\.b\/cses<\/loc>/);
});

test("stats: asked for once an hour", async () => {
  let asked = 0;
  const store = memory();
  const fetch = async (url) => (asked++, github(url));
  assert.deepEqual(await readStats("a/b", { fetch, store, now: 0 }), numbers);
  assert.deepEqual(await readStats("a/b", { fetch, store, now: 3_599_999 }), numbers);
  assert.equal(asked, 3);
  await readStats("a/b", { fetch, store, now: 3_600_001 });
  assert.equal(asked, 6);
});

test("stats: rate limited or offline shows the last numbers, or nothing", async () => {
  const store = memory();
  const limited = async () => reply({ message: "rate limit" }, 403);
  assert.equal(await readStats("a/b", { fetch: limited, store, now: 0 }), null);
  await readStats("a/b", { fetch: async (u) => github(u), store, now: 0 });
  assert.deepEqual(await readStats("a/b", { fetch: limited, store, now: 9e9 }), numbers);
  assert.deepEqual(
    await readStats("a/b", {
      fetch: () => Promise.reject(new Error("offline")),
      store,
      now: 9e9,
    }),
    numbers,
  );
});

test("stats: works with storage switched off, and in a repo without commits", async () => {
  const off = {
    getItem() {
      throw new Error("off");
    },
    setItem() {
      throw new Error("off");
    },
  };
  const fetch = async (u) => (u.includes("/contributors") ? reply(null, 204) : github(u));
  assert.deepEqual(await readStats("a/b", { fetch, store: off, now: 0 }), {
    ...numbers,
    contributors: null,
  });
  assert.equal(lastPage(null), 0);
});

test("changelog: every entry of the real one is on the page, and an unknown line stops the build", () => {
  const text = readFileSync(new URL("../content/CHANGELOG.md", import.meta.url), "utf8");
  const html = timeline(text);
  assert.equal(html.match(/<li>/g).length, text.match(/^- /gm).length);
  assert.equal(html.match(/class="release"/g).length, text.match(/^## /gm).length);
  assert.throws(() => timeline("## 1.0 (today)\nsomething else entirely"), /something else/);
});

test("privacy: links to the sections leave the text as it is", () => {
  const { body, links } = withContents("<h2>What it reads</h2><p>x</p>");
  assert.equal(body, '<h2 id="what-it-reads">What it reads</h2><p>x</p>');
  assert.match(links, /href="#what-it-reads"/);
});

test("demo: the numbers add up, whatever the day", () => {
  for (const today of ["2026-12-23", "2027-01-01", "2028-02-29"]) {
    const solves = makeJourney(today);
    const count = (p) => solves.filter((s) => s.platform === p).length;
    assert.deepEqual([count(0), count(1), count(2)], [341, 117, 58]);
    assert.equal(new Set(solves.map((s) => s.id)).size, 516);
    assert.ok(solves.every((s) => s.day <= today && s.title));
    assert.deepEqual(streaks(perDay(solves).keys(), today), { current: 12, longest: 28 });
    assert.equal(
      difficulty(solves).reduce((n, [, c]) => n + c, 0),
      341,
    );
    assert.equal(months(solves, today).at(-1).month, today.slice(0, 7));
    assert.equal(weeks(today).flat().filter(Boolean).at(-1), today);
  }
});

test("demo: search by name, number, topic and platform", () => {
  const solves = makeJourney("2026-12-23");
  assert.ok(search(solves, { text: "71a" }).some((s) => s.title === "Way Too Long Words"));
  assert.ok(search(solves, { text: "hard array" }).every((s) => s.level === "Hard"));
  assert.equal(search(solves, { platform: 2 }).length, 58);
  assert.equal(search(solves, { text: "nothing like this" }).length, 0);
});
