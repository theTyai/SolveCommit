/** What each platform's page says. The comparison on /platforms is made from the same facts, so the two can't disagree. */
import { mark } from "./marks.js";

export const PLATFORMS = {
  leetcode: {
    name: "LeetCode",
    lead: "Every accepted LeetCode solution, filed under its real problem number with its runtime and how it compares.",
    needs: "Your sign-in on leetcode.com in this browser",
    history: "Every problem with an accepted submission that LeetCode still lists",
    fresh: "Within about a minute of the verdict",
    details: "Difficulty, topics, runtime, memory and percentiles",
    contests: "Wait until the contest is over",
    left: "Submissions LeetCode no longer lists",
    folder: "leetcode/0746-min-cost-climbing-stairs/",
    steps: [
      "Sign in to LeetCode in your browser, as you always do.",
      "In SolveCommit, leave LeetCode switched on and press <b>Start the import</b>.",
      "Solve something. The commit appears in your repository by itself.",
    ],
    asks: [
      [
        "Do I have to keep the LeetCode tab open?",
        "No. The extension compares your history with your repository, so a tab closed too early costs nothing. The browser has to be open.",
      ],
      [
        "Does it work next to LeetHub?",
        "Turn LeetHub off, or both save every solution. Folders LeetHub made count as saved until you solve the problem again.",
      ],
    ],
  },
  codeforces: {
    name: "Codeforces",
    lead: "Your accepted contest and problemset solutions, with the rating and tags of every problem.",
    needs: "Your handle. An API key of your own is recommended",
    history: "Every accepted contest and problemset submission",
    fresh: "A minute or so after the verdict",
    details: "Rating, tags, time and memory",
    contests: "Wait until the contest is over, system tests included",
    left: "Gym and group problems",
    folder: "codeforces/1352A-sum-of-round-numbers/",
    steps: [
      'Make an API key at <a href="https://codeforces.com/settings/api">codeforces.com/settings/api</a>.',
      "In SolveCommit, switch Codeforces on, write your handle, and paste the key and secret.",
      "Your browser asks for access to codeforces.com. Allow it, and the import starts.",
    ],
    asks: [
      [
        "Does it work with only a handle?",
        "Sometimes. Without a key the code is read from the website, and Codeforces often stops to check that a person is there. SolveCommit doesn't get around that check: it tells you, and waits. With a key it uses the official API and always works.",
      ],
      ["What happens with the API key?", "It stays in your browser. The secret is never sent: it signs the requests on your computer."],
    ],
  },
  codechef: {
    name: "CodeChef",
    lead: "Full-mark CodeChef solutions from practice, courses and contests, saved soon after the verdict.",
    needs: "Your username and your sign-in on codechef.com in this browser",
    history: "Every full-mark solution CodeChef shows you",
    fresh: "About half a minute after the verdict",
    details: "Difficulty rating, topics, time and memory",
    contests: "Wait until the contest is over",
    left: "Partly accepted solutions",
    folder: "codechef/FLOW001-add-two-numbers/",
    steps: [
      "Sign in to CodeChef in your browser.",
      "In SolveCommit, switch CodeChef on and write your username.",
      "Allow access to codechef.com when your browser asks.",
    ],
    asks: [
      [
        "Why do I have to stay signed in?",
        "CodeChef hides some solutions from everyone but you. SolveCommit tells you when it is signed out, and picks up what it missed later.",
      ],
      ["It says CodeChef asked to slow down.", "Nothing is broken. It waits as long as CodeChef asks and then carries on by itself."],
    ],
  },
  cses: {
    name: "CSES",
    isNew: true,
    lead: "Work through the CSES Problem Set and keep every accepted solution, sorted by its section.",
    needs: "Your sign-in on cses.fi in this browser",
    history: "Every problem marked as solved in the CSES Problem Set",
    fresh: "About a minute after the verdict",
    details: "Section of the problem set, language and time",
    contests: "The problem set has none",
    left: "Courses and contests on CSES",
    folder: "cses/1068-weird-algorithm/",
    steps: [
      "Sign in to CSES in your browser.",
      "In SolveCommit, switch CSES on. There is no username to write.",
      "Allow access to cses.fi when your browser asks.",
    ],
    asks: [
      [
        "Why do CSES problems have no difficulty?",
        "CSES doesn't give one, and SolveCommit doesn't make one up. They are listed by section instead, such as Graph Algorithms.",
      ],
      [
        "How fast is the first import?",
        "It reads one page at a time, with pauses, to be gentle to the site. A few hundred problems can take a while, and it carries on after a restart.",
      ],
    ],
  },
  geeksforgeeks: {
    name: "GeeksforGeeks",
    isNew: true,
    lead: "Accepted solutions from GeeksforGeeks practice, with difficulty and topics.",
    needs: "Your username and your sign-in on geeksforgeeks.org in this browser",
    history: "Every practice problem marked as solved",
    fresh: "About a minute after the verdict",
    details: "Difficulty, topics and language",
    contests: "Not told apart from practice",
    left: "Quizzes and courses",
    folder: "geeksforgeeks/701889-missing-in-array/",
    steps: [
      "Sign in to GeeksforGeeks in your browser.",
      "In SolveCommit, switch GeeksforGeeks on and write your username.",
      "Allow access to geeksforgeeks.org when your browser asks.",
    ],
    asks: [
      [
        "What if GeeksforGeeks changes its site?",
        "It has no official way to read your submissions, so SolveCommit asks the same addresses its own pages use, and has a second one for each. If all of them change, it stops and tells you, and an update picks up what is missing.",
      ],
      [
        "Why does it ask for all of geeksforgeeks.org?",
        "The problems and your submissions are on different subdomains. It only asks for this when you switch the platform on.",
      ],
    ],
  },
};

