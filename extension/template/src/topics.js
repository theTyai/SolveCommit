/** One name per topic across platforms, LeetCode's where it has one. Used by the data build (Node). */
const SAME = {
  Math: ['math', 'mathematics', 'basic math', 'arithmetic', 'integer division'],
  'Number Theory': ['number theory', 'chinese remainder theorem', 'divisibility', 'modular arithmetic', 'prime factorization', 'gcd', 'sieve'],
  Combinatorics: ['combinatorics'],
  'Probability and Statistics': ['probabilities', 'probability'],
  Geometry: ['geometry'],
  Greedy: ['greedy'],
  Implementation: ['implementation'],
  'Constructive Algorithms': ['constructive algorithms', 'constructive'],
  'Brute Force': ['brute force'],
  Sorting: ['sortings', 'sorting'],
  String: ['strings', 'string'],
  'String Matching': ['string suffix structures', 'hashing', 'expression parsing'],
  'Dynamic Programming': ['dp', 'dynamic programming'],
  'Bit Manipulation': ['bitmasks', 'bit manipulation', 'bitwise operation'],
  'Binary Search': ['binary search', 'ternary search'],
  'Two Pointers': ['two pointers', 'meet in the middle'],
  'Sliding Window': ['sliding window'],
  'Prefix Sum': ['prefix sum', 'prefix sums'],
  'Union-Find': ['dsu', 'disjoint set union'],
  'Depth-First Search': ['dfs and similar', 'dfs'],
  'Breadth-First Search': ['bfs'],
  'Graph Theory': ['graphs', 'graph', 'graph matchings', 'flows', '2 sat'],
  'Shortest Path': ['shortest paths'],
  Tree: ['trees', 'tree'],
  Recursion: ['recursion'],
  Stack: ['stack'],
  Queue: ['queue'],
  'Heap (Priority Queue)': ['heap', 'priority queue'],
  'Linked List': ['linked list'],
  'Hash Table': ['set', 'map', 'frequency arrays'],
  Array: ['arrays', 'array'],
  Matrix: ['matrices'],
  Games: ['games', 'game theory'],
  'Divide and Conquer': ['divide and conquer'],
  'Data Structures': ['data structures'],
  Interactive: ['interactive'],
};
const NAMES = new Map(Object.entries(SAME).flatMap(([name, tags]) => tags.map((t) => [t, name])));
const plain = (tag) => tag.toLowerCase().replace(/[-_]+/g, ' ').trim();

/**
 * LeetCode's topics stay as they are. CodeChef mixes its topics with contest codes and words like "cakewalk",
 * so only known ones are kept there. Codeforces has a fixed list: one that isn't known yet is shown as it is.
 */
export function topicNames(platform, tags) {
  if (platform === 'leetcode') return tags;
  const names = tags.map((t) => NAMES.get(plain(t)) ?? (platform === 'codeforces' && !t.startsWith('*') ? t : null));
  return [...new Set(names.filter(Boolean))];
}
