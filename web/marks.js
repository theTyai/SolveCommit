/** A small drawing for each platform, the same as in the extension (extension/lib/marks.js). Our own, not the platforms' logos. */
const stroke = (color, d, width = 2.4) => ["path", { d, stroke: color, "stroke-width": width }];
const bar = (fill, x, y, height) => ["rect", { x, y, width: 4.6, height, rx: 1.3, fill }];
const dot = (cx, cy) => ["circle", { cx, cy, r: 2.7, fill: "#8b7cf6" }];

const MARKS = {
  leetcode: [
    stroke("#f89f1b", "M15.600 3.600 7 12.300a2.700 2.700 0 0 0 0 3.800l3.300 3.300a2.700 2.700 0 0 0 3.800 0l2.300-2.300"),
    stroke("#9a9a9a", "M11.300 13.200h8.700"),
  ],
  codeforces: [bar("#f2bd1d", 3.2, 9.5, 10.5), bar("#2f86d6", 9.7, 4, 16), bar("#d23b34", 16.2, 13, 7)],
  codechef: [
    stroke(
      "#b0764a",
      "M7.300 18.500v-4.700a3.900 3.900 0 1 1 .9-7.500 4.400 4.400 0 0 1 7.600 0 3.900 3.900 0 1 1 .9 7.500v4.700zM7.300 15.700h9.400",
      2,
    ),
  ],
  cses: [
    stroke("#8b7cf6", "M12 5.500 6 12.500M12 5.500l6 7M6 12.500l5 6.500", 1.9),
    dot(12, 5.2),
    dot(5.8, 12.6),
    dot(18.2, 12.6),
    dot(11.2, 19.2),
  ],
  geeksforgeeks: [stroke("#2f9e55", "M3.300 8.800a4.700 4.700 0 1 1-.7 4.200h18.800a4.700 4.700 0 1 1-.7-4.200", 2.1)],
};

const svg = (shapes) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">${shapes
    .map(
      ([tag, props]) =>
        `<${tag} ${Object.entries(props)
          .map(([k, v]) => `${k}="${v}"`)
          .join(" ")}/>`,
    )
    .join("")}</svg>`;

export const mark = (id) => `<span class="pmark" aria-hidden="true">${svg(MARKS[id])}</span>`;
