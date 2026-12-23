/** Development notes. Production builds drop them: anything the user should know goes to the popup instead. */
export const log = (...args) => {
  if (import.meta.env.DEV) console.info('[SolveCommit]', ...args); // eslint-disable-line no-console
};
