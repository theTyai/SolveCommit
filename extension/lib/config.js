/** The values for signing in to GitHub. Change them here and nowhere else. ARCHITECTURE.md says how to get them. */

/** The extension's own website, also given in the manifest. Pages: /guide, /faq, /changelog, /privacy. */
export const WEBSITE = 'https://solvecommit.vercel.app';

/**
 * Client ID of the SolveCommit OAuth App, which has Device Flow switched on. It is public by design, and there is
 * no client secret in the extension.
 */
export const GITHUB_CLIENT_ID = 'Ov23li3mRZytjGFuI6My';

/** Write to the person's public repos, and nothing wider. */
export const GITHUB_SCOPES = 'public_repo';
/** Asked for only when someone says they want to use a private repo. GitHub has no narrower scope for that. */
export const PRIVATE_SCOPES = 'repo';

/**
 * The SolveCommit GitHub App: one-click sign-in, limited to the repos the person picks. While clientId is empty the
 * device flow above is used, and nothing in the extension contacts `server`.
 *   clientId  the App's public Client ID ("Iv23…")
 *   slug      the last part of github.com/apps/…
 *   server    exchanges the sign-in code for a token, because GitHub wants the App's secret for that. See web/api/github.
 */
export const GITHUB_APP = { clientId: 'Iv23libuLO5kz1Y0pSUN', slug: 'solvecommit', server: `${WEBSITE}/api/github` };

/** Whether sign-in goes through the GitHub App. */
export const usesApp = (app = GITHUB_APP) => Boolean(app.clientId && app.slug);
