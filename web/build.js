/**
 * Builds the website into dist/. Vercel runs this, and it needs nothing outside this folder:
 * `npm run refresh` copies the changelog, the privacy policy and the version from ../extension into content/.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import { mark } from "./marks.js";
import { comparison, platformPage, PLATFORMS } from "./platforms.js";

/** The pages: title, description, and the script each one needs besides site.js. */
const PAGES = {
  index: {
    title: "SolveCommit: your coding solutions, on your GitHub",
    about:
      "Saves your accepted LeetCode, Codeforces, CodeChef, CSES and GeeksforGeeks solutions to your own GitHub repo, and turns them into a portfolio.",
    script: "home",
  },
  guide: {
    title: "Setup guide · SolveCommit",
    about: "Continue with GitHub, choose a repository, import your history and deploy your portfolio.",
    script: "guide",
  },
  faq: {
    title: "Questions · SolveCommit",
    about: "Answers about installing SolveCommit, GitHub, syncing, platforms and privacy.",
    script: "faq",
  },
  platforms: {
    title: "Platforms compared · SolveCommit",
    about: "What SolveCommit saves from LeetCode, Codeforces, CodeChef, CSES and GeeksforGeeks, and what each one needs.",
  },
  ...Object.fromEntries(
    Object.entries(PLATFORMS).map(([id, { name, lead }]) => [
      id,
      { title: `Save ${name} solutions to GitHub · SolveCommit`, about: lead, platform: true },
    ]),
  ),
  installed: { title: "Access given · SolveCommit", about: "SolveCommit can use the repositories you picked.", hidden: true },
  changelog: { title: "Changelog · SolveCommit", about: "What changed in each version of SolveCommit." },
  privacy: { title: "Privacy policy · SolveCommit", about: "What SolveCommit reads, where it goes and what is stored.", script: "toc" },
};

/** Keeps {{#if name}}…{{else}}…{{/if}} blocks that apply, then puts the values in. A missing value stops the build. */
export function fill(html, values) {
  const known = (key) => {
    if (!(key in values)) throw new Error(`site: nothing to put in {{${key}}}`);
    return values[key];
  };
  return html
    .replace(/\{\{#if (\w+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g, (_, key, yes, no = "") => (known(key) ? yes : no))
    .replace(/\{\{(\w+)\}\}/g, (_, key) => known(key));
}

const STORES = { firefoxUrl: "https://addons.mozilla.org/", chromeUrl: "https://chromewebstore.google.com/" };

/** config.json, checked: a store link has to lead to that store. */
export function checkConfig(config) {
  for (const [key, start] of Object.entries(STORES))
    if (config[key] && !config[key].startsWith(start)) throw new Error(`config.json: ${key} must start with ${start}`);
  if (!/^https:\/\/[\w.-]+$/.test(config.siteUrl)) throw new Error("config.json: siteUrl must look like https://example.com");
  if (!/^[\w.-]+\/[\w.-]+$/.test(config.statsRepo)) throw new Error("config.json: statsRepo must be owner/name");
  return config;
}

/** CHANGELOG.md as a timeline. Every line has to be a version, a group (Added, Changed, Fixed) or an entry, so nothing gets lost. */
export function timeline(markdown) {
  const releases = [];
  for (const line of markdown.split(/\r?\n/)) {
    const version = /^## (\S+) \((.+)\)$/.exec(line);
    if (version) releases.push({ version: version[1], date: version[2], groups: [] });
    else if (line.startsWith("- ")) {
      const { groups } = releases.at(-1);
      if (!groups.length) groups.push({ name: "", entries: [] });
      groups.at(-1).entries.push(line.slice(2));
    } else if (/^[A-Z][a-z]+$/.test(line)) releases.at(-1).groups.push({ name: line, entries: [] });
    else if (line.trim() && !line.startsWith("# ")) throw new Error(`CHANGELOG.md: don't know what to do with "${line}"`);
  }
  return releases
    .map(
      ({ version, date, groups }) => `<li class="release" id="v${version}">
<div class="release-head"><h2>${version}</h2><time>${date}</time></div>
<div class="release-body">${groups
        .map(
          ({ name, entries }) =>
            `<section class="group ${name.toLowerCase()}">${name ? `<h3>${name}</h3>` : ""}<ul>${entries.map((e) => `<li>${marked.parseInline(e)}</li>`).join("")}</ul></section>`,
        )
        .join("")}</div>
</li>`,
    )
    .join("\n");
}

/** HTML whose h2 headings can be linked to, and the list of those links. */
export function withContents(html) {
  const links = [];
  const body = html.replace(/<h2>(.*?)<\/h2>/g, (_, name) => {
    const id = name
      .toLowerCase()
      .replace(/<[^>]+>|&\w+;/g, "")
      .replace(/[^a-z0-9]+/g, "-");
    links.push(`<li><a href="#${id}">${name}</a></li>`);
    return `<h2 id="${id}">${name}</h2>`;
  });
  return { body, links: links.join("") };
}

/** The full address of a page. */
const addressOf = ({ siteUrl }, name) => `${siteUrl}/${name === "index" ? "" : name}`;

/** Every page, for search engines. */
export const sitemap = (config) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Object.keys(PAGES)
  .filter((name) => !PAGES[name].hidden)
  .map((name) => `  <url><loc>${addressOf(config, name)}</loc></url>`)
  .join("\n")}
</urlset>
`;

export function build(root) {
  const read = (path) => readFileSync(join(root, path), "utf8");
  const config = checkConfig(JSON.parse(read("config.json")));
  const { version } = JSON.parse(read("content/version.json"));
  const out = join(root, "dist");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  cpSync(join(root, "public"), out, { recursive: true });

  const shared = { version, ...config };
  const policy = withContents(marked.parse(read("content/PRIVACY.md")) + read("pages/parts/website-privacy.html"));
  const values = {
    ...shared,
    install: fill(read("pages/parts/install.html"), shared),
    changelog: timeline(read("content/CHANGELOG.md")),
    policy: policy.body,
    contents: policy.links,
    comparison: comparison(),
    ...Object.fromEntries(Object.keys(PLATFORMS).map((id) => [`mark_${id}`, mark(id)])),
  };
  const layout = read("pages/layout.html");
  for (const [name, { title, about, script = "", platform }] of Object.entries(PAGES)) {
    const body = fill(platform ? platformPage(name) : read(`pages/${name}.html`), values);
    const page = fill(layout, { title, about, script, name, address: addressOf(config, name), home: name === "index", body, ...shared });
    // Marks the link to the page itself.
    writeFileSync(
      join(out, `${name}.html`),
      page.replaceAll(`href="/${name}" data-page`, `href="/${name}" aria-current="page"`).replaceAll(" data-page", ""),
    );
  }
  writeFileSync(join(out, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${config.siteUrl}/sitemap.xml\n`);
  writeFileSync(join(out, "sitemap.xml"), sitemap(config));
  return version;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`site: version ${build(dirname(fileURLToPath(import.meta.url)))}`);
}
