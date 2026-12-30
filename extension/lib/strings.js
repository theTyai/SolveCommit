/**
 * Every word the extension shows, in one place. To translate it, copy this file and pick one by browser language.
 * Entries are plain text, or functions where a name or a number goes in. HTML pages use them through data-t="popup.title".
 * Text that is written into the repo (commit messages, READMEs) is in format.js, because it is data and must not vary.
 */
const problems = (n) => `${n} ${n === 1 ? 'problem' : 'problems'}`;

export const strings = {
  app: { name: 'SolveCommit' },

  theme: {
    name: 'Theme',
    names: { system: 'Same as system', light: 'Light', dark: 'Dark' },
    to: { light: 'Switch to the light theme', dark: 'Switch to the dark theme' },
  },

  errors: {
    unreachable: (name) => `Can't reach ${name}. Will try again.`,
    http: (name, status) => `${name} answered with error ${status}. Will try again.`,
    slowDown: (name) => `${name} asked us to slow down. Will continue on its own.`,
    unexpected: (message) => `Unexpected error: ${message}`,
    unknown: 'Something went wrong. Will try again.',
    changed: (name) =>
      `${name} seems to have changed its site, so your solves there have to wait for an update of SolveCommit. Nothing is lost.`,
    refused: (name, status) =>
      `${name} is turning requests away right now (error ${status}). Open it in this browser and check that it works for you. Will try again later.`,
    person: (name) =>
      `${name} wants to check that a person is there. Open ${name} in this browser, wait until the page shows, then sync again.`,
    noDetails: (problem) => `No details for ${problem} yet. They come with the next history read`,
    noCode: (name) => `${name} didn't show the code of this submission`,
  },

  github: {
    tokenEnded: 'GitHub no longer accepts the token. It may have expired. Sign in with GitHub to replace it.',
    signInEnded: 'GitHub no longer accepts this sign-in. It may have been revoked or run out. Sign in again.',
    cannotWrite: (repo) => `The token can't write to ${repo}. It needs "Contents: Read and write" for that repo.`,
    signInCannotWrite: (repo) => `Your GitHub account can't write to ${repo}. Pick a repo you own, or ask its owner for access.`,
    cannotSee: (repo) => `The token can't see ${repo}. Check the name, and that the token includes this repo.`,
    signInCannotSee: (repo) =>
      `Your GitHub sign-in can't see ${repo}. Check the name. If it is private, allow private repositories under Settings, Repository.`,
    appCannotWrite: (repo) => `SolveCommit has no access to ${repo}. Give it access on GitHub, then try again.`,
    archived: (repo) => `${repo} is archived on GitHub, so nothing can be saved there. Pick another one, or unarchive it.`,
    empty: (repo) => `${repo} is empty. Add a README on GitHub first, then sync again.`,
    tooManyFiles: (repo) => `${repo} has too many files for GitHub to list.`,
    slow: 'GitHub took too long to answer. Will try again with a smaller push.',
    commitFailed: (status) => `GitHub didn't accept the commit (error ${status}). Will try again.`,
    refused: (message) => `GitHub refused the push: ${message}`,
    summaryCommit: 'Update the solved summary',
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
    incomplete: 'Add your Codeforces handle in settings.',
    noCode: "Codeforces didn't show the code of this submission",
    checking: 'Checking your Codeforces API key',
    checkingHandle: 'Checking your Codeforces handle',
    blocked:
      'Codeforces checks for a person before it shows your code. Open one of your submissions there, signed in, and sync again. If it keeps asking, add an API key in settings: that always works.',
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

  gfg: {
    incomplete: 'Add your GeeksforGeeks username in settings.',
    signIn: (handle) => `Sign in to GeeksforGeeks in this browser as "${handle}". Nothing is lost: missed solves are picked up after that.`,
    otherUser: (user, handle) =>
      `You are signed in to GeeksforGeeks as "${user}", but your settings say "${handle}". Sign in as "${handle}", or change the username in settings.`,
    refused: (said, status, asked) =>
      said
        ? `GeeksforGeeks answered "${said}" (${status}, asked for ${asked})`
        : `GeeksforGeeks doesn't show your submissions to this problem (${status})`,
    moved: "GeeksforGeeks moved this problem to a new address, and your old solution isn't listed there",
    noSubmission: (handle) => `GeeksforGeeks showed no accepted submission. Check that you're signed in as ${handle}`,
  },

  sync: {
    signIn: (name) => `Sign in to ${name} in this browser. Nothing is lost: missed solves are picked up after that.`,
    otherAccount: (name, saved, user) =>
      `You are signed in to ${name} as "${user}", but this repo is for "${saved}". Sign in as "${saved}", or press Save under Settings, Platforms to switch.`,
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
    secondsAgo: (n) => (n < 5 ? 'just now' : `${n} s ago`),
    minutesAgo: (n) => `${n} min ago`,
    hoursAgo: (n) => `${n} h ago`,
    daysAgo: (n) => `${n} days ago`,
    name: { ok: 'Synced', busy: 'Syncing', wait: 'Pending', bad: 'Failed' },
    checking: 'Checking for new solves',
    checkingAll: 'Looking for new solves.',
    starting: 'Starting…',
    ready: 'Ready. Your next accepted solve goes to GitHub.',
    needsYou: 'Something needs your attention.',
    waitingShort: 'Waiting to carry on.',
    allSaved: (n) => `${problems(n)} saved on GitHub.`,
    unread: (n, name) => `Up to date, but ${problems(n)} couldn't be read from ${name}. Looked at again later.`,
    course: (n) => `Up to date. GeeksforGeeks doesn't give access to ${problems(n)}.`,
    unreadShort: (n) => `${problems(n)} couldn't be read.`,
    toPush: (n) => `${problems(n)} still to push.`,
    upToDate: 'Up to date.',
    upToDateNew: 'Everything new is on GitHub.',
    noSolves: (name, handle) => `No accepted solves on ${name} yet${handle ? `. Is "${handle}" the right username?` : '.'}`,
    stalled: 'Sync stopped without finishing. Press Sync now to carry on from where it was.',
    waiting: (message, time) => `${message} Trying again at ${time}.`,
    held: (n) => `${problems(n)} held until the contest ends.`,
    failedSolve: (title, message) => `${title}: ${message.replace(/\.$/, '')}. Will retry.`,
    lastStep: (step, ago) => `Last step: ${step} (${ago}).`,
    failedWhile: (step, ago, minutes) =>
      `Failed while: ${step}${ago ? ` (${ago})` : ''}. Next try on its own ${minutes ? `in ${minutes} min` : 'soon'}.`,
    reconnect: 'Sign in again',
    openSite: (name) => `Open ${name}`,
    openSettings: 'Open settings',
    checkRepo: 'Check the repo',
  },

  popup: {
    viewSite: 'Portfolio',
    platforms: 'Platforms',
    on: (name) => `Save from ${name}`,
    off: 'Off',
    savingTo: 'Saving to',
    pick: 'Which platforms do you use?',
    short: { geeksforgeeks: 'GfG' },
    username: (name) => `Your ${name} username`,
    badUsername: (name) => `Write your ${name} username, as in your profile address.`,
    keyHint: 'Works best with an API key, which you can add in Settings.',
    change: 'Change username',
    save: 'Save',
    lastOne: 'At least one platform stays on.',
    ago: (when) => `Checked ${when}`,
    problem: 'Report a bug',
    idea: 'Suggest a feature',
    onGitHub: (saved, total) => `${saved} of ${total}`,
    onGitHubLabel: (name, saved, total) => `${name}: ${saved} of ${total} solved problems are on GitHub`,
    unknownCount: '–',
    import: (n) => `Import ${n} older`,
    syncNow: 'Sync now',
    syncing: 'Syncing…',
    recent: 'Latest solutions',
    recentEmpty: 'Nothing saved yet. Solve a problem and it shows up here.',
    openRepo: 'Repository',
    dashboard: 'Dashboard',
    settings: 'Settings',
    deploy: 'Deploy portfolio',
    updated: (version) => `Updated to ${version}. See what's new`,
    welcomeTitle: 'Your coding journey, automatically documented.',
    welcome: 'Sign in with GitHub once. Every accepted solution is then saved to your own repository.',
    setUp: 'Get started',
    finishTitle: 'Setup is almost done',
    finish: 'A step or two is left before syncing can start.',
    finishButton: 'Finish setup',
    disconnectedTitle: 'GitHub is disconnected',
    disconnected: 'Syncing is paused. Sign in again and everything you solved meanwhile is picked up.',
  },

  signIn: {
    cancelled: 'Sign-in cancelled.',
    closed: 'The GitHub window was closed before you approved. Press Continue with GitHub to try again.',
    mismatch: "The answer didn't belong to this sign-in, so it was ignored. Press Continue with GitHub to try again.",
    unavailable: "GitHub sign-in isn't available right now. Try again in a few minutes.",
    denied: 'You cancelled on GitHub, so nothing was connected. Press Continue with GitHub to try again.',
    expired: 'The code ran out before it was used. Press Continue with GitHub for a new one.',
  },

  site: {
    commit: 'Add the portfolio website',
    updateCommit: 'Update the portfolio website',
  },

  activity: {
    pushedOne: (title, name) => `Saved ${title} from ${name}`,
    pushed: (n, name) => `Saved ${problems(n)} from ${name}`,
    failed: (name, message) => `${name}: ${message}`,
    site: () => 'Added the portfolio website to your repository',
    updated: () => 'Updated the portfolio website',
    connected: (a) => `Signed in as ${a.title}`,
    repo: (a) => `Now saving to ${a.title}`,
  },

  progress: {
    github: 'Connecting to GitHub',
    repo: 'Checking your repository',
    fetching: (name) => `Fetching ${name} history`,
    found: (n) => (n ? `${problems(n)} solved` : 'No accepted solutions yet'),
    upload: 'Reading and uploading solutions',
    unread: (n) => `${problems(n)} couldn't be read. Looked at again later, and named on the dashboard.`,
    course: (n) => `GeeksforGeeks doesn't give access to ${problems(n)}`,
    uploaded: (saved, total, failed) => `${saved} of ${total}${failed ? `, ${failed} to retry` : ''}`,
    nothing: 'Nothing to upload',
    site: 'Creating your portfolio website',
    siteDone: { current: 'In your repository', outdated: 'Already there', custom: 'Already there, your changes are kept' },
  },

  profile: {
    commit: 'Update my profile',
    bad: {
      avatar: 'Write the full https:// address of a picture, or leave it empty to use your GitHub picture.',
      leetcode: "That doesn't look like a LeetCode username.",
      codeforces: "That doesn't look like a Codeforces handle.",
      codechef: "That doesn't look like a CodeChef username.",
      cses: 'Write the address of your CSES profile, for example cses.fi/user/12345.',
      geeksforgeeks: "That doesn't look like a GeeksforGeeks username.",
      github: "That doesn't look like a GitHub username.",
      linkedin: 'Write the address of your LinkedIn profile, for example linkedin.com/in/your-name.',
      x: "That doesn't look like an X username.",
      website: 'Write the full address of your website, for example https://your-name.com.',
      goal: 'Write a number from 1 to 999, or leave it empty.',
    },
  },

  repo: {
    description: 'My accepted solutions, saved by SolveCommit',
    nameMissing: 'Give the repository a name, for example solutions.',
    nameTaken: (name) => `You already have a repository called ${name}. Pick it from the list, or choose another name.`,
    cannotCreate: "This sign-in can't make repositories. Make it on GitHub instead, then pick it from the list.",
    badSite: 'Write the full address of your site, for example https://my-site.vercel.app, or leave it empty.',
  },

  /** The SolveCommit page: onboarding, dashboard, settings, deploying and help. */
  page: {
    title: 'SolveCommit',
    skip: 'Skip to content',
    working: 'Checking…',
    cancel: 'Cancel',
    copy: 'Copy',
    copied: 'Copied',
    steps: ['Welcome', 'GitHub', 'Setup', 'Import', 'Done'],
    stepOf: (n, total, name) => `Step ${n} of ${total}: ${name}`,
    nav: { dashboard: 'Dashboard', settings: 'Settings', help: 'Help' },

    welcome: {
      title: 'Your coding journey, automatically documented.',
      text: 'SolveCommit saves every accepted solution from LeetCode, Codeforces, CodeChef, CSES and GeeksforGeeks to a GitHub repository of your own, and turns it into a portfolio website.',
      button: 'Continue with GitHub',
      next: 'You sign in on github.com. SolveCommit never sees your password.',
      scope: 'GitHub asks you to allow access to your public repositories. SolveCommit writes only to the one you pick next.',
      scopeApp: 'On GitHub you choose which repositories SolveCommit may use.',
      opening: 'Opening GitHub…',
      needAccess: 'The browser did not allow access to GitHub, so you could not be signed in. Press the button again and choose Allow.',
      backTitle: 'GitHub is disconnected',
      backText: (repo) => `Syncing to ${repo} is paused. Sign in again and everything you solved meanwhile is picked up.`,
      endedTitle: 'Sign in to GitHub again',
      endedText: (repo) => `GitHub no longer accepts the sign-in for ${repo}. Your settings are still here, and nothing you solve is lost.`,
    },
    code: {
      title: 'Paste this code on GitHub',
      copied: 'It is copied already. Paste it on the GitHub page that opened, then approve. This page continues by itself.',
      notCopied: 'Copy the code, paste it on GitHub and approve. This page continues by itself.',
      open: 'Copy code and open GitHub',
      again: 'Open GitHub again',
      waiting: 'Waiting for your approval on GitHub…',
    },

    setup: {
      title: 'Where should your solutions go?',
      text: 'Pick a repository and the platforms you use. Everything you solved so far is imported, then every new solution is saved by itself.',
      repo: 'Repository',
      platforms: 'Platforms',
      pickRepo: 'Pick a repository first, or make a new one.',
      opened: 'GitHub opened in a new tab. Choose the repositories SolveCommit may use and come back here.',
      nameAccess: 'Your name was not allowed, so your website will show your GitHub username.',
    },

    repo: {
      title: 'Choose your repository',
      text: 'One repository holds everything: your solutions, their details and your portfolio website. You can change it later.',
      existing: 'Your repositories',
      create: 'New repository',
      search: 'Find a repository',
      searchHint: 'By name, or as owner/name',
      loading: 'Reading your repositories…',
      none: 'No repository you can write to yet. Create one instead.',
      noMatch: 'No repository matches. Write it as owner/name to use one that is not listed.',
      more: (n) => `${n} more. Search to find them.`,
      typed: (name) => `Use ${name}`,
      public: 'Public',
      private: 'Private',
      branch: (name) => `branch ${name}`,
      looking: 'Looking inside…',
      found: (n, site) =>
        `${problems(n)} saved here already${site ? ', and the website' : ''}. SolveCommit carries on from there and uploads nothing twice.`,
      fresh: 'Nothing from SolveCommit in here yet. It adds its own folders and leaves your files alone.',
      siteFolder: 'There is a site folder already. It stays as it is.',
      use: (name) => `Use ${name}`,
      usePlain: 'Use this repository',
      name: 'Name',
      visibility: 'Who can see it',
      publicHint: 'Anyone can see it. Good for a portfolio.',
      privateHint: 'Only you, and people you invite, can see it. The website can still be public.',
      createButton: 'Create repository',
      privateOff: 'You allowed access to public repositories only.',
      privateAllow: 'Allow private repositories too',
      privateWarn:
        'GitHub has no smaller permission for this: it covers all your private repositories. SolveCommit still writes only to the one you pick.',
      giveAccess: 'Give SolveCommit access to a repository',
      giveAccessText: 'A repository is listed once you have given SolveCommit access to it on GitHub. Come back here afterwards.',
      onGitHub: 'Create it on GitHub',
      thenAccess: 'Then give SolveCommit access to it, and pick it under Your repositories.',
      reload: 'Read the list again',
    },

    platforms: {
      title: 'Where do you solve problems?',
      text: 'Everything you solved so far is imported, then every new solution is saved by itself.',
      leetcode: 'LeetCode',
      leetcodeHint: 'Uses your sign-in on leetcode.com in this browser.',
      codeforces: 'Codeforces',
      codeforcesHint: 'Try it with just your handle, or add an API key for the reliable way.',
      cfHandle: 'Codeforces handle',
      cfMore: 'Add an API key (recommended)',
      cfWhy:
        'With a key, your code comes from the official Codeforces API. Without one it is read from the website, where Codeforces often stops to check for a person. The secret stays on this computer: it signs the requests.',
      cfMake: 'Make a key on Codeforces',
      cfKey: 'API key',
      cfSecret: 'API secret',
      codechef: 'CodeChef',
      codechefHint: 'Uses your sign-in on codechef.com in this browser.',
      ccHandle: 'CodeChef username',
      cses: 'CSES',
      csesHint: 'Uses your sign-in on cses.fi in this browser.',
      geeksforgeeks: 'GeeksforGeeks',
      geeksforgeeksHint: 'Uses your sign-in on geeksforgeeks.org in this browser.',
      ggHandle: 'GeeksforGeeks username',
      removeKey: 'Remove the saved key',
      saved: 'Saved. Paste a new one only to replace it.',
      start: 'Start the import',
      save: 'Save platforms',
      isSaved: 'Saved.',
      none: 'Switch on at least one platform.',
      cfHandleBad: 'Write your Codeforces handle, as in your profile address.',
      cfKeyMissing: 'Paste the key too, or leave both fields empty.',
      cfSecretMissing: 'Paste the secret too, or leave both fields empty.',
      ccHandleBad: 'Write your CodeChef username, as in your profile address.',
      ggHandleBad: 'Write your GeeksforGeeks username, as in your profile address.',
      needAccess: (hosts) => `SolveCommit needs access to ${hosts} to read your solves. Press the button again and choose Allow.`,
      checking: (name) => `Checking ${name}…`,
      leethub: 'If LeetHub is still installed, turn it off. Otherwise both will save every solution.',
    },

    importing: {
      title: 'Importing your history',
      text: 'One folder per problem, with your latest accepted solution. You can close this page: it carries on in the background.',
      stuckTitle: 'The import needs you',
      stuckText: 'Fix what is marked below and it carries on. Or go on without it: it is retried by itself.',
      offlineTitle: 'Waiting for a connection',
      offlineText: 'What was read so far is kept. It carries on by itself, or press Try again.',
      long: 'A long history takes a while. Older solutions go up five at a time, so that your repository keeps a readable history.',
      retry: 'Try again',
      skip: 'Go to the dashboard',
    },

    done: {
      title: 'Your coding portfolio is ready!',
      text: 'Your SolveCommit portfolio has been generated and pushed to GitHub.',
      next: 'Your next step is to deploy it.',
      deploy: 'Deploy Your Portfolio',
      later: 'Go to the dashboard',
      optional: 'Deploying can wait. Your solutions are saved either way.',
      account: 'GitHub',
      repo: 'Repository',
      imported: 'Imported',
      importedValue: (n) => problems(n),
      unread: 'Not read yet',
      unreadValue: (n) => `${problems(n)}. The dashboard says which and why.`,
      platforms: 'Platforms',
      status: 'Sync',
    },

    dashboard: {
      sync: 'Sync now',
      syncing: 'Syncing…',
      last: (ago) => `Last synced ${ago}.`,
      never: 'Not synced yet.',
      paused: 'Automatic syncing is off.',
      openRepo: 'Open repository',
      openSite: 'Open portfolio',
      calendar: 'Problems solved in the last six months',
      calendarSum: (n, days) => `${problems(n)} on ${days} ${days === 1 ? 'day' : 'days'} in the last six months`,
      day: (n, day) => `${problems(n)} on ${day}`,
      platforms: 'Platforms',
      total: (n) => `${problems(n)} saved`,
      latest: 'Latest accepted solutions',
      latestEmpty: 'Solve a problem and it shows up here.',
      activity: 'Recent activity',
      activityEmpty: 'Nothing yet.',
      portfolio: 'Portfolio website',
      site: {
        pending: 'Will be added to your repository after the import.',
        check: 'Comparing it with the newest version.',
        ready: 'In your repository, not deployed yet as far as SolveCommit knows.',
        live: (host) => `Deployed at ${host}`,
        building: 'The host is building it.',
        failed: 'The last build failed. Open your host to see why.',
        built: (ago) => `Last built ${ago}.`,
        outdated: 'A newer version of the website is available.',
        custom: 'Your repository has its own version of the website. It stays as it is.',
        off: 'Your repository has no website yet.',
      },
      deploy: 'Deploy Your Portfolio',
      add: 'Add the website',
      update: 'Update the website',
      issue: 'Needs your attention',
      course: (n) => `GeeksforGeeks doesn't give access (${n})`,
      courseHint:
        "You solved these, but GeeksforGeeks doesn't show your old solution. They are not asked for again on their own. Open one and submit it again, and the new solution is saved.",
      tryAgain: 'Try again',
      import: (n) => `Import ${n} older ${n === 1 ? 'problem' : 'problems'}`,
    },

    settings: {
      title: 'Settings',
      look: 'Appearance',
      lookText: 'For this page and the popup. Your portfolio website has a button of its own.',
      account: 'GitHub account',
      signedIn: { oauth: 'Signed in with GitHub', app: 'Signed in with GitHub', token: 'Connected with a token' },
      tokenNote:
        'You connected with a token in an earlier version. It keeps working. Signing in replaces it, and there is nothing to renew.',
      signInInstead: 'Sign in with GitHub instead',
      profileLink: 'Open GitHub profile',
      access: 'Manage access on GitHub',
      disconnect: 'Disconnect GitHub',
      disconnectText: 'Removes the sign-in from this browser and pauses syncing. Your settings stay, so you can sign in again later.',
      logout: 'Log out',
      logoutText: 'Removes the sign-in, your settings and the sync history from this browser. Your repository is not touched.',
      disconnectAsk: 'Disconnect GitHub?',
      logoutAsk: 'Log out of SolveCommit?',
      revokeNote: 'To also withdraw the permission on GitHub, use Manage access on GitHub afterwards.',

      repo: 'Repository',
      repoText: 'Solutions, details and the website all live here.',
      change: 'Change repository',
      switchAsk: (to) => `Save to ${to} from now on?`,
      switchText: (from, to) =>
        `Your history and the website are added to ${to}. Everything in ${from} stays there, and nothing is deleted. A deployed website keeps showing ${from} until you deploy the new one.`,
      switchButton: 'Change repository',
      allowPrivate: 'Allow private repositories',
      moreAccess: 'Choose repositories on GitHub',

      platforms: 'Platforms',
      sync: 'Syncing',
      auto: 'Save new solutions automatically',
      autoHint: 'After each accepted submission, every 30 minutes and when the browser starts. Off: only when you press Sync now.',
      zone: 'Time zone',
      zoneHint: 'Dates the commits, so a late-night solve lands on the right day on GitHub.',
      readme: 'Show a summary in the README',
      readmeHint:
        'A small table of solved problems per platform in the README of your repository. Only the part between its two marks changes, your own text stays.',
      readmeAdded: 'The README has the summary.',
      readmeGone: 'The summary was taken out of the README.',
      manual: 'Sync now',
      retry: (n) => `Retry ${n} failed`,
      importOlder: (n) => `Import ${problems(n)} from before`,
      importHint: 'Solved before you installed SolveCommit, and not in your repository.',
      nothingFailed: 'Everything found on your platforms is in your repository.',

      profile: 'Profile',
      profileText: 'Shown at the top of your portfolio website. Filled in from GitHub, and every field is optional.',
      public: (repo) => `Saved as solvecommit.json in ${repo}. If that repository or your website is public, everyone can see it.`,
      name: 'Name',
      bio: 'About you, in one line',
      avatar: 'Picture address',
      avatarHint: 'Leave it empty to use your GitHub picture.',
      goal: 'Goal: new problems a month',
      goalHint: 'Optional. Your website then shows how far you are.',
      links: 'Links',
      linksHint: 'Your username, or the address of your profile.',
      fields: {
        leetcode: 'LeetCode',
        codeforces: 'Codeforces',
        codechef: 'CodeChef',
        cses: 'CSES',
        geeksforgeeks: 'GeeksforGeeks',
        github: 'GitHub',
        linkedin: 'LinkedIn',
        x: 'X',
        website: 'Website',
      },
      edit: 'Edit profile',
      reading: 'Reading…',
      saveProfile: 'Save profile',
      nameAccess: 'Firefox needs your OK to save your name and links to GitHub. Press Save profile again and allow it.',
      profileSaved: 'Saved. Your website shows it after its next build, usually within a minute or two.',
      profileSame: 'Nothing to change: your repository has this already.',

      site: 'Portfolio website',
      siteText: 'It lives in the site folder of your repository and is yours to change.',
      check: 'Check for a newer version',
      adding: 'Adding…',
      updated: 'The website is up to date.',
      added: (repo) => `The website is in ${repo}.`,
      askTitle: 'You changed some of these files',
      ask: (n) =>
        `${n} ${n === 1 ? 'file' : 'files'} you changed would be replaced by the new version. Git keeps your versions. Your own extra files stay.`,
      replace: 'Replace them',
      keep: 'Keep my version',
      url: 'Address of your deployed website',
      urlHint: 'SolveCommit links to it. It needs nothing else from it.',
      urlSave: 'Save address',
      urlSaved: 'Saved.',
      urlRemoved: 'Removed.',
      guide: 'How to deploy it',
    },

    deploy: {
      title: 'Deploy your portfolio',
      why: 'Your website is a folder of files in your repository. A host builds it and gives it an address that you can share. Vercel does that for free, and builds it again each time a solution is saved.',
      optional: 'This is optional. SolveCommit keeps saving your solutions without it.',
      progress: (done, total) => `${done} of ${total} done`,
      open: 'Open Vercel',
      steps: {
        import: [
          'Import your repository',
          'Sign in to Vercel with GitHub, then import this repository. Not listed? Press Adjust GitHub App Permissions and give Vercel access to it.',
        ],
        root: ['Set the Root Directory', 'Press Edit next to Root Directory and choose this folder:'],
        build: [
          'Leave the build settings as they are',
          'Vercel reads them from the folder: framework Vite, build command npm run build, output directory dist. No environment variables. Under Root Directory, keep "Include files outside the root directory" on, because the website reads your solutions from there.',
        ],
        deploy: ['Press Deploy', 'The first build takes about a minute. If it fails, check the Root Directory first.'],
        address: [
          'Save its address here',
          'Copy the address under Domains on the project page, not the longer one of a single deployment.',
        ],
      },
      mark: (step) => `Done: ${step}`,
      live: (host) => `Saved. Your portfolio is at ${host}.`,
      back: 'Back to the dashboard',
      notYet: 'The website is added to your repository at the end of the import. Deploy it after that.',
    },

    help: {
      title: 'Help',
      version: (v) => `Version ${v}`,
      questions: [
        [
          'When does it sync?',
          'Shortly after each submission, every 30 minutes, and when the browser starts. It compares your history with the repository, so a missed solve is always picked up later.',
        ],
        [
          'A solution is missing',
          'The dashboard says what is being waited for. Usually you are signed out of the platform. Solves from a contest that is still running are held until it ends.',
        ],
        [
          'What can be imported?',
          'LeetCode: every accepted submission. Codeforces: every accepted submission outside groups and private gyms. CodeChef: every accepted submission its site shows you while you are signed in. CSES and GeeksforGeeks: every problem marked as solved, while you are signed in. Runtime, memory and difficulty are saved where the platform has them, and left empty where it does not.',
        ],
        [
          'Codeforces asks to see a person',
          'Codeforces often checks that a person is there before it shows the code of a submission. Open one of your submissions in this browser and pass the check, then sync again. An API key, under Settings, Platforms, avoids it altogether.',
        ],
        [
          'Where is my data?',
          'Your sign-in and settings stay in this browser. Solutions, your profile and your website go only to your GitHub repository. There is no tracking.',
        ],
        [
          'What does it change in my repository?',
          'One folder per platform, the site folder when there is none, solvecommit.json, and, if you want it, a summary in the README between two marks. Your other files and your own text are never touched, and changes you make to the website are kept.',
        ],
      ],
      changes: "What's new",
      website: 'SolveCommit website',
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

/** DEPLOY.md, saved next to the website. */
export const deployGuide = (repo) => `# Put this website online

This is your portfolio website. It shows the solutions in the platform folders of this repository, such as \`leetcode\` and \`codeforces\`, and it is a complete project of its own: it needs nothing from SolveCommit to run.

## With Vercel (free)

1. Open https://vercel.com/new and sign in with GitHub.
2. Import \`${repo}\`. If it isn't listed, press **Adjust GitHub App Permissions** and give Vercel access to it.
3. Set **Root Directory** to \`site\`. Vercel reads the other settings from \`site/vercel.json\`: framework Vite, build command \`npm run build\`, output directory \`dist\`. No environment variables are needed.
4. Keep **Include files outside the root directory in the Build Step** on, as it is by default. The website reads your solutions from there.
5. Press **Deploy** and wait for the build, usually about a minute.
6. Copy the address from the **Domains** line of the project, for example \`https://solutions-you.vercel.app\`, and save it in SolveCommit under Settings, Portfolio website.

From then on every solution that SolveCommit saves makes Vercel build the website again.

## Anywhere else

Build it with \`npm ci && npm run build\` inside \`site/\`, with the whole repository checked out, and serve \`site/dist\`. For a website under a path, such as GitHub Pages, set \`BASE_PATH=/repository-name/\` for the build.

[README.md](README.md) says what you can change.
`;
