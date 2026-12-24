# SolveCommit privacy policy

Last updated: 24 December 2026

SolveCommit copies your accepted LeetCode solutions, and if you switch them on your Codeforces and CodeChef solutions, into a GitHub repository that you choose. This page says what it touches and where that goes.

## What it reads

- **From leetcode.com**, using the LeetCode sign-in you already have in this browser: your username, your submission history (submission id, time, status, problem), and for accepted submissions the code, language, runtime and memory figures. It also reads public details about each problem: number, title, difficulty, topics and acceptance rate.
- **From codeforces.com**, only if you switch Codeforces on: your submission list (id, time, verdict, problem, language, time and memory used) and the code of your accepted submissions, through the official Codeforces API with the API key you paste in. The key's secret is never sent: it only signs the requests. It also reads the public list of contests, to hold solves from a contest that is still running.
- **From codechef.com**, only if you switch CodeChef on, using the CodeChef sign-in you already have in this browser: which username is signed in, your submissions list, and for accepted submissions the code, language, time and memory figures. It also reads public details about each problem (name, difficulty rating, tags) and the start and end time of contests you solved something in, to hold solves until the contest is over.
- **From api.github.com**, using your GitHub connection: your GitHub username, name and numeric id (to sign commits), the names of repositories you can write to (to suggest them during setup) and the files in the repository you picked.
- **From github.com**, only while you use Connect GitHub: the sign-in code and the token GitHub issues once you approve. You enter the code on GitHub's own page. The extension never sees your password. It reads no other page on github.com.

It does not read pages you browse, your passwords, other tabs, or anything on any other site. It watches requests to leetcode.com, and to codeforces.com and codechef.com once you switch them on, only to notice that a submission was made, so it can sync soon after. It does not change those requests or read what is in them. On codechef.com it takes the submission's number from the address, to save that solution. Access to codeforces.com and codechef.com is only asked for when you switch that site on, and access to github.com only when you press Connect GitHub.

## Where it goes

- Your solutions and their stats are sent **only to GitHub**, into the repository you picked, using your GitHub connection.
- Nothing is sent to the extension's author or to any other server. There is no analytics, tracking, advertising, or crash reporting.
- If you press "Add the portfolio site", the site's files, which come with the extension, are written into the `site/` folder of the repository you picked, and nowhere else. Files that are already there are only replaced after you agree.
- If you press "Save profile", what you filled in (name, a line about you, picture address and profile links) is written to `solvecommit.json` in that repository. If the repository or your site is public, everyone can see it. Nothing is saved until you press the button, and every field can be left empty.
- The portfolio site is yours and runs on your own hosting. When someone opens it, their browser loads your picture from GitHub or the address you gave. When it is built and your profile has a Codeforces handle, it asks Codeforces for that handle's public rating.

## What is stored

In the browser's local extension storage, on this computer only (not synced to a Google, Microsoft or Mozilla account):

- your settings: repository name, GitHub token and username, time zone, whether you added the site, the address of your site if you enter one, the name on your profile if you save one, LeetCode username, and for the sites you switch on your Codeforces handle, API key and secret, and CodeChef username;
- the sync's working state: ids and times of your accepted submissions, cached problem details, and which problems are up to date on GitHub.

Removing the extension deletes all of it. Disconnect on the setup page deletes the GitHub token from the browser. You can revoke access at any time at https://github.com/settings/applications (Connect GitHub) or https://github.com/settings/personal-access-tokens (a token), and a Codeforces API key at https://codeforces.com/settings/api.

## Sharing

The extension does not sell or share any data. Whether the repository is public is your choice on GitHub. If it is public, your solutions are visible to anyone there.

SolveCommit's use of the information it receives follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Your data is used only to save your solutions, your profile and your site to your repository. Nobody else reads it, and it is never used for ads or to judge credit.

## Contact

Website: https://solvecommit.vercel.app. Open an issue at https://github.com/theTyai/SolveCommit/issues.
