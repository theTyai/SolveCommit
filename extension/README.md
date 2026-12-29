# SolveCommit

A browser extension that saves your latest accepted solution to every LeetCode, Codeforces, CodeChef, CSES and GeeksforGeeks problem to a GitHub repo of your own, and puts a portfolio website next to them. It runs in your browser and writes to your GitHub. We keep no copy.

**[Get it for Firefox](https://addons.mozilla.org/en-US/firefox/addon/solvecommit/)** or **[for Chrome](https://chromewebstore.google.com/detail/solvecommit/mbgjpijffmlkhbmpjhcnlaooiedmhoka)**. Edge and Brave install it from the Chrome Web Store too. More on [the website](https://solvecommit.vercel.app).

It doesn't watch the Submit button. It compares your history with the repo and pushes the difference, after each submission, every 30 minutes, and when the browser starts. A missed solve is always picked up later.

## Set up

A page opens after installing.

1. **Continue with GitHub.** You approve on GitHub's own page. No tokens to make.
2. **Choose your repository**, or create one. It holds everything: solutions, details, profile and website. You can change it later, and the old one stays as it is.
3. **Pick your platforms,** on the same screen. LeetCode, CodeChef, CSES and GeeksforGeeks use your sign-in in this browser. Codeforces works best with [an API key of your own](https://codeforces.com/settings/api): with only a handle, it often stops to check for a person.
4. **Your history is imported.** The page shows each step. You can close it: the import carries on in the background and survives a restart.
5. **Deploy your portfolio**, if you like. The website is in your repository already, and the guide in the extension takes you through Vercel. Your solutions are saved either way.

After that, every accepted solution is saved by itself. The dashboard shows whether you are **Synced**, **Syncing**, **Pending** or **Failed**, and why.

## GitHub permissions

| Sign-in | What GitHub grants |
|---|---|
| GitHub App, from 2.0.1 ([setup](../docs/GITHUB_APP_SETUP.md)) | Read and write files in the repositories you pick, public or private. Nothing else. |
| Code on GitHub (2.0.0, and as a fallback) | `public_repo`: your public repositories. `repo`, which includes private ones, only if you press **Allow private repositories**. GitHub has nothing narrower for this. |

SolveCommit writes only to the repository you chose. It never deletes a repository, never force-pushes, and never sees your password.

The sign-in is kept in the extension's storage in your browser. Other websites and extensions can't read it, but it isn't encrypted: someone who can use your browser profile can. **Disconnect GitHub** deletes it and keeps your settings. **Log out** deletes everything on this computer. Neither changes your repository.

## What can be imported

| Platform | Imported | Not available |
|---|---|---|
| LeetCode | Your latest accepted solution to every problem, with runtime, memory, percentiles, difficulty and topics | Submissions LeetCode no longer lists |
| Codeforces | Contest and problemset solutions, with time, memory, rating and tags | Gym problems, difficulty and tags that Codeforces hasn't set |
| CodeChef | Full-mark solutions from practice, courses and contests, with time, memory and rating | Partly accepted ones, and those CodeChef shows to nobody but you while you are signed out |
| CSES | Every solved problem of the CSES Problem Set, with its section, language and time | Difficulty, which CSES doesn't give; courses |
| GeeksforGeeks (experimental) | Every practice problem marked as solved, with difficulty and topics | Quizzes and courses |

What a platform doesn't tell is left out. Nothing is guessed. Platforms limit how fast they can be read, so a history of several hundred problems can take a while.

## What it writes

```
leetcode/0746-min-cost-climbing-stairs/
  solution.cpp   your latest accepted solution (replaced when you solve it again, in any language)
  meta.json      number, title, difficulty, topics, language, runtime, memory, percentiles, every solve time
  README.md      title and a link to the problem (written once, yours to edit)
codeforces/1352A-sum-of-round-numbers/    the same three files
codechef/FLOW001-add-two-numbers/         the same three files
cses/1068-weird-algorithm/                the same three files
geeksforgeeks/701889-missing-in-array/    the same three files
```

Each new solve is one commit, dated when you solved it. Solves more than a day old go up with at most 5 problems per commit. Extra fields you add to `meta.json` are kept. A folder you delete is pushed again on the next sync. `solvecommit.json` holds your profile and `site/` the website. With the summary switched on, a small table is kept in the README between `<!-- solvecommit:start -->` and `<!-- solvecommit:end -->`, and your own text around it stays. Nothing else in the repo is touched, except that an empty repo gets a README first. Website files you changed are only replaced after you agree.

## Good to know

- **Contests:** solves from a contest that is still running wait until it is over.
- **Private repos** work. With the code sign-in, press **Allow private repositories** first.
- **From version 1:** your settings, sign-in and progress stay. The website is only added or updated when you ask for it, and older solutions you haven't imported still wait for the Import button.
- **CodeChef, CSES and GeeksforGeeks have no API for this,** so the extension reads the pages and addresses their own sites use. If they change, the sync stops with a message until the extension is updated.
- **LeetHub folders:** folders whose `meta.json` has `"id": null` count as up to date until you solve the problem again.

## Build from source

Needs Node.js 22 or newer and npm, on Windows, macOS or Linux.

```
npm ci
npm run build:firefox   # writes build/firefox-mv3 (the same files as the Firefox package)
npm run build:chrome    # writes build/chrome-mv3
```

To try it: in Chrome or Edge open `chrome://extensions`, turn on Developer mode, press Load unpacked and choose `build/chrome-mv3`. In Firefox open `about:debugging#/runtime/this-firefox`, press Load Temporary Add-on and choose `build/firefox-mv3/manifest.json`.

## Sign-in setup

`lib/config.js` holds the public IDs. The GitHub App for one-click sign-in was set up with [the setup guide](../docs/GITHUB_APP_SETUP.md). Its secret is only ever in Vercel, never in this repo. The fallback is the SolveCommit OAuth App with GitHub's device flow, which needs no secret. That app must keep **Enable Device Flow** ticked at https://github.com/settings/developers.

## Develop

| Command | What it does |
|---|---|
| `npm run dev` / `npm run dev:firefox` | Opens a browser with the extension and live reload |
| `npm run check` | ESLint, Prettier and the tests |
| `npm test` | Tests syncing, sign-in, repo and settings against simulated sites |
| `npm run test:browser` | Runs the built extension in Chromium (set `CHROME` to its path) |
| `npm run lint:firefox` | Mozilla's add-on check on `build/firefox-mv3` |
| `npm run zip:all` | Store packages in `build/`: Chrome and Edge, Firefox, and the sources zip Mozilla asks for |

[ARCHITECTURE.md](ARCHITECTURE.md) explains the parts, the sync and the website.

To publish, bump `version` in `package.json`, add it to `CHANGELOG.md` and `lib/changelog.js`, then follow [STORE_LISTING.md](STORE_LISTING.md). The Firefox add-on ID in `wxt.config.js` must never change.

[Architecture](ARCHITECTURE.md) · [Privacy policy](PRIVACY.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)
