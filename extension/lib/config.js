/** The values for signing in to GitHub. Change them here and nowhere else. */

/**
 * Client ID of the SolveCommit OAuth App, which has Device Flow switched on. It is public by design, and there is
 * no client secret in the extension. An ID that starts with REPLACE_ hides Connect GitHub and leaves only the token.
 */
export const GITHUB_CLIENT_ID = 'Ov23li3mRZytjGFuI6My';

/** Write to the person's public repos. Nothing wider: a private repo needs a token limited to it. */
export const GITHUB_SCOPES = 'public_repo';

/** Whether this build can offer "Connect GitHub". */
export const canSignIn = (id = GITHUB_CLIENT_ID) => !id.startsWith('REPLACE_');
