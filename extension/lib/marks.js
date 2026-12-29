/** Our own small mark for each platform: two letters on a tile. Not the platforms' logos, which belong to them. */
import { el } from './dom';

const LETTERS = { leetcode: 'LC', codeforces: 'CF', codechef: 'CC', cses: 'CS', geeksforgeeks: 'GG' };

export const mark = (site) => el('span', { className: `mark ${site}`, 'aria-hidden': 'true', textContent: LETTERS[site] });
