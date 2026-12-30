# Changelog

## 2.2.3 (30 December 2026)

Fixed
- GeeksforGeeks has moved some older problems to a new address and gives no access at the old one. SolveCommit now follows the move, as the browser does, and saves your solution if GeeksforGeeks lists it there.
- Problems it still can't read say why on the dashboard: which request was refused, or that the old solution isn't listed at the new address.

## 2.2.2 (30 December 2026)

Changed
- Problems that GeeksforGeeks gives you no access to are listed on their own on the dashboard, with a "Try again" button. They no longer count as missing, and aren't asked for again and again.
- If you solved one in a course, open it from there and SolveCommit asks for your solution the way the course's page does. If GeeksforGeeks shows it to you there, it is saved.

Fixed
- With only such problems left, GeeksforGeeks kept being marked as failed and tried again a minute later.

## 2.2.1 (30 December 2026)

Fixed
- One problem that GeeksforGeeks refuses to show no longer stops the import. It is left out, named on the dashboard with what GeeksforGeeks answered, and tried again later, less and less often.
- Solutions that GeeksforGeeks did show are saved even when it refuses others.
- When GeeksforGeeks turns everything away, only GeeksforGeeks is marked, with a button that opens it. The other platforms upload on, and it is left alone for a while.
- Being signed out of GeeksforGeeks is told apart from being refused.

## 2.2.0 (30 December 2026)

Added
- A light and a dark theme for the popup and the SolveCommit page. They follow your system until you pick one, with the button at the top or in Settings, Appearance.
- The popup shows your repository with its status, a small icon for every platform, and your usernames. Switch a platform on or change a username right there.
- Before setup, pick your platforms in the popup and they are switched on when setup starts.

Changed
- A new look in clear cards, in true greys instead of green and black. The portfolio website has it too: open Settings, Portfolio website to update yours.
- A short outage or a dropped connection on Codeforces, CodeChef, CSES or GeeksforGeeks is tried again after a few seconds instead of ending the sync.
- GeeksforGeeks is read from a second address when the first doesn't answer or has changed.
- CSES is still read when its pages change a little.

Fixed
- When a site wants to check that a person is there, SolveCommit says so and links to the site, instead of showing a general error.
- When nothing is found under a username, SolveCommit asks whether it is the right one.
- The links at the bottom of the popup no longer wrap.

## 2.1.0 (29 December 2026)

Added
- CSES: every problem you solved in the CSES Problem Set goes to `cses/`, with your sign-in on cses.fi.
- GeeksforGeeks: solved practice problems go to `geeksforgeeks/`.
- A switch for every platform in the popup, and links to report a problem or suggest a feature.
- A summary of your solved problems in your repository's README, between two marks. Your own text stays. It is on for new setups, and a switch under Settings, Syncing for everyone else.
- The portfolio website has a dark and a light theme, a picture to share, a résumé view to print, a monthly goal, and a filter by year.
- Codeforces can be tried with only a handle. Codeforces often checks for a person before it shows code, so an API key stays the reliable way.

Changed
- Setup is one screen: choose the repository and the platforms, then press one button. When SolveCommit has no access to a repository yet, GitHub's page for that opens by itself, and if there is only one it is picked.
- The portfolio website has a new design. Its front page shows your streak, your month and every platform.
- Your repository is read faster, and each platform only reads its own folder.
- The website isn't updated by itself: open Settings, Portfolio website.

## 2.0.1 (27 December 2026)

Added
- Continue with GitHub is one click: approve on GitHub and you are back, without a code to paste. SolveCommit can only use the repositories you pick there, public or private.
- If you are signed in already, nothing changes. To switch, press Disconnect GitHub in Settings and continue with GitHub again. Your settings stay.

Fixed
- The steps at the top show GitHub while you sign in.

## 2.0.0 (27 December 2026)

Added
- One path from start to finish: Continue with GitHub, choose a repository, your history is imported, and your portfolio website is ready to deploy.
- Choose your repository from a list with its description, visibility and branch, or create a new one without leaving SolveCommit.
- Your history is imported by itself after you choose a repository, with a page that shows every step. It carries on after a restart or a lost connection.
- A dashboard with your sync status, the last six months, each platform, your latest solutions, recent activity and your website.
- The portfolio website is added by itself for new repositories, under your own GitHub name.
- The website has new pages: Activity, Problems with search, filters and sorting, a page for every solution with its code, and Statistics.
- A guide for deploying the website with Vercel, with a checklist.
- Private repositories work without making a token.
- Settings for automatic sync, retrying, Disconnect GitHub and Log out.
- Sign-in through a GitHub App is built in, for a later version: one click, and only the repositories you pick.

