# SolveCommit

A browser extension that saves your latest accepted solution to every LeetCode, Codeforces and CodeChef problem to a GitHub repo of your own. There is no SolveCommit server: it runs in your browser and writes to your GitHub.

**[Get it for Firefox](https://addons.mozilla.org/en-US/firefox/addon/solvecommit/)** or **[for Chrome](https://chromewebstore.google.com/detail/solvecommit/mbgjpijffmlkhbmpjhcnlaooiedmhoka)**. Edge and Brave install it from the Chrome Web Store too. More on [the website](https://solvecommit.vercel.app).

It writes the folders that the portfolio site is built from, so the solutions and the site can share one repo.

It doesn't watch the Submit button. It compares your history with the repo and pushes the difference, after each submission, every 30 minutes, and when the browser starts. A missed solve is always picked up later.

## Set up

The setup page opens after installing. It has four steps, each showing whether it is done:

1. **Connect GitHub.** Enter a short code on github.com. Or, under Advanced, paste a token: it can be limited to one repo and works for private repos.
2. **Choose your repo.** Any repo you can write to, such as the one your site is built from.
3. **Pick your platforms.** LeetCode and CodeChef use your sign-in in this browser. Codeforces needs [an API key of your own](https://codeforces.com/settings/api), because it only shares your code with one.
4. **Import your history.** New solves are saved from now on. Older ones wait for the Import button.

Below the steps, **Your site** can copy the portfolio site into the repo's `site/` folder, in one commit, and explains how to put it online with Vercel. It asks first if there is a `site/` folder already. The copy is the one in `template/`, packed into the extension. **Your profile** saves a name, a picture and profile links to `solvecommit.json` in the repo, and the site shows them at the top. The site shows all three platforms.

## What it writes

```
leetcode/0746-min-cost-climbing-stairs/
  solution.cpp   your latest accepted solution (replaced when you solve it again, in any language)
  meta.json      number, title, difficulty, topics, language, runtime, memory, percentiles, every solve time
  README.md      title and a link to the problem (written once, yours to edit)
codeforces/1352A-sum-of-round-numbers/    the same three files
codechef/FLOW001-add-two-numbers/         the same three files
```

Each new solve is one commit, dated when you solved it. Solves more than a day old go up with at most 5 problems per commit. Extra fields you add to `meta.json` are kept. A folder you delete is pushed again on the next sync. Nothing else in the repo is touched, except that an empty repo gets a README first, and `site/` is written when you add the site.

## Good to know

- **Contests:** solves from a contest that is still running wait until it is over.
- **Private repos:** Connect GitHub reaches public repos only. Use a token for a private one.
- **Token:** stored only in this browser and sent only to GitHub. Disconnect deletes it.
- **CodeChef has no API for this,** so the extension reads the addresses CodeChef's own pages use. If they change, the sync stops with a message until the extension is updated.
- **LeetHub folders:** folders whose `meta.json` has `"id": null` count as up to date until you solve the problem again.

## Build from source

Needs Node.js 22 or newer and npm, on Windows, macOS or Linux.

```
npm ci
npm run build:firefox   # writes build/firefox-mv3 (the same files as the Firefox package)
npm run build:chrome    # writes build/chrome-mv3
```

To try it: in Chrome or Edge open `chrome://extensions`, turn on Developer mode, press Load unpacked and choose `build/chrome-mv3`. In Firefox open `about:debugging#/runtime/this-firefox`, press Load Temporary Add-on and choose `build/firefox-mv3/manifest.json`.

## Connect GitHub

Sign-in uses the SolveCommit OAuth App with GitHub's device flow. Its Client ID is in `lib/config.js`. The ID is public; no client secret is used, and none belongs in this repo. The app must keep **Enable Device Flow** ticked in its settings at https://github.com/settings/developers.

## Develop

| Command | What it does |
|---|---|
| `npm run dev` / `npm run dev:firefox` | Opens a browser with the extension and live reload |
| `npm run check` | ESLint, Prettier and the tests |
| `npm test` | Tests syncing, sign-in, repo and settings against simulated sites |
| `npm run test:browser` | Runs the built extension in Chromium (set `CHROME` to its path) |
| `npm run lint:firefox` | Mozilla's add-on check on `build/firefox-mv3` |
| `npm run zip:all` | Store packages in `build/`: Chrome and Edge, Firefox, and the sources zip Mozilla asks for |

| Where | What |
|---|---|
| `lib/config.js` | Client ID and scope for Connect GitHub |
| `lib/strings.js` | Every word the extension shows |
| `lib/leetcode.js`, `codeforces.js`, `codechef.js` | All calls to each platform |
| `lib/github.js`, `device.js`, `repos.js`, `site.js` | GitHub: commits, sign-in, repos, the site copy |
| `lib/sync.js` | What to push, and when |
| `lib/migrate.js` | Settings from older versions |

To publish, bump `version` in `package.json`, add it to `CHANGELOG.md` and `lib/changelog.js`, then follow [STORE_LISTING.md](STORE_LISTING.md). The Firefox add-on ID in `wxt.config.js` must never change.

[Privacy policy](PRIVACY.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)
