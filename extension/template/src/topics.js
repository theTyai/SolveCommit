/** One name per topic across platforms, LeetCode's where it has one. Used by the data build (Node). */
const SAME = {
  Math: ['math', 'mathematics', 'mathematical', 'basic math', 'arithmetic', 'integer division'],
  'Number Theory': ['number theory', 'chinese remainder theorem', 'divisibility', 'modular arithmetic', 'prime factorization', 'gcd', 'sieve', 'prime number'],
  Combinatorics: ['combinatorics', 'counting problems', 'combinatorial'],
  'Probability and Statistics': ['probabilities', 'probability'],
  Geometry: ['geometry'],
  Greedy: ['greedy'],
  Implementation: ['implementation'],
  'Constructive Algorithms': ['constructive algorithms', 'constructive', 'construction problems'],
  'Brute Force': ['brute force'],
  Sorting: ['sortings', 'sorting', 'sorting and searching'],
  String: ['strings', 'string', 'string algorithms'],
  'String Matching': ['string suffix structures', 'hashing', 'expression parsing', 'pattern searching'],
  'Dynamic Programming': ['dp', 'dynamic programming'],
  'Bit Manipulation': ['bitmasks', 'bit manipulation', 'bitwise operation', 'bitwise operations', 'bit magic'],
  'Binary Search': ['binary search', 'ternary search'],
  'Two Pointers': ['two pointers', 'meet in the middle', 'two pointer algorithm'],
  'Sliding Window': ['sliding window', 'sliding window problems'],
  'Prefix Sum': ['prefix sum', 'prefix sums'],
  'Union-Find': ['dsu', 'disjoint set union'],
  'Depth-First Search': ['dfs and similar', 'dfs', 'depth first search'],
  'Breadth-First Search': ['bfs', 'breadth first search'],
  'Graph Theory': ['graphs', 'graph', 'graph matchings', 'flows', '2 sat', 'graph algorithms', 'advanced graph problems'],
  'Shortest Path': ['shortest paths', 'shortest path'],
  Tree: ['trees', 'tree', 'tree algorithms'],
  'Binary Tree': ['binary tree'],
  'Binary Search Tree': ['binary search tree', 'bst'],
  'Range Queries': ['range queries'],
  Recursion: ['recursion'],
  Stack: ['stack'],
  Queue: ['queue'],
  'Heap (Priority Queue)': ['heap', 'priority queue'],
  'Linked List': ['linked list'],
  'Hash Table': ['set', 'map', 'frequency arrays', 'hash', 'hash table'],
  Array: ['arrays', 'array'],
  Matrix: ['matrices', 'matrix'],
  Games: ['games', 'game theory'],
  'Divide and Conquer': ['divide and conquer'],
  'Data Structures': ['data structures'],
  Interactive: ['interactive', 'interactive problems'],
  Basics: ['introductory problems'],
};
const NAMES = new Map(Object.entries(SAME).flatMap(([name, tags]) => tags.map((t) => [t, name])));
const plain = (tag) => tag.toLowerCase().replace(/[-_]+/g, ' ').trim();

/**
 * LeetCode's topics stay as they are. CodeChef mixes its topics with contest codes and words like "cakewalk",
 * so only known ones are kept there. The others have fixed lists: one that isn't known yet is shown as it is. For
 * CSES the topic is the section of the problem set. GeeksforGeeks' "Algorithms" says nothing.
 */
export function topicNames(platform, tags) {
  if (platform === 'leetcode') return tags;
  const names = tags.map((t) => NAMES.get(plain(t)) ?? (platform !== 'codechef' && !t.startsWith('*') && t !== 'Algorithms' ? t : null));
  return [...new Set(names.filter(Boolean))];
}
