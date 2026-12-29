# Portfolio website

A complete website that shows the coding problems you solved. SolveCommit put it here, and it is yours to change. It needs nothing from SolveCommit to build or run.

- **Overview:** your profile, a heatmap of every day, your streak and monthly goal, your platforms and your newest solutions
- **Dark and light:** it follows the visitor's system, and a button in the header switches
- **Share:** a picture with your numbers to download, in the theme that is on
- **Résumé view:** everything on one sheet, to print or save as PDF
- **Activity:** any day or month, with what you solved then
- **Problems:** all of them, with search, filters for platform, difficulty, topic, language and year, and sorting
- **A page for every problem:** your solution, runtime, memory, topics and every day you solved it
- **Topics** and **Statistics:** difficulty, ratings, languages, topics and months, for all platforms or one of them

[DEPLOY.md](DEPLOY.md) explains how to put it online.

## Where the content comes from

`scripts/build-data.mjs` runs before every build. It reads `leetcode/`, `codeforces/`, `codechef/`, `cses/`, `geeksforgeeks/` and `solvecommit.json` at the top of this repository, and writes `public/data/`. That folder is generated, so it is not in git. Nothing is made up: what a platform doesn't tell is left out.

## Change it

`solvecommit.json`, at the top of the repository, holds your profile. SolveCommit's settings page edits it, or you can. Every part is optional:

```json
{
  "name": "Your name",
  "bio": "One line about you",
  "github": "your-name",
  "leetcode": "your-name",
  "linkedin": "https://www.linkedin.com/in/your-name",
  "website": "https://your-name.com",
  "goal": 30,
  "site": {
    "title": "My coding journey",
    "showCode": true,
    "timeZone": "Asia/Kolkata"
  }
}
```

- `goal`: how many new problems you want to solve each month. The front page shows how far you are.
- `site.title`: the name at the top and in the browser tab. Your name if you leave it out.
- `site.showCode`: `false` leaves your code off the website. It then only links to GitHub.
- `site.timeZone`: when a day starts. Without it, days start at 00:00 UTC, as on LeetCode.

The colours of both themes are at the top of `src/styles.css`. Pages are in `src/pages`, their parts in `src/parts`. When SolveCommit has a newer version of this website it asks before replacing a file you changed.

## Run it on your computer

Needs Node.js 22 or newer.

```
npm ci
npm run dev
npm test
```
