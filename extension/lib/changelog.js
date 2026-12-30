/** What's new, as shown on the Help page. Newest first. The full story is in CHANGELOG.md. */
export const changelog = [
  {
    version: '2.2.3',
    date: '2026-12-30',
    changes: [
      'GeeksforGeeks moved some older problems to a new address. SolveCommit follows, and saves your solution if it is listed there.',
      'The dashboard says why a GeeksforGeeks problem could not be read.',
    ],
  },
  {
    version: '2.2.2',
    date: '2026-12-30',
    changes: [
      'Problems GeeksforGeeks gives you no access to have their own list on the dashboard. They no longer count as missing or stop the sync.',
      'If you solved one in a course, open it there, and SolveCommit tries to save it the way the course page reads it.',
    ],
  },
  {
    version: '2.2.1',
    date: '2026-12-30',
    changes: [
      'A problem GeeksforGeeks refuses to show no longer stops the import. The others are saved, and that one is tried again later.',
      'When GeeksforGeeks refuses, SolveCommit says what it answered and leaves your other platforms alone.',
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-30',
    changes: [
      'A new look in clear cards, with a light and a dark theme. It follows your system until you pick one.',
      'The popup shows your repository, an icon for every platform and your usernames. Switch platforms on and change usernames right there.',
      'CodeChef, CSES and GeeksforGeeks carry on through short outages and small changes on their sites.',
      'Clearer messages when a site checks for a person, or when a username may be wrong.',
      'The portfolio website has the new look too. Update it in Settings, Portfolio website.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-29',
    changes: [
      'Two new platforms: CSES and GeeksforGeeks. Switch them on in Settings, Platforms, or in the popup.',
      'Setup is one screen: your repository and your platforms, with one button.',
      'A switch for every platform in the popup, and links to report a problem or suggest a feature.',
      'The portfolio website has a new design with a dark and a light theme, a picture to share, a résumé view and a monthly goal. Update it in Settings, Portfolio website.',
      'A summary of your solved problems for the README of your repository. Switch it on in Settings, Syncing.',
      'Codeforces can be tried with only a handle. An API key is still the reliable way.',
    ],
  },
  {
    version: '2.0.1',
    date: '2026-12-27',
    changes: [
      'Continue with GitHub is one click now. There is no code to paste, and you choose which repositories SolveCommit may use.',
      'Already signed in? Nothing changes. To switch, press Disconnect GitHub in Settings and continue with GitHub again. Your settings stay.',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-27',
    changes: [
      'A new start: continue with GitHub, choose or create a repository, and your history is imported by itself.',
      'A dashboard shows your sync status, platforms, latest solutions and recent activity.',
      'The portfolio website has new pages for activity, problems, statistics and every single solution. If you added it before, update it in Settings, Portfolio website.',
      'A guide takes you through putting your portfolio online.',
      'Private repositories work without making a token.',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-24',
    changes: [
      'CodeChef is fully supported. A new solve is saved within about half a minute of its verdict.',
      'CodeChef problems solved in a practice course were left out. They are now found and added by themselves.',
      'SolveCommit tells you when CodeChef hides solutions because you are signed out.',
    ],
  },
  {
    version: '1.3.3',
    date: '2026-12-24',
    changes: ['The setup page links to the website, the questions page, the privacy policy and a place to report problems.'],
  },
  {
    version: '1.3.2',
    date: '2026-12-23',
    changes: [
      'Add your name, picture and profile links to your portfolio site, under Your profile on the setup page.',
      'The portfolio site is now named SolveCommit too. Press "Check for a newer version" on the setup page to update yours.',
    ],
  },
  {
    version: '1.3.1',
    date: '2026-12-23',
    changes: [
      'A new solve is committed as soon as it is read. Older ones go up with at most 5 problems per commit.',
      'A large import no longer stops when GitHub is slow.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-23',
    changes: ['New name and logo: GrindStuck Sync is now SolveCommit. Your settings and progress stay as they are.'],
  },
  {
    version: '1.2.0',
    date: '2026-12-23',
    changes: [
      'Setup is now four short steps, each showing whether it is done.',
      'Connect GitHub with a short code. Pasting a token still works, under Advanced.',
      'Pick your repo from a list, and add the GrindStuck site to it to put your solutions online.',
      'The popup shows every platform the same way, with a button that fixes what went wrong.',
      'Last pushed lists all platforms, and disconnecting stops a running sync.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-22',
    changes: [
      'Codeforces, with your own API key.',
      'CodeChef, with your sign-in.',
      'Saves PostgreSQL and other new languages with the right file type.',
    ],
  },
  { version: '1.0.0', date: '2026-12-18', changes: ['First release: LeetCode to GitHub, one folder per problem.'] },
];
