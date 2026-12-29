const LETTERS = { leetcode: 'LC', codeforces: 'CF', codechef: 'CC', cses: 'CS', geeksforgeeks: 'GG' };

/** Two letters on a tile for each platform. Not the platforms' logos, which belong to them. */
export const Mark = ({ platform }) => <span className={`mark ${platform}`} aria-hidden="true">{LETTERS[platform]}</span>;
