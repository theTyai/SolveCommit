# Store listing

Text and answers to paste into the Chrome Web Store, Microsoft Edge Add-ons and Firefox Add-ons (AMO) forms.

## Name

SolveCommit

## Summary (132 characters max)

Saves your accepted LeetCode, Codeforces, CodeChef, CSES and GfG solutions to your own GitHub repo, with a portfolio website.

## Category

Chrome and Edge: Developer Tools. Firefox: Other.

## Description

SolveCommit saves every accepted solution from LeetCode, Codeforces, CodeChef, CSES and GeeksforGeeks to a GitHub repository of your own.

Setup takes a minute: continue with GitHub, choose a repository, pick your platforms. SolveCommit then imports your history and saves every new solution by itself.

Your portfolio website comes with it. It is written into the same repository, under your own GitHub name: a heatmap of every day, streaks, all your problems with search and filters, a page for each solution, topics and statistics, in a dark and a light theme, with a picture to share and a résumé view to print. Put it online with a free Vercel account; a guide in the extension takes you through it.

Every problem gets one folder, `leetcode/0746-min-cost-climbing-stairs/`, holding:
- your latest accepted solution (`solution.cpp`, `solution.py`, `solution.sql`, …)
- `meta.json` with the title, difficulty, topics, language, runtime, memory and how they compare, and when you solved it
- a short README with a link to the problem

Solve it again and the folder is updated, so the repo always shows your best and latest work, not a pile of attempts.

It doesn't rely on catching the Submit button. It compares your LeetCode history with the repo and pushes the difference, after each submission, every 30 minutes and when the browser starts. Close the tab straight after submitting, lose your connection, or restart the browser: the solve still arrives.

- Imports your older solves, one folder per problem
- A dashboard shows what is synced, pending or failed, and why
- Works with public and private repositories, and touches only the one you choose
- Holds contest solves until the contest is over
- Shows "solved on LeetCode" next to "up to date on GitHub", so you can see nothing is missing
- Uses LeetCode's own problem numbers
- Works with any language LeetCode offers
- Codeforces (best with your own API key), CodeChef, CSES and GeeksforGeeks (with your sign-in) go to their own folders, such as `codeforces/1352A-sum-of-round-numbers/`
- Shows your repository and every platform in the popup, where you switch them on or off, in a dark or a light theme
- Keeps a small summary of your solved problems in the repository's README, if you like

We keep no copy of anything. Your solutions go straight from your browser to your GitHub. A Codeforces API key is used only to sign requests to Codeforces. No tracking.

## Homepage

`https://solvecommit.vercel.app`

## Support website

`https://github.com/theTyai/SolveCommit/issues`

## Privacy policy URL

`https://solvecommit.vercel.app/privacy`

## Single purpose (Chrome Web Store)

Copy the user's accepted LeetCode solutions (and, if the user switches them on, Codeforces, CodeChef, CSES and GeeksforGeeks solutions) into a GitHub repository the user chooses.

## Permission justifications

