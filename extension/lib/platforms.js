/** What the interface needs to know about each platform. */
import { PLATFORM_NAMES } from './format';

export const SITE_NAMES = PLATFORM_NAMES;
/** These are read by username. The others know who is signed in. */
export const USES_HANDLE = ['codeforces', 'codechef', 'geeksforgeeks'];
export const HANDLE = /^[\w.-]+$/;
/** The access each one needs. Only LeetCode's is given on install: the others are asked for once switched on. */
export const ORIGINS = {
  leetcode: 'https://leetcode.com/*',
  codeforces: 'https://codeforces.com/*',
  codechef: 'https://www.codechef.com/*',
  cses: 'https://cses.fi/*',
  geeksforgeeks: 'https://*.geeksforgeeks.org/*',
};
