/**
 * Every word the extension shows, in one place. To translate it, copy this file and pick one by browser language.
 * Entries are plain text, or functions where a name or a number goes in. HTML pages use them through data-t="setup.title".
 * Text that is written into the repo (commit messages, READMEs) is in format.js, because it is data and must not vary.
 */
const problems = (n) => `${n} ${n === 1 ? 'problem' : 'problems'}`;

export const strings = {
  app: { name: 'SolveCommit' },

  errors: {
    unreachable: (name) => `Can't reach ${name}. Will try again.`,
    http: (name, status) => `${name} answered with error ${status}. Will try again.`,
    slowDown: (name) => `${name} asked us to slow down. Will continue on its own.`,
    unexpected: (message) => `Unexpected error: ${message}`,
    unknown: 'Something went wrong. Will try again.',
  },

  github: {
    tokenEnded: 'GitHub no longer accepts the token. It may have expired. Add a new one in settings.',
    signInEnded: 'GitHub no longer accepts this sign-in. It may have been revoked. Connect GitHub again.',
    cannotWrite: (repo) => `The token can't write to ${repo}. It needs "Contents: Read and write" for that repo.`,
    signInCannotWrite: (repo) => `Your GitHub account can't write to ${repo}. Pick a repo you own, or ask its owner for access.`,
    cannotSee: (repo) => `The token can't see ${repo}. Check the name, and that the token includes this repo.`,
    signInCannotSee: (repo) =>
      `Your GitHub sign-in can't see ${repo}. Check the name. For a private repo, connect with a token instead (step 1, Advanced).`,
    empty: (repo) => `${repo} is empty. Add a README on GitHub first, then sync again.`,
    tooManyFiles: (repo) => `${repo} has too many files for GitHub to list.`,
    slow: 'GitHub took too long to answer. Will try again with a smaller push.',
    commitFailed: (status) => `GitHub didn't accept the commit (error ${status}). Will try again.`,
    refused: (message) => `GitHub refused the push: ${message}`,
  },

  leetcode: {
    unreadable: (why) => `LeetCode's answer wasn't readable${why ? `: ${why}` : ''}.`,
    noHistory: "LeetCode didn't return your submission history. Will try again.",
    noDetails: (slug) => `LeetCode has no details for "${slug}"`,
    noCode: "LeetCode didn't return the code",
  },

  codeforces: {
    otherAccount: (handle) => `The Codeforces API key belongs to another account than "${handle}". Fix the handle or the key in settings.`,
    badKey: 'Codeforces does not accept the API key and secret. Check them in settings, or make a new key.',
    noUser: (handle) => `There is no Codeforces account called "${handle}". Fix the handle in settings.`,
    said: (comment) => `Codeforces said: ${comment}`,
    incomplete: 'Add your Codeforces handle, API key and secret in settings.',
    noDetails: (problem) => `No details for ${problem} yet. They come with the next history read`,
    noCode: "Codeforces didn't send the code of this submission",
    checking: 'Checking your Codeforces API key',
  },

  codechef: {
    slowDown: 'CodeChef asked us to slow down. Carrying on by itself.',
    unreadable: 'CodeChef seems to have changed its site, so your solves there have to wait for an update of SolveCommit. Nothing is lost.',
    incomplete: 'Add your CodeChef username in settings.',
    noUser: (handle) => `CodeChef has no user called "${handle}". Fix it in settings.`,
    signIn: (handle) => `Sign in to CodeChef in this browser as "${handle}". Nothing is lost: missed solves are picked up after that.`,
    otherUser: (user, handle) =>
      `You are signed in to CodeChef as "${user}", but your settings say "${handle}". Sign in as "${handle}", or change the username in settings.`,
    noCode: (why, handle) => `CodeChef didn't return the code${why ? ` (${why})` : ''}. Check that you're signed in as ${handle}`,
  },

  sync: {
    signIn: (name) => `Sign in to ${name} in this browser. Nothing is lost: missed solves are picked up after that.`,
    otherAccount: (name, saved, user) =>
      `You are signed in to ${name} as "${user}", but this repo is for "${saved}". Sign in as "${saved}", or press Save under Pick your platforms to switch.`,
    checkingSignIn: (name) => `Checking your ${name} sign-in`,
    readingRepo: (repo) => `Reading what is already in ${repo}`,
    readingHistory: (name) => `Reading your ${name} history`,
    readingHistorySoFar: (name, n) => `Reading your ${name} history (${n} submissions so far)`,
    checkingContests: (name) => `Checking for running ${name} contests`,
    readingSolution: (i, total, name, title) => `Reading solution ${i} of ${total} to push from ${name}: ${title}`,
    pushing: (n, done, total) => `Pushing ${problems(n)} to GitHub (${done} of ${total})`,
    starting: 'Starting the sync',
  },

  status: {
    secondsAgo: (n) => `${n} s ago`,
    minutesAgo: (n) => `${n} min ago`,
    hoursAgo: (n) => `${n} h ago`,
    checking: 'Checking for new solves',
    starting: 'Starting…',
    syncing: 'Syncing…',
    ready: 'Ready. Your next accepted solve goes to GitHub.',
    needsYou: 'Something needs your attention.',
    waitingShort: 'Waiting to carry on.',
    allSaved: (n) => `${problems(n)} saved on GitHub.`,
    toPush: (n) => `${problems(n)} still to push.`,
    upToDate: 'Up to date.',
    upToDateNew: 'Everything new is on GitHub.',
    noSolves: (name) => `No accepted solves on ${name} yet.`,
    stalled: 'Sync stopped without finishing. Press Sync now to carry on from where it was.',
    waiting: (message, time) => `${message} Trying again at ${time}.`,
    held: (n) => `${problems(n)} held until the contest ends.`,
    failedSolve: (title, message) => `${title}: ${message}. Will retry.`,
    lastStep: (step, ago) => `Last step: ${step} (${ago}).`,
    failedWhile: (step, ago, minutes) =>
      `Failed while: ${step}${ago ? ` (${ago})` : ''}. Next try on its own ${minutes ? `in ${minutes} min` : 'soon'}.`,
    reconnect: 'Reconnect GitHub',
    openSite: (name) => `Open ${name}`,
    openSettings: 'Open settings',
    checkRepo: 'Check the repo',
  },

  popup: {
    viewSite: 'View my site',
    platforms: 'Platforms',
    onGitHub: (saved, total) => `${saved} of ${total}`,
    onGitHubLabel: (name, saved, total) => `${name}: ${saved} of ${total} solved problems are on GitHub`,
    unknownCount: '–',
    import: (n) => `Import ${n} older`,
    syncNow: 'Sync now',
    syncing: 'Syncing…',
    recent: 'Last pushed',
    recentEmpty: 'Nothing pushed yet. Solve a problem and it shows up here.',
    openRepo: 'Open repo',
    settings: 'Settings',
    help: 'Help',
    updated: (version) => `Updated to ${version}. See what's new`,
    welcomeTitle: 'Your solutions, on your GitHub',
    welcome: 'Connect GitHub once. After that, every accepted solution on LeetCode, Codeforces and CodeChef is saved to your own repo.',
    setUp: 'Set up',
    finishTitle: 'Setup is almost done',
    finish: 'A few steps are left before syncing can start.',
    finishButton: 'Finish setup',
    disconnectedTitle: 'GitHub is disconnected',
    disconnected: 'Syncing is paused. Connect again and everything you solved meanwhile is picked up.',
  },

  signIn: {
    cancelled: 'Sign-in cancelled.',
    unavailable: 'GitHub sign-in is not available right now. Use a token under Advanced instead.',
    denied: 'You cancelled on GitHub, so nothing was connected. Press Connect GitHub to try again.',
    expired: 'The code ran out before it was used. Press Connect GitHub for a new one.',
  },

  site: {
    commit: 'Add the portfolio site',
  },

  profile: {
    commit: 'Update my profile',
    bad: {
      avatar: 'Write the full https:// address of a picture, or leave it empty to use your GitHub picture.',
      leetcode: "That doesn't look like a LeetCode username.",
      codeforces: "That doesn't look like a Codeforces handle.",
      codechef: "That doesn't look like a CodeChef username.",
      github: "That doesn't look like a GitHub username.",
      linkedin: 'Write the address of your LinkedIn profile, for example linkedin.com/in/your-name.',
      x: "That doesn't look like an X username.",
      website: 'Write the full address of your website, for example https://your-name.com.',
    },
  },

  repo: {
    description: 'My accepted solutions, saved by SolveCommit',
    invalid: 'Write the repo as owner/name, for example your-name/solutions.',
    badSite: 'Write the full address of your site, for example https://my-site.vercel.app, or leave it empty.',
  },

  setup: {
    pageTitle: 'Set up SolveCommit',
    skip: 'Skip to setup',
    title: 'Set up SolveCommit',
    intro: 'Your latest accepted solution to every problem, saved to a GitHub repo of your own.',
    progress: (done, total) => `${done} of ${total} steps done`,
    locked: 'Finish the steps above first',
    working: 'Checking…',

    connect: {
      title: 'Connect GitHub',
      text: 'You get a short code to enter on github.com. The extension never sees your password.',
      button: 'Connect GitHub',
      codeLabel: 'Your code',
      codeHint: 'Enter this code on GitHub and approve. This page notices by itself.',
      open: 'Copy code and open GitHub',
      copied: 'Code copied. Paste it on the GitHub page that opened.',
      cancel: 'Cancel',
      waiting: 'Waiting for you to approve on GitHub…',
      scope: 'GitHub will ask for access to your public repos, to save solutions there.',
      advanced: 'Advanced: use a token instead',
      tokenOnly: 'Connect with a GitHub token',
      advancedText: 'A fine-grained token can be limited to a single repo, and works for private repos too. The repo has to exist first.',
      makeRepo: 'Make a repo on GitHub',
      makeToken: 'Create the token on GitHub',
      list1: 'Under Repository access, pick "Only select repositories" and choose your repo.',
      list2: 'Contents is filled in as "Read and write". That is all it needs.',
      list3: 'Generate the token, copy it, and paste it here.',
      tokenLabel: 'GitHub token',
      tokenNote: 'Stored only in this browser, and sent only to GitHub.',
      tokenButton: 'Use this token',
      tokenMissing: 'Paste the token you created on GitHub.',
      needAccess: 'The browser did not allow access to GitHub, so nothing could be connected. Press the button again and choose Allow.',
      done: (login) => (login ? `Connected as ${login}` : 'Connected'),
      doneToken: (login) => (login ? `Connected as ${login}, with a token` : 'Connected with a token'),
      ended: 'Connect again',
      disconnect: 'Disconnect',
      disconnectText: 'Disconnecting deletes the token from this browser and pauses syncing. Your repo stays as it is.',
      revoke: 'Manage access on GitHub',
    },

    repo: {
      title: 'Choose your repo',
      createLink: 'No repo yet? Make one on GitHub',
      pickLabel: 'Repo',
      pickHint:
        'Owner and name, as in its GitHub address. Solutions go into their own folders; nothing else in the repo is touched. An empty repo gets a README first.',
      pick: 'Use this repo',
      done: (repo) => repo,
      trouble: (repo) => `Can't save to ${repo}`,
      changeNote: 'Changing the repo starts a fresh record there. The old repo stays as it is.',
    },

    profile: {
      title: 'Your profile',
      optional: 'Optional',
      text: 'Shown at the top of your portfolio site. Every field is optional, and you can clear any you do not want shown.',
      public: (repo) => `Saved as solvecommit.json in ${repo}. If that repo or your site is public, everyone can see it.`,
      name: 'Name',
      bio: 'About you, in one line',
      avatar: 'Picture address',
      avatarHint: 'Leave it empty to use your GitHub picture.',
      links: 'Profiles',
      linksHint: 'Your username, or the address of your profile.',
      leetcode: 'LeetCode',
      codeforces: 'Codeforces',
      codechef: 'CodeChef',
      github: 'GitHub',
      linkedin: 'LinkedIn',
      x: 'X',
      website: 'Website',
      reading: 'Reading…',
      button: 'Save profile',
      needAccess: 'Firefox needs your OK to save your name and profile links to GitHub. Press Save profile again and allow it.',
      saved: 'Saved. Your site shows it once it has rebuilt, usually within a minute or two.',
      same: 'Nothing to change: this is what your repo already has.',
      savedNote: (name) => name || 'Saved',
    },

    site: {
      title: 'Your site',
      optional: 'Optional',
      added: 'Added, no address yet',
      text: 'The portfolio site shows your solves from every platform: a heatmap, streaks and topics. This copies it into the site folder of your repo, in one commit. You then put it online with a free Vercel account.',
      example: 'See an example',
      button: 'Add the portfolio site',
      again: 'Check for a newer version',
      working: 'Adding…',
      askTitle: 'Your repo already has a site folder',
      ask: (replace, add) =>
        [
          replace
            ? `${replace} ${replace === 1 ? 'file' : 'files'} would be replaced, listed below.`
            : 'None of your files would be replaced.',
          add ? `${add} would be added.` : '',
          'Everything else stays, and git keeps the old versions.',
        ]
          .filter(Boolean)
          .join(' '),
      replace: 'Go ahead',
      keep: 'Leave it as it is',
      isAdded: (repo) => `The site is in ${repo}.`,
      isSame: (repo) => `${repo} already has this version of the site. Nothing was changed.`,
      deployTitle: 'Now deploy it on Vercel',
      step1: 'Open Vercel, sign in with GitHub and import your repo.',
      step2: 'Set Root Directory to "site". Vercel finds the other settings, and no environment variables are needed.',
      step3:
        'Keep "Include files outside the root directory in the Build Step" on, as it is by default. The site reads your solutions from there.',
      step4: 'Press Deploy, then enter the address you get below. From then on the site updates with every solution.',
      open: 'Open Vercel',
      label: 'Site address',
      hint: 'The popup links to it. Any site works, not only this one.',
      save: 'Save address',
      saved: 'Saved.',
    },

    platforms: {
      title: 'Pick your platforms',
      text: 'Each platform gets its own folder in the repo. The browser asks for access when you switch one on.',
      leetcode: 'LeetCode',
      leetcodeHint: 'Stay signed in to leetcode.com in this browser. Nothing else to fill in.',
      codeforces: 'Codeforces',
      cfHandle: 'Codeforces handle',
      cfWhy:
        'Codeforces shares your code only with an API key of your own. The secret is never sent: it signs the requests on this computer.',
      cfMake: 'Make a key on Codeforces',
      cfKey: 'API key',
      cfSecret: 'API secret',
      codechef: 'CodeChef',
      ccHandle: 'CodeChef username',
      ccHint:
        'Stay signed in to CodeChef in this browser, so that all your solutions can be read. Practice, courses and contests are all saved.',
      zone: 'Time zone',
      zoneHint: 'Used to date the commits, so a late-night solve lands on the right day on GitHub.',
      saved: 'Saved. Paste a new one only to replace it.',
      button: 'Save and start syncing',
      save: 'Save',
      none: 'Switch on at least one platform.',
      cfHandleBad: 'Write your Codeforces handle, as in your profile address.',
      cfKeyMissing: 'Paste the key of your Codeforces API key.',
      cfSecretMissing: 'Paste the secret of your Codeforces API key.',
      ccHandleBad: 'Write your CodeChef username, as in your profile address.',
      needAccess: (hosts) => `SolveCommit needs access to ${hosts} to read your solves. Press the button again and choose Allow.`,
      checking: (name) => `Checking ${name}…`,
    },

    history: {
      title: 'Import your history',
      text: 'New solves are saved from now on. Older ones wait until you import them: one folder per problem, with your latest accepted solution.',
      row: (name, saved, total) => `${name}: ${saved} of ${total} on GitHub`,
      reading: (name) => `${name}: reading your history…`,
      import: (n) => `Import ${problems(n)}`,
      importAll: (n) => `Import all ${problems(n)}`,
      done: 'Nothing left to import',
      waiting: (n) => `${problems(n)} can be imported`,
      running: 'Syncing',
      close: 'You can close this page. It carries on in the background, and the toolbar icon shows how far it is.',
      leethub: 'If LeetHub is still installed, turn it off now. Otherwise both will push every solve.',
    },

    about: {
      title: 'Help and about',
      version: (v) => `Version ${v}`,
      q1: 'When does it sync?',
      a1: 'Shortly after each submission, every 30 minutes, and when the browser starts. It compares your history with the repo, so a missed solve is always picked up later.',
      q2: 'A solve is missing',
      a2: 'Open the popup: it says what is being waited for. Usually you are signed out of the platform. Solves from a contest that is still running are held until it ends.',
      q3: 'Where is my data?',
      a3: 'Your token and settings stay in this browser. Solutions, and your profile if you save one, go only to your GitHub repo. There is no SolveCommit server and no tracking.',
      q4: 'What does it change in my repo?',
      a4: 'Only the folders leetcode/, codeforces/ and codechef/. An empty repo also gets a README. The site folder is only written when you add the site, and solvecommit.json when you save your profile.',
      changes: "What's new",
      website: 'Website',
      faq: 'More questions',
      privacy: 'Privacy policy',
      problem: 'Report a problem',
    },
  },
};

/** The text at a dotted path, for data-t attributes. A wrong path throws, so a test can catch it. */
export function text(path) {
  const found = path.split('.').reduce((at, key) => at?.[key], strings);
  if (typeof found !== 'string') throw new Error(`No text at "${path}"`);
  return found;
}

/** Fills in every element that names its text with data-t. */
export function fillText(root = document) {
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = text(el.dataset.t);
}

/** DEPLOY.md, saved next to the site. */
export const deployGuide = (repo) => `# Put this site online

This is the portfolio site. It shows the solutions in the \`leetcode\`, \`codeforces\` and \`codechef\` folders of this repo.

1. Open https://vercel.com/new, sign in with GitHub and import \`${repo}\`.
2. Set **Root Directory** to \`site\`. Vercel finds the other settings, and no environment variables are needed.
3. Keep **Include files outside the root directory in the Build Step** on, as it is by default. The site reads your solutions from there.
4. Press **Deploy**. Then enter the address on the setup page of SolveCommit, and the popup links to it.

Every solution that is saved updates the site.

By default a day starts at 00:00 UTC, as on LeetCode. For your own time zone, add the environment variable \`SITE_TIME_ZONE\` in Vercel, for example \`Asia/Kolkata\`.
`;