const label = (p) => (p.isNew ? "New" : "");
const tag = (p) => (label(p) ? ` <span class="ptag">${label(p)}</span>` : "");

/** One platform's page. */
export function platformPage(id) {
  const p = PLATFORMS[id];
  const facts = [
    ["What it needs", p.needs],
    ["Older solutions", p.history],
    ["New solutions", p.fresh],
    ["What is kept", p.details],
    ["Solves in a contest", p.contests],
    ["Left out", p.left],
  ];
  return `<div class="wrap doc-head"><p class="phead">${mark(id)}${tag(p)}</p><h1>${p.name} to GitHub, by itself</h1><p class="lead">${p.lead}</p></div>
<div class="wrap platform">
<section><h2>Set it up</h2><ol>${p.steps.map((s) => `<li>${s}</li>`).join("")}</ol><p>New here? The <a href="/guide">setup guide</a> starts with installing.</p>{{install}}</section>
<section><h2>What you get</h2><dl class="pfacts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
<p>Each problem has its own folder with your code, its details and a link to the problem:</p><pre class="code"><code>${p.folder}</code></pre></section>
<section><h2>Questions</h2>${p.asks.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</section>
<nav class="pothers" aria-label="Other platforms">${Object.entries(PLATFORMS)
    .filter(([other]) => other !== id)
    .map(([other, o]) => `<a href="/${other}">${mark(other)}${o.name}</a>`)
    .join("")}<a href="/platforms">Compare them all</a></nav>
</div>`;
}

/** All of them in one table. */
export function comparison() {
  const rows = [
    ["What it needs", "needs"],
    ["Older solutions", "history"],
    ["New solutions", "fresh"],
    ["What is kept", "details"],
    ["Solves in a contest", "contests"],
    ["Left out", "left"],
  ];
  const all = Object.entries(PLATFORMS);
  return `<div class="ptable" tabindex="0" role="region" aria-label="Platforms compared"><table><thead><tr><td></td>${all
    .map(([id, p]) => `<th scope="col"><a href="/${id}">${mark(id)}${p.name}</a>${tag(p)}</th>`)
    .join(
      "",
    )}</tr></thead><tbody>${rows.map(([name, key]) => `<tr><th scope="row">${name}</th>${all.map(([, p]) => `<td>${p[key]}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
