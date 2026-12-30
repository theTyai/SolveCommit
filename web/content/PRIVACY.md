# SolveCommit privacy policy

Last updated: 30 December 2026

SolveCommit copies your accepted LeetCode solutions, and if you switch them on your Codeforces, CodeChef, CSES and GeeksforGeeks solutions, into a GitHub repository that you choose. This page says what it touches and where that goes.

## What it reads

- **From leetcode.com**, using the LeetCode sign-in you already have in this browser: your username, your submission history (submission id, time, status, problem), and for accepted submissions the code, language, runtime and memory figures. It also reads public details about each problem: number, title, difficulty, topics and acceptance rate.
- **From codeforces.com**, only if you switch Codeforces on: your submission list (id, time, verdict, problem, language, time and memory used) and the code of your accepted submissions, through the official Codeforces API with the API key you paste in. Without a key, the code is read from your own submission pages, using the Codeforces sign-in in this browser. The key's secret is never sent: it only signs the requests. It also reads the public list of contests, to hold solves from a contest that is still running.
- **From codechef.com**, only if you switch CodeChef on, using the CodeChef sign-in you already have in this browser: which username is signed in, your submissions list, and for accepted submissions the code, language, time and memory figures. It also reads public details about each problem (name, difficulty rating, tags) and the start and end time of contests you solved something in, to hold solves until the contest is over.
- **From cses.fi**, only if you switch CSES on, using the CSES sign-in you already have in this browser: which username is signed in, the list of problems with the ones you solved, and for accepted submissions the code, language, time and test times.
- **From geeksforgeeks.org**, only if you switch GeeksforGeeks on, using the sign-in you already have in this browser: the list of problems you solved, your submissions to them, and for accepted ones the code and language. It also reads public details about each problem (name, difficulty, topics). When you open a problem inside a GeeksforGeeks course, it notes the course's name from the address of the page's request, only in this browser, to read your solution there.
- **From api.github.com**, using your GitHub sign-in: your username, name, picture address and numeric id (to show who is signed in and to sign commits), the repositories you can write to with their description and visibility (to let you choose one), the files in the repository you chose, and whether its last deployment worked.
- **From github.com**, only while you sign in: the token GitHub issues once you approve. You approve on GitHub's own page. The extension never sees your password and reads no other page there.

It does not read pages you browse, your passwords, other tabs, or anything on any other site. It watches requests to leetcode.com, and to the other platforms once you switch them on, only to notice that a submission was made, so it can sync soon after. It does not change those requests or read what is in them. On codechef.com and cses.fi it takes the submission's number from the address, to save that solution. Access to codeforces.com, codechef.com, cses.fi and geeksforgeeks.org is only asked for when you switch that site on, and access to github.com only when you sign in.

## Where it goes

- Your solutions and their stats are sent **only to GitHub**, into the repository you picked, using your GitHub connection.
- Your solutions, history and profile are never sent to the extension's author or to any other server. There is no analytics, tracking, advertising, or crash reporting.
- **Signing in** works in one of two ways, depending on the version you have. With a code that you paste on GitHub, the extension talks only to GitHub. With one click, GitHub requires a secret that an extension can't keep, so a small function of ours at solvecommit.vercel.app adds it. What passes through it: GitHub's one-time sign-in code, the token GitHub answers with, the refresh token when a sign-in is renewed every few hours, and the token once more when you disconnect, to have GitHub cancel it. The function passes these on and doesn't store or log them. Like any website, its host, Vercel, sees the time and the IP address of a request.
- **A summary in the README** of that repository, if it is switched on: how many problems you solved on each platform. It is on when you set SolveCommit up from version 2.1, and you can switch it off in Settings, which takes it out again.
- **The portfolio website**, whose files come with the extension, is written into the `site/` folder of the repository when you choose it. If you used SolveCommit before version 2, that happens only when you press the button. Files that you changed are only replaced after you agree.
- **Your profile** is written to `solvecommit.json` in that repository: when you choose it, your GitHub name and username and the usernames on the platforms you switched on, and later what you fill in under Profile. If the repository or your website is public, everyone can see it. You can change or empty every field. In Firefox this first profile is only written if you allow it when asked.
- The website is yours and runs on your own hosting. When someone opens it, their browser loads your picture from GitHub or the address you gave, and remembers their choice of a dark or light theme in that browser only. When it is built and your profile has a Codeforces handle, it asks Codeforces for that handle's public rating.

## What is stored

In the browser's local extension storage, on this computer only (not synced to a Google, Microsoft or Mozilla account):

- your settings: repository name, GitHub token (with its refresh token and end date, if it has one), GitHub username, name and picture address, time zone, the state of your website, its address if you enter one, the steps you ticked in the deploy guide, LeetCode username, and for the sites you switch on your Codeforces handle, API key and secret, your CodeChef and GeeksforGeeks usernames, and which CSES account the record belongs to;
- the sync's working state: ids and times of your accepted submissions, cached problem details, which problems are up to date on GitHub, and the last 30 things SolveCommit did;
- on its own pages, the theme you picked and the platforms you picked before setup.

Other websites and extensions can't read this storage. It isn't encrypted, so someone who can use your browser profile can.

Removing the extension deletes all of it, and so does **Log out** in Settings. **Disconnect GitHub** deletes only the GitHub token. You can withdraw access at any time on GitHub, at https://github.com/settings/applications or https://github.com/settings/apps/authorizations, a token you made yourself at https://github.com/settings/personal-access-tokens, and a Codeforces API key at https://codeforces.com/settings/api.

## Sharing

The extension does not sell or share any data. Whether the repository is public is your choice on GitHub. If it is public, your solutions are visible to anyone there.

SolveCommit's use of the information it receives follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Your data is used only to save your solutions, your profile and your site to your repository. Nobody else reads it, and it is never used for ads or to judge credit.

## Contact

Website: https://solvecommit.vercel.app. Open an issue at https://github.com/theTyai/SolveCommit/issues.
