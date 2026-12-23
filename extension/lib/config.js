/** The values for signing in to GitHub. Change them here and nowhere else. */

/**
 * Client ID of the SolveCommit OAuth App, which has Device Flow switched on. It is public by design, and there is
 * no client secret in the extension. An ID that starts with REPLACE_ hides Connect GitHub and leaves only the token.
 */
export const GITHUB_CLIENT_ID = 'Ov23li3mRZytjGFuI6My';

/** Write to the person's public repos. Nothing wider: a private repo needs a token limited to it. */
export const GITHUB_SCOPES = 'public_repo';

/**
 * Where "Add the portfolio site" copies from: a public repo at one exact commit, so later changes there never
 * reach anyone's repo by surprise. To offer a newer site, put the full id of a newer commit here.
 */
export const SITE_TEMPLATE = { repo: 'theTyai/GrindStuck', commit: '3287ecc422da083215a4fcb69b9bb41c00c8e762' };

/** Whether this build can offer "Connect GitHub". */
export const canSignIn = (id = GITHUB_CLIENT_ID) => !id.startsWith('REPLACE_');
