/** Small drawings, made as elements: [tag, attributes] on a grid of 24 by 24. */
const SVG = 'http://www.w3.org/2000/svg';
const line = (d) => ['path', { d }];

const ICONS = {
  sun: [
    ['circle', { cx: 12, cy: 12, r: 4 }],
    line(
      'M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M5.600 18.400l1.100-1.100M17.300 6.700l1.100-1.100',
    ),
  ],
  moon: [line('M20 14.200A8.300 8.300 0 0 1 9.800 4a8.300 8.300 0 1 0 10.200 10.200z')],
  settings: [line('M4 7h9M19 7h1M4 17h1M11 17h9'), ['circle', { cx: 16, cy: 7, r: 2.6 }], ['circle', { cx: 8, cy: 17, r: 2.6 }]],
  repo: [
    line(
      'M6.500 3.500H19v17H6.500A2.500 2.500 0 0 1 4 18V6a2.500 2.500 0 0 1 2.500-2.500zM4 18a2.500 2.500 0 0 1 2.500-2.500H19M8.500 7.500h6',
    ),
  ],
  sync: [
    line(
      'M19.500 9A8 8 0 0 0 5.200 7.500L3.500 9.300M3.500 4.500v4.800h4.800M4.500 15a8 8 0 0 0 14.300 1.500l1.700-1.800M20.500 19.500v-4.800h-4.800',
    ),
  ],
  out: [line('M9 5H5v14h14v-4M13 4h7v7M20 4l-9.500 9.500')],
  edit: [line('M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z')],
};

export function draw(parts, props = {}) {
  const make = (tag, attributes) => {
    const node = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };
  const svg = make('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    ...props,
  });
  svg.append(...parts.map(([tag, attributes]) => make(tag, attributes)));
  return svg;
}

export const icon = (name) => draw(ICONS[name], { class: 'icon', stroke: 'currentColor', 'stroke-width': 1.7 });
