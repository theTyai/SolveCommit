# SolveCommit

SolveCommit is a browser extension that saves your latest accepted LeetCode, Codeforces and CodeChef solutions to a GitHub repo of your own. This repo holds the extension and its landing page.

**[Get it for Firefox](https://addons.mozilla.org/en-US/firefox/addon/solvecommit/)** or **[for Chrome](https://chromewebstore.google.com/detail/solvecommit/mbgjpijffmlkhbmpjhcnlaooiedmhoka)**. Edge and Brave install it from the Chrome Web Store too. More on [the website](https://solvecommit.vercel.app).

| Folder | What it is |
|---|---|
| [`extension/`](extension/README.md) | The extension, for Firefox, Chrome, Edge and Brave (JavaScript, WXT) |
| `web/` | The landing page, made for Vercel (static HTML, CSS and JavaScript) |

The portfolio site that shows the solutions is in [`extension/template/`](extension/template). The extension can add it to a person's own repo.

## The extension

Needs Node.js 22 or newer.

```
cd extension
npm ci
npm run dev:firefox   # or npm run dev for Chrome: opens a browser with live reload
npm run check         # lint, formatting and tests
npm run zip:all       # the store packages, in extension/build
```

## The landing page

```
cd web
npm ci
npm run refresh   # copies the version, changelog and privacy policy from ../extension
npm run build     # writes web/dist
npm test
```

`web/config.json` holds what changes: `firefoxUrl` and `chromeUrl` (the store pages; while one is empty, the page says "coming soon"), and `statsRepo` (whose stars and forks are shown).

On Vercel, import this repo and set Root Directory to `web`. The other settings come from `web/vercel.json`. After a new extension version, run `npm run refresh` and commit `web/content`.

## License

[MIT](LICENSE)