Changed
- There is no field for pasting a token any more. A token you use already keeps working, and you can switch to GitHub's sign-in in Settings.
- Status is now one word: Synced, Syncing, Pending or Failed.
- The website updates with one click if you didn't change its files. If you did, SolveCommit lists them and asks first.
- If you used SolveCommit before, nothing is imported or added to your repository until you ask for it.

Fixed
- The latest solutions are listed by when you solved them, not by when they were uploaded.
- An archived repository is refused before anything is written.

## 1.4.0 (24 December 2026)

Added
- CodeChef is fully supported.
- A CodeChef solve is saved within about half a minute of its verdict.
- Projects from CodeChef's practice courses are saved as normal files, such as `solution.java`.

Fixed
- CodeChef problems solved inside a practice course were left out. Your history is read once more after this update, and the missing ones are added.
- When CodeChef hides some of your solutions because you are signed out, or signed in as someone else, SolveCommit now says so instead of leaving them out.
- A CodeChef username that doesn't exist is noticed.
- Solves are held for every kind of CodeChef contest until it ends, also when it is extended.
- If CodeChef changes its site, the sync stops with a clear message instead of missing solves.

## 1.3.3 (24 December 2026)

Added
- The setup page links to the website, the questions page, the privacy policy and a place to report problems.
- The portfolio site has a small "Built with SolveCommit" link at the bottom.

## 1.3.2 (23 December 2026)

Added
- Your profile: a name, a line about you, a picture and links to your LeetCode, Codeforces, CodeChef, GitHub, LinkedIn, X and website, shown at the top of your portfolio site. It is optional and saved to your own repo.

Changed
- The portfolio site now says SolveCommit everywhere and has its icon. If you added the site before, press "Check for a newer version" under Your site on the setup page.

## 1.3.1 (23 December 2026)

Changed
- A new solve is committed as soon as it is read, in a commit of its own.
- Older solves, such as an import, go up with at most 5 problems per commit. Before, it was 50.

Fixed
- A large import could stop because GitHub timed out. If GitHub is slow, the push is now made smaller and tried again.
- Files that are already on GitHub with the same content are not committed again.

## 1.3.0 (23 December 2026)

Changed
- New name and logo: GrindStuck Sync is now SolveCommit. Your settings, repo and progress stay as they are.
- "Add the GrindStuck site" is now "Add the portfolio site". It adds the same site.

## 1.2.0 (23 December 2026)

Added
- Setup in four steps (connect GitHub, choose a repo, pick platforms, import history), each showing its status.
- Connect GitHub with a short code (GitHub's OAuth device flow). A pasted token still works, under Advanced.
- Pick the repo from a list. An empty repo gets a README.
- Add the GrindStuck site to your repo from the setup page, and put it online with Vercel. The site shows all three platforms.
- An optional address for your site, opened by "View my site" in the popup.
- In the popup: a button that fixes each error, help, version and what's new.
- Reconnect or disconnect GitHub without losing the repo, platforms or progress.

Changed
- The popup and the setup page share one dark design with the GrindStuck site. The popup shows every platform the same way.
- Saving settings no longer reads your whole LeetCode history again, unless the repo changed.
- Settings from 1.0 and 1.1 carry over. Nothing has to be set up again.
- The browser is asked for access to github.com only when Connect GitHub is used.
- Published versions no longer write to the browser console.

Fixed
- A first import from Codeforces or CodeChef was committed as "from LeetCode".
- "Last pushed" lists all platforms. Before, five LeetCode solves hid the others.
- Disconnecting, or choosing another repo or account, stops a sync that is under way.
- A deleted or read-only repo is reported as that, with a button to the repo step, not as an ended GitHub sign-in. A renamed repo is followed.
- Signed in to LeetCode with another account: Save under "Pick your platforms" switches to it.
- Waiting because CodeChef asked us to slow down no longer shows as "Sync stopped".
- An unexpected error on one platform no longer holds up the others, and shows even with LeetCode switched off.

## 1.1.0 (22 December 2026)

- Codeforces, with the user's own API key.
- CodeChef, with the user's sign-in.
- Each platform has its own record, folder and import button.

## 1.0.0 (18 December 2026)

- First release: LeetCode to GitHub, one folder per problem.