| Permission | Why it is needed |
|---|---|
| `storage` | Keeps the user's settings (repository, token, time zone) and the sync queue on this computer, so a sync interrupted by a browser restart continues where it stopped. |
| `alarms` | Runs the sync every 30 minutes and retries after a network error or rate limit, so no solve is missed while the service worker sleeps. |
| `webRequest` | Notices that a submission to leetcode.com (or codeforces.com, codechef.com, cses.fi and geeksforgeeks.org, once the user switches them on) was made, to start a sync soon after. Read-only: no request is blocked, changed or recorded. Only submission URLs are observed. On codechef.com and cses.fi the submission's number is taken from the URL, to save that solution. |
| `declarativeNetRequestWithHostAccess` | LeetCode answers its API only for requests that come from leetcode.com. One session rule sets the Origin and Referer headers on the extension's own requests to leetcode.com/graphql. It applies only to requests the extension itself makes. |
| Host `https://leetcode.com/*` | Reads the signed-in user's submission history, accepted code and problem details. |
| Host `https://api.github.com/*` | Writes the solutions into the user's chosen repository, and lists the user's repositories during setup so they can pick one. Also writes the user's portfolio website into the `site/` folder of that repository and their profile into `solvecommit.json`, as the page for choosing a repository says. Files the user changed are only replaced after they agree. |
| `identity` | Opens GitHub's official sign-in page and returns to the extension once the user approves. The user's browser account is not read. |
| Optional host `https://github.com/*` | Asked for only when the user signs in with a code, which is needed for "Allow private repositories" on an older sign-in. Used for two addresses of GitHub's OAuth device flow, `/login/device/code` and `/login/oauth/access_token`, which don't allow requests from other origins without it. No page on github.com is read or changed. |
| Optional host `https://codeforces.com/*` | Asked for only when the user switches Codeforces on. Reads the user's submissions, accepted code and the public contest list through the official Codeforces API, with the user's own API key. Without a key, the code is read from the user's own submission pages. |
| Optional host `https://www.codechef.com/*` | Asked for only when the user switches CodeChef on. Reads the signed-in user's recent submissions, accepted code and public problem details. |
| Optional host `https://cses.fi/*` | Asked for only when the user switches CSES on. Reads the signed-in user's solved problems and accepted code from the CSES Problem Set. |
| Optional host `https://*.geeksforgeeks.org/*` | Asked for only when the user switches GeeksforGeeks on. Reads the user's solved practice problems, accepted code and public problem details. The problems are on `www` and the submissions on `practiceapi` and `practiceapiorigin`, so the subdomains are needed. |

Remote code: none. All code that runs is in the package. The site's files are in the package, written to the user's GitHub repository as text and are never run by the extension.

## Data use disclosures (Chrome Web Store)

- Collected: **Personally identifiable information** (the user's usernames on GitHub and the platforms, and the profile they save), **Authentication information** (the GitHub token from signing in, stored locally and sent only to GitHub, or, with the GitHub App, through our function that adds the App's secret, which stores nothing; and if Codeforces is switched on, the Codeforces API key, stored locally and used only to sign requests to Codeforces) and **Website content** (the user's code and stats from the platforms they switch on, sent only to the user's GitHub repository).
- Certify: not sold to third parties; not used for purposes unrelated to the single purpose; not used for creditworthiness or lending.

## Firefox data collection (AMO)

The manifest declares `websiteContent` and `authenticationInfo` as required, for the same reasons. Firefox shows this at install.

## Screenshots

1280×800 or 640×400. Ready in `store/chrome/`, with the promo tiles and the answers for each tab of the Chrome form.

## Test instructions for reviewers

1. Install. A page opens. Press Continue with GitHub and approve on GitHub. If no repository is listed, follow the link that gives SolveCommit access to one on GitHub, then come back.
2. On the next screen choose a repository or create one, then press Start the import with LeetCode on. Existing solutions are imported, and the website is added in one commit.
3. Sign in to leetcode.com in the same browser and submit an accepted solution to any problem.
4. Within a minute the solution appears in the repository under `leetcode/`, and the popup shows the count.
5. Optional: under Settings, Platforms, switch on Codeforces, enter a handle and an API key made at https://codeforces.com/settings/api, and save. Accepted solutions appear under `codeforces/`.
6. Optional: switch on CodeChef the same way with a CodeChef username, while signed in to codechef.com. Accepted solutions appear under `codechef/`. CSES needs only a sign-in on cses.fi, and GeeksforGeeks a username and a sign-in.
7. Optional: Deploy Your Portfolio shows how to put the website online with Vercel. Settings has Disconnect GitHub and Log out.

## Notes to the reviewer (Firefox)

Paste this section and the test instructions above into "Notes to Reviewer".

New in 2.2.3:
- When GeeksforGeeks' API answers "no access" for a problem the user solved, the extension requests that problem's public page once (`https://www.geeksforgeeks.org/problems/<name>/1`), follows its redirect to the problem's new name, and asks for the user's own submission there. Only the final address is used, nothing of the page. No new permission, no new data type and no new server.

