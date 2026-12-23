export const $ = (selector, from = document) => from.querySelector(selector);
export const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];

/** el("p", { className: "x" }, "text", child). `style` holds CSS variables, `aria` holds attributes. */
export function el(tag, { style = {}, aria = {}, ...props } = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  for (const [name, value] of Object.entries(style)) node.style.setProperty(name, value);
  for (const [name, value] of Object.entries(aria)) node.setAttribute(name, value);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

export const still = matchMedia("(prefers-reduced-motion: reduce)");

/** Runs `work` once, when enough of the element is on screen. */
export function whenSeen(element, work, threshold = 0.4) {
  const watch = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      watch.disconnect();
      work();
    },
    { threshold },
  );
  watch.observe(element);
}

/** Steps that can be called off: `await wait(ms)` never comes back after stop(). */
export function script() {
  let timer;
  return {
    wait: (ms) => new Promise((go) => (timer = setTimeout(go, still.matches ? Math.min(ms, 300) : ms))),
    stop: () => clearTimeout(timer),
  };
}
