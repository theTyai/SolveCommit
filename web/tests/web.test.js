import assert from "node:assert/strict";
import { test } from "node:test";
import { checkConfig, fill } from "../build.js";
import { lastPage, readStats } from "../public/stats.js";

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
  assert.equal(
    fill("{{#if a}}yes {{v}}{{else}}no{{/if}}", { a: "x", v: 1 }),
    "yes 1",
  );
  assert.equal(fill("{{#if a}}yes{{else}}no{{/if}}", { a: "" }), "no");
  assert.throws(() => fill("{{gone}}", {}), /gone/);
});

test("config: store links lead to the stores", () => {
  const good = { firefoxUrl: "", chromeUrl: "", statsRepo: "a/b" };
  assert.equal(checkConfig(good), good);
  assert.throws(
    () => checkConfig({ ...good, firefoxUrl: "https://example.com" }),
    /firefoxUrl/,
  );
  assert.throws(
    () => checkConfig({ ...good, statsRepo: "https://github.com/a/b" }),
    /statsRepo/,
  );
});

test("stats: asked for once an hour", async () => {
  let asked = 0;
  const store = memory();
  const fetch = async (url) => (asked++, github(url));
  assert.deepEqual(await readStats("a/b", { fetch, store, now: 0 }), numbers);
  assert.deepEqual(
    await readStats("a/b", { fetch, store, now: 3_599_999 }),
    numbers,
  );
  assert.equal(asked, 3);
  await readStats("a/b", { fetch, store, now: 3_600_001 });
  assert.equal(asked, 6);
});

test("stats: rate limited or offline shows the last numbers, or nothing", async () => {
  const store = memory();
  const limited = async () => reply({ message: "rate limit" }, 403);
  assert.equal(await readStats("a/b", { fetch: limited, store, now: 0 }), null);
  await readStats("a/b", { fetch: async (u) => github(u), store, now: 0 });
  assert.deepEqual(
    await readStats("a/b", { fetch: limited, store, now: 9e9 }),
    numbers,
  );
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
  const fetch = async (u) =>
    u.includes("/contributors") ? reply(null, 204) : github(u);
  assert.deepEqual(await readStats("a/b", { fetch, store: off, now: 0 }), {
    ...numbers,
    contributors: null,
  });
  assert.equal(lastPage(null), 0);
});
