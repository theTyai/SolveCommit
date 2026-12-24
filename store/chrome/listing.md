# Store listing tab

The name, the summary and the version come from the package. You can't type them here.

## Description

```text
SolveCommit saves every accepted solution from LeetCode, Codeforces and CodeChef to a GitHub repository of your own.

Setup is four short steps: connect GitHub with a code, choose a repo, pick your platforms, import your history. After that there is nothing to do. (CodeChef is experimental.)

Want to show them? One button adds the portfolio site to your repo: a heatmap, streaks and topics, which you put online with a free Vercel account. The site shows all three platforms.

Every problem gets one folder, leetcode/0746-min-cost-climbing-stairs/, holding:
- your latest accepted solution (solution.cpp, solution.py, solution.sql, …)
- meta.json with the title, difficulty, topics, language, runtime, memory and how they compare, and when you solved it
- a short README with a link to the problem

Solve it again and the folder is updated, so the repo always shows your best and latest work, not a pile of attempts.

It doesn't rely on catching the Submit button. It compares your LeetCode history with the repo and pushes the difference, after each submission, every 30 minutes and when the browser starts. Close the tab straight after submitting, lose your connection, or restart the browser: the solve still arrives.

- Imports your older solves when you ask, one folder per problem
- Holds contest solves until the contest is over
- Shows "solved on LeetCode" next to "up to date on GitHub", so you can see nothing is missing
- Uses LeetCode's own problem numbers
- Works with any language LeetCode offers
- Codeforces (with your own API key) and CodeChef (with your sign-in) go to their own folders, codeforces/1352A-sum-of-round-numbers/ and codechef/FLOW001-add-two-numbers/

There is no SolveCommit server. Your GitHub token stays in this browser and is sent only to GitHub. A Codeforces API key is used only to sign requests to Codeforces. Nothing is sent anywhere else. No tracking.
```

## Category

Developer Tools

## Language

English

## Pictures

| Field | File |
|---|---|
| Store icon | `store-icon-128.png` |
| Screenshots, in this order | `screenshot-1-popup.png` to `screenshot-5-activity.png` |
| Small promo tile | `promo-small-440x280.png` |
| Marquee promo tile | `promo-marquee-1400x560.png` |
| Video | leave empty |

## Links

| Field | Value |
|---|---|
| Official URL | None |
| Homepage URL | `https://solvecommit.vercel.app` |
| Support URL | `https://github.com/theTyai/SolveCommit/issues` |
| Mature content | No |

# Distribution tab

Free of charge, visibility Public, all regions.

# Test instructions tab

Optional. Leave the username and password empty and paste this:

```text
No account of ours is needed: SolveCommit has no server. You need a GitHub account and a LeetCode account.
1. Install. The setup page opens. Press Connect GitHub, enter the code on GitHub and approve. Or open Advanced and paste a fine-grained GitHub token with Contents: Read and write on one repository.
2. Choose a repository, then save the platforms step with LeetCode on.
3. Sign in to leetcode.com in the same browser and submit an accepted solution to any problem.
4. Within about a minute the solution is in the repository under leetcode/, and the popup shows it.
Codeforces and CodeChef are optional and ask for access when switched on.
```
