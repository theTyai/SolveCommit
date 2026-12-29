# SolveCommit

SolveCommit is a browser extension that saves your accepted LeetCode, Codeforces, CodeChef, CSES and GeeksforGeeks solutions to a GitHub repo of your own and turns them into a portfolio website. Sign in with GitHub, choose a repository, and the rest happens by itself. This repo holds the extension and its landing page.

**[Get it for Firefox](https://addons.mozilla.org/en-US/firefox/addon/solvecommit/)** or **[for Chrome](https://chromewebstore.google.com/detail/solvecommit/mbgjpijffmlkhbmpjhcnlaooiedmhoka)**. Edge and Brave install it from the Chrome Web Store too. More on [the website](https://solvecommit.vercel.app).

| Folder | What it is |
|---|---|
| [`extension/`](extension/README.md) | The extension, for Firefox, Chrome, Edge and Brave (JavaScript, WXT) |
| [`extension/template/`](extension/template/README.md) | The portfolio website that goes into people's repos (React, Vite) |
| `web/` | The landing page, and the three functions for signing in with one click (`web/api`), made for Vercel |
| [`docs/`](docs/GITHUB_APP_SETUP.md) | What the project's owner sets up on GitHub and Vercel |

[How it all works](extension/ARCHITECTURE.md)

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

On Vercel, import this repo and set Root Directory to `web`. The other settings come from `web/vercel.json`. One-click sign-in needs a GitHub App and two environment variables: [docs/GITHUB_APP_SETUP.md](docs/GITHUB_APP_SETUP.md). After a new extension version, run `npm run refresh` and commit `web/content`.

## License

[MIT](LICENSE)
