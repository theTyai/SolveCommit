# How SolveCommit works

```
leetcode.com ─┐                                        ┌─ your repository
codeforces.com├─ history, code ─▶ sync engine ─ commits ┤   leetcode/ codeforces/ codechef/
codechef.com  │   (background)        │                 │   cses/ geeksforgeeks/
cses.fi       │                       │                 │   solvecommit.json   site/   README.md
geeksforgeeks ┘                       │                 │
                                      ▼                 └─────────┬─────────
                              browser.storage                     ▼ a host you choose, such as Vercel
                                      │                       your portfolio website
                            popup and options page
```

The background script does all the work. The pages only read what it stored and send it short messages, so closing them never stops anything.

## The parts

| Part | Files | What it knows |
|---|---|---|
| Sign-in | `lib/auth.js`, `lib/device.js`, `web/api/github/` | Getting, renewing and withdrawing a GitHub token |
| GitHub API | `lib/github.js` | Reading files, making commits, errors and rate limits |
| Repositories | `lib/repos.js` | Listing, checking and creating them |
| Platforms | `lib/leetcode.js`, `lib/codeforces.js`, `lib/codechef.js`, `lib/cses.js`, `lib/gfg.js` | All requests to each platform, one file each |
| Shared by them | `lib/paced.js`, `lib/contest.js`, `lib/platforms.js` | Asking slowly, backing off and trying again after an outage, which contests still run, and the access each platform needs |
| Noticing a submission | `entrypoints/background.js` (webRequest) | Only that one was made, never what is in it |
| Sync engine and import | `lib/sync.js`, `lib/state.js` | What is missing in the repository, and what to do next |
| Files in the repository | `lib/format.js`, `lib/profile.js`, `lib/portfolio.js` | Folder names, `meta.json`, `solvecommit.json`, the website's files |
| Storage | `lib/store.js`, `lib/migrate.js` | Settings, progress and activity, and settings of older versions |
| What to say | `lib/views.js`, `lib/strings.js` | Turning the state into words. No page code, so it is tested on its own |
| Pages | `entrypoints/options/`, `entrypoints/popup/` | One file per screen |
| Look | `lib/ui.css`, `lib/marks.js`, `lib/icons.js`, `lib/theme.js`, `public/theme.js` | Colours of both themes, our own drawings for the platforms, and picking the theme |
| Portfolio website | `template/` | A project of its own, copied into the repository as `site/` |

## Sign-in

`lib/config.js` decides between two ways.

**GitHub App.** `identity.launchWebAuthFlow` opens github.com with a random `state` and a PKCE challenge. GitHub returns a code. The function `web/api/github/token` adds the client secret and swaps the code for a token. Tokens last 8 hours. `freshConfig` renews one when less than 30 minutes are left, before a sync starts. A refresh token works only once, so a lock shared by all pages makes sure that only one of them renews.

**Device flow.** Used for "Allow private repositories" on a sign-in made this way, when our server can't be reached and github.com is already allowed, and in builds without a GitHub App. The person pastes a code on GitHub, and the extension asks GitHub directly. It needs no secret.

When GitHub refuses a token or a renewal, the error has the kind `github-auth`. The sync stops, the icon shows a mark, and the options page asks to sign in again. Settings, progress and waiting solutions stay.

**What protects the token.** It is in `browser.storage.local`, which web pages and other extensions can't read. It is not encrypted: the key would have to be stored next to it, so that would only look safer. Anyone who can use the browser profile or read its files can read the token. That is why it can do as little as possible, expires with the GitHub App, and is deleted when signing out.

## The sync

There is no list of submissions that could be lost. Each run compares two things: the accepted submissions on the platform, and `state.repo`, what is known to be in the repository. The difference is the queue. So a closed tab, a browser restart, a lost connection or a stopped service worker only means that the next run finds the same difference again.

1. Read the new part of the history, page by page. Each page is stored, so an interrupted import goes on where it was.
2. Read the repository's file list once and match its folders, so nothing is uploaded twice, also on another computer or after reinstalling.
3. For each missing problem, fetch the code of the latest accepted submission.
4. Commit. A new solution gets its own commit, dated when it was solved. Older ones share commits, at most 5 problems each. All files of a commit go up as one tree. If someone else pushed in between, it is built again on top of theirs. Nothing is ever force-pushed.
5. Check `site/`, and add it if it is due. It comes last, because every commit may start a build on Vercel.

A run starts after a submission, every 30 minutes, when the browser starts and with **Sync now**. One problem that fails is noted with its reason and tried again later, with growing pauses, while the others go on.

Statuses: **Synced** (nothing is missing), **Syncing**, **Pending** (waiting for the connection, a rate limit or the next run), **Failed** (needs the person, or an upload failed).

**Identity of a problem:** LeetCode's slug, Codeforces' contest and index, CodeChef's code, CSES' task number, GeeksforGeeks' problem number. One folder each. Solving it again replaces the code and adds the date to `meta.json`. Fields that people added there are kept.

**Platforms without a history to page through.** CSES and GeeksforGeeks only list what is solved (`wholeList`). That list is read on every run, and only problems that aren't known yet are looked up. A problem solved again doesn't change the list, so for CSES the number of the submission is taken from the address of its page (`nudges`).

**The README.** With `prefs.readme` on, `GitHub.push` adds the table of solved problems to the commit it makes anyway. It is counted from the file list, and only the part between the two marks is written.

**Switching repositories** starts a new record for the new one and imports everything there. The old one isn't touched.

## The portfolio website

`template/` is packed into the extension and written to `site/` in one commit. `lib/site-versions.json` lists the hash of every file as every released version wrote it. So the extension can tell a file that is merely old from one that the person changed:

| State | Meaning | What happens |
|---|---|---|
| none | No `site/` yet | Added after the first import, once a repository is chosen in version 2 |
| current | As in this version | Nothing |
| outdated | From an earlier version, unchanged | The dashboard offers the update |
| custom | Files were changed, or the folder is something else | Never written to without asking. Settings lists the files first |

At build time `site/scripts/build-data.mjs` reads the solution folders and `solvecommit.json`, so new solutions need no commit in `site/`. The owner comes from `solvecommit.json`, which is filled in with the account that signed in, or else from the repository's owner. Nobody's name is built in.

**After changing `template/`:** commit, then run `npm run site:versions` and commit `lib/site-versions.json`, so that the next version recognises these files.

## Storage

Everything is in `browser.storage.local`:

| Key | Content |
|---|---|
| `config` | Settings and the token. `version` is 3. `lib/migrate.js` turns older ones into it. |
| `state`, and `state:` with a platform's name | Progress per platform |
| `activity` | The last 30 things that happened |
| `news`, `nudges` | What's new, and submissions that were just made |

## Tests

| Command | What it covers |
|---|---|
| `npm test` | Sign-in, renewal, repositories, sync, import, migration and the website's files, against simulated GitHub and platforms (`tests/world.js`) |
| `npm run test:browser` | The built extension in Chromium, from the welcome screen to logging out |
| `cd template && npm test` | The website's data, search and statistics |
| `cd web && npm test` | The landing page and the sign-in functions |