New in 2.2.2:
- GeeksforGeeks answers "no access" for some solved problems. Its course pages name the course in their requests. When the user opens such a problem in a course, `webRequest.onCompleted` reads the course's name from the address of the page's own request (`batch_slug`, `track_slug`), keeps it in local storage, and the extension asks for the user's submission with it. It uses only the access the user's account has: if GeeksforGeeks refuses there too, the extension stops asking. No new permission, no new data type and no new server.

New in 2.2.1:
- A fix only. When GeeksforGeeks refuses to show one of the user's submissions (401 or 403), the rest of the import goes on. After a few refusals in a row the extension stops asking for a while. No new permission, no new data type and no new server.

Since 2.1.0 (new in 2.2.0):
- A new look for the popup and the options page, with a light and a dark theme. `public/theme.js` is a small script in the head of both pages that reads the picked theme from `localStorage`, so that nothing flashes. It loads nothing.
- The popup can switch a platform on and take its username. The host permission is still optional and asked for in that click. The background page switches the platform on once `permissions.onAdded` says that access was given, because the popup may close while Firefox asks.
- Requests to the optional platforms are tried again after an outage, at most twice. For GeeksforGeeks there is a second address on the same domain, `practiceapiorigin.geeksforgeeks.org`.
- When a site shows a check for a person, the extension stops and asks the user to open the site. It makes no attempt to pass the check.
- No new permission, no new data type and no new server.

Since 2.0.1 (new in 2.1.0):
- Two optional host permissions, `https://cses.fi/*` and `https://*.geeksforgeeks.org/*`. Each is asked for only when the user switches that platform on. They are used to read the user's own solved problems and accepted code with the sign-in the browser already has. GeeksforGeeks keeps problems and submissions on different subdomains, which is why the pattern covers them.
- Without an API key, Codeforces code is read from the user's own submission pages. If Codeforces shows its check for a person, the extension stops and asks the user to open the page. It makes no attempt to pass the check.
- A small table of solved problems can be kept in the README of the user's repository, between two comment marks. It is on for new setups and off for people who update.
- The files of the portfolio website (`template/`) are new. As before, they are written to the repository as text and never run by the extension.
- No new required permission, no new data type, and no new server.

Since 2.0.1:
- Sign-in now goes through our GitHub App, with `identity.launchWebAuthFlow`, PKCE and a state value. That is why the `identity` permission is new. The user picks the repositories on GitHub. The App may read and write files in them, and read their metadata and deployment status.
- GitHub requires the App's secret to issue a token, and the extension holds no secret. So it sends the one-time code to https://solvecommit.vercel.app/api/github/token, and later the refresh token to `/refresh` and, on log out, the token to `/revoke`. The function adds the secret, passes the request on to GitHub and stores and logs nothing. Its source is public: https://github.com/theTyai/SolveCommit/tree/main/web/api/github. Nothing else is sent to that server.
- GitHub's device flow, where the user pastes a code, stays for "Allow private repositories" on older sign-ins, and as a fallback. Its scope is `public_repo`, or `repo` after that button.

Since 2.0.0:
- After the user chooses a repository, their history is imported into it, and the text files of a portfolio website, packed in the extension (`template/` in the sources), are written to its `site/` folder. The extension never runs them. For people who update from version 1, this only happens when they press the button.
- The profile in `solvecommit.json` starts with the user's GitHub name and usernames. Firefox asks for the optional data permission `personallyIdentifyingInfo` when a repository is chosen. Without it, no name is written.
- The other platforms and github.com are optional host permissions, asked for when they are needed.

The package is built with WXT and Vite. To reproduce it from the sources zip, with Node.js 22 or newer: `npm ci`, then `npm run build:firefox`. The result is `build/firefox-mv3`. Code is bundled and minified by the build, not obfuscated, and no code is loaded from the network to run.
