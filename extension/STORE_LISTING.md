# Store listing

Text and answers to paste into the Chrome Web Store, Microsoft Edge Add-ons and Firefox Add-ons (AMO) forms.

## Name

SolveCommit

## Summary (132 characters max)

Saves your latest accepted LeetCode, Codeforces and CodeChef solutions to a GitHub repo of your own.

## Category

Chrome and Edge: Developer Tools. Firefox: Other.

## Description

SolveCommit saves every accepted solution from LeetCode, Codeforces and CodeChef to a GitHub repository of your own.

Setup is four short steps: connect GitHub with a code, choose a repo, pick your platforms, import your history. After that there is nothing to do.

Want to show them? One button adds the portfolio site to your repo: a heatmap, streaks and topics, which you put online with a free Vercel account. The site shows all three platforms.

Every problem gets one folder, `leetcode/0746-min-cost-climbing-stairs/`, holding:
- your latest accepted solution (`solution.cpp`, `solution.py`, `solution.sql`, …)
- `meta.json` with the title, difficulty, topics, language, runtime, memory and how they compare, and when you solved it
- a short README with a link to the problem

Solve it again and the folder is updated, so the repo always shows your best and latest work, not a pile of attempts.

It doesn't rely on catching the Submit button. It compares your LeetCode history with the repo and pushes the difference, after each submission, every 30 minutes and when the browser starts. Close the tab straight after submitting, lose your connection, or restart the browser: the solve still arrives.

- Imports your older solves when you ask, one folder per problem
- Holds contest solves until the contest is over
- Shows "solved on LeetCode" next to "up to date on GitHub", so you can see nothing is missing
- Uses LeetCode's own problem numbers
- Works with any language LeetCode offers
- Codeforces (with your own API key) and CodeChef (with your sign-in) go to their own folders, `codeforces/1352A-sum-of-round-numbers/` and `codechef/FLOW001-add-two-numbers/`

There is no SolveCommit server. Your GitHub token stays in this browser and is sent only to GitHub. A Codeforces API key is used only to sign requests to Codeforces. Nothing is sent anywhere else. No tracking.

## Homepage

`https://solvecommit.vercel.app`

## Support website

`https://github.com/theTyai/SolveCommit/issues`

## Privacy policy URL

`https://solvecommit.vercel.app/privacy`

## Single purpose (Chrome Web Store)

Copy the user's accepted LeetCode solutions (and, if the user switches them on, Codeforces and CodeChef solutions) into a GitHub repository the user chooses.

## Permission justifications

| Permission | Why it is needed |
|---|---|
| `storage` | Keeps the user's settings (repository, token, time zone) and the sync queue on this computer, so a sync interrupted by a browser restart continues where it stopped. |
| `alarms` | Runs the sync every 30 minutes and retries after a network error or rate limit, so no solve is missed while the service worker sleeps. |
| `webRequest` | Notices that a submission to leetcode.com (or codeforces.com / codechef.com, once the user switches them on) was made, to start a sync soon after. Read-only: no request is blocked, changed or recorded. Only submission URLs are observed. On codechef.com the submission's number is taken from the URL, to save that solution. |
| `declarativeNetRequestWithHostAccess` | LeetCode answers its API only for requests that come from leetcode.com. One session rule sets the Origin and Referer headers on the extension's own requests to leetcode.com/graphql. It applies only to requests the extension itself makes. |
| Host `https://leetcode.com/*` | Reads the signed-in user's submission history, accepted code and problem details. |
| Host `https://api.github.com/*` | Writes the solutions into the user's chosen repository, and lists the user's repositories during setup so they can pick one. Only when the user presses "Add the portfolio site": writes the site's files into the `site/` folder of the user's repository. Only when the user presses "Save profile": writes the profile to `solvecommit.json` there. |
| Optional host `https://github.com/*` | Asked for only when the user presses Connect GitHub. Used for two addresses of GitHub's OAuth device flow, `/login/device/code` and `/login/oauth/access_token`, which don't allow requests from other origins without it. No page on github.com is read or changed. |
| Optional host `https://codeforces.com/*` | Asked for only when the user switches Codeforces on. Reads the user's submissions and accepted code through the official Codeforces API, with the user's own API key, and the public contest list. |
| Optional host `https://www.codechef.com/*` | Asked for only when the user switches CodeChef on. Reads the signed-in user's recent submissions, accepted code and public problem details. |

Remote code: none. All code that runs is in the package. The site's files are in the package, written to the user's GitHub repository as text and are never run by the extension.

## Data use disclosures (Chrome Web Store)

- Collected: **Personally identifiable information** (the user's usernames on GitHub and the platforms, and the profile they save), **Authentication information** (the GitHub token from Connect GitHub or pasted in by the user, stored locally, sent only to GitHub; and if Codeforces is switched on, the Codeforces API key, stored locally and used only to sign requests to Codeforces) and **Website content** (the user's LeetCode, Codeforces and CodeChef code and stats, sent only to the user's GitHub repository).
- Certify: not sold to third parties; not used for purposes unrelated to the single purpose; not used for creditworthiness or lending.

## Firefox data collection (AMO)

The manifest declares `websiteContent` and `authenticationInfo` as required, for the same reasons. Firefox shows this at install.

## Screenshots

1280×800 or 640×400. Ready in `store/chrome/`, with the promo tiles and the answers for each tab of the Chrome form.

## Test instructions for reviewers

1. Install. On the setup page, press Connect GitHub, enter the code on GitHub and approve. Or open Advanced and paste a fine-grained token with Contents: Read and write on one repository.
2. Choose a repository, and save the platforms step with LeetCode on.
3. Sign in to leetcode.com in the same browser and submit an accepted solution to any problem.
4. Within a minute the solution appears in the repository under `leetcode/`, and the popup shows the count.
5. Optional: under Pick your platforms, switch on Codeforces, enter a handle and an API key made at https://codeforces.com/settings/api, and save. Accepted solutions appear under `codeforces/`.
6. Optional: switch on CodeChef the same way with a CodeChef username, while signed in to codechef.com. Accepted solutions appear under `codechef/`.
7. Optional: open Your site and press Add the portfolio site. One commit adds the `site/` folder.

## Notes to the reviewer (Firefox)

Paste this section and the test instructions above into "Notes to Reviewer".

New in 1.2.0:
- Connect GitHub uses GitHub's OAuth device flow. The Client ID in the code is public by design, and the extension holds no client secret. The scope is `public_repo`. A pasted token still works.
- New optional host permission `https://github.com/*`, asked for only when Connect GitHub is pressed. Codeforces and CodeChef are optional too, and asked for when switched on.
- "Add the portfolio site" writes the text files of a website, which are packed in the extension (`template/` in the sources), into the user's own repository, after the user presses the button. The extension never runs them.
- "Save profile" writes the name and links the user typed to `solvecommit.json` in the user's own repository. In Firefox it asks for the optional data permission `personallyIdentifyingInfo` first.

The package is built with WXT and Vite. To reproduce it from the sources zip, with Node.js 22 or newer: `npm ci`, then `npm run build:firefox`. The result is `build/firefox-mv3`. Code is bundled and minified by the build, not obfuscated, and no code is loaded from the network to run.
