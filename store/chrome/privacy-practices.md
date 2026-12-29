# Privacy tab

## Single purpose description

```text
Copy the user's accepted LeetCode solutions (and, if the user switches them on, Codeforces, CodeChef, CSES and GeeksforGeeks solutions) into a GitHub repository the user chooses.
```

## storage

```text
Keeps the user's settings (repository, GitHub token, time zone) and the list of solutions still to save on this computer, so a sync interrupted by a browser restart continues where it stopped.
```

## alarms

```text
Runs the sync every 30 minutes and retries after a network error or rate limit, so no solution is missed while the service worker sleeps.
```

## webRequest

```text
Notices that a submission was made on leetcode.com (or codeforces.com, codechef.com, cses.fi and geeksforgeeks.org, once the user switches them on), to start a sync soon after. It only observes: no request is blocked or changed, and no content is read. On codechef.com and cses.fi the submission's number is taken from the address, to save that solution.
```

## declarativeNetRequestWithHostAccess

```text
LeetCode answers its API only for requests that come from leetcode.com. One session rule sets the Origin and Referer headers on the extension's own requests to leetcode.com/graphql. It does not apply to requests made by pages.
```

## identity

```text
Opens GitHub's official sign-in page and returns to the extension once the user approves. The user's browser account is not read.
```

## Host permission

```text
leetcode.com: reads the signed-in user's submission history, accepted code and problem details.
api.github.com: lists the user's repositories so they can choose one, and writes the solutions, the profile and the portfolio website to it.
Optional, asked for only when the user turns the feature on:
github.com: GitHub's sign-in with a code (device flow), used when an older sign-in is given access to private repositories, and as a fallback.
codeforces.com: reads the user's submissions through the official API, with the user's own API key, or without a key from the user's own submission pages.
www.codechef.com: reads the signed-in user's submissions and accepted code.
cses.fi: reads the signed-in user's solved problems and accepted code.
*.geeksforgeeks.org: reads the signed-in user's solved problems and accepted code, which are on two subdomains.
```

## Are you using remote code?

No, I am not using remote code.

## Data usage: what do you collect?

Google counts data as collected even when it only stays in the browser. The form's wording may differ slightly.

Tick:
- **Personally identifiable information**: the user's GitHub, LeetCode, Codeforces, CodeChef, CSES and GeeksforGeeks usernames, and the name and links they put in their profile.
- **Authentication information**: the GitHub token and the Codeforces API key, kept in the browser.
- **Website content**: the user's own solutions and their stats, sent only to their GitHub repository.

Leave empty: health, financial and payment, personal communications, location, web history, user activity.

## Certify all three

- Data is not sold or transferred to third parties, outside of the approved use cases.
- Data is not used or transferred for purposes unrelated to the item's single purpose.
- Data is not used or transferred to determine creditworthiness or for lending purposes.

## Privacy policy URL

`https://solvecommit.vercel.app/privacy`
