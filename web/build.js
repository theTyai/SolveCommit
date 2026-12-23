/**
 * Builds the landing page into dist/. Vercel runs this, and it needs nothing outside this folder:
 * `npm run refresh` copies the changelog, the privacy policy and the version from ../extension into content/.
 */
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const PAGES = {
  index: { title: "GrindStuck Sync: your solutions, on your GitHub", nav: "" },
  guide: { title: "Setup guide: GrindStuck Sync", nav: "Setup guide" },
  faq: { title: "Questions: GrindStuck Sync", nav: "Questions" },
  changelog: { title: "Changelog: GrindStuck Sync", nav: "Changelog" },
  privacy: { title: "Privacy policy: GrindStuck Sync", nav: "Privacy" },
};

/** Keeps {{#if name}}…{{else}}…{{/if}} blocks that apply, then puts the values in. A missing value stops the build. */
export function fill(html, values) {
  const known = (key) => {
    if (!(key in values)) throw new Error(`site: nothing to put in {{${key}}}`);
    return values[key];
  };
  return html
    .replace(
      /\{\{#if (\w+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g,
      (_, key, yes, no = "") => (known(key) ? yes : no),
    )
    .replace(/\{\{(\w+)\}\}/g, (_, key) => known(key));
}

const STORES = {
  firefoxUrl: "https://addons.mozilla.org/",
  chromeUrl: "https://chromewebstore.google.com/",
};

/** config.json, checked: a store link has to lead to that store. */
export function checkConfig(config) {
  for (const [key, start] of Object.entries(STORES))
    if (config[key] && !config[key].startsWith(start))
      throw new Error(`config.json: ${key} must start with ${start}`);
  if (!/^[\w.-]+\/[\w.-]+$/.test(config.statsRepo))
    throw new Error("config.json: statsRepo must be owner/name");
  return config;
}

export function build(root) {
  const read = (path) => readFileSync(join(root, path), "utf8");
  const config = checkConfig(JSON.parse(read("config.json")));
  const { version } = JSON.parse(read("content/version.json"));
  const out = join(root, "dist");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  cpSync(join(root, "public"), out, { recursive: true });

  // The picture is twice its shown size, for sharp screens. A PNG keeps its height at byte 20.
  const popupHeight = Math.round(
    readFileSync(join(root, "public/popup.png")).readUInt32BE(20) / 2,
  );
  const values = {
    version,
    ...config,
    popupHeight,
    changelog: marked.parse(read("content/CHANGELOG.md")),
    policy: marked.parse(read("content/PRIVACY.md")),
  };
  const layout = read("pages/layout.html");
  for (const [name, { title }] of Object.entries(PAGES)) {
    const nav = Object.entries(PAGES)
      .filter(([, page]) => page.nav)
      .map(
        ([key, page]) =>
          `<a href="/${key}"${key === name ? ' aria-current="page"' : ""}>${page.nav}</a>`,
      )
      .join("");
    const body = fill(read(`pages/${name}.html`), values);
    writeFileSync(
      join(out, `${name}.html`),
      fill(layout, { title, nav, body, statsRepo: config.statsRepo }),
    );
  }
  return version;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(
    `site: version ${build(dirname(fileURLToPath(import.meta.url)))}`,
  );
}
