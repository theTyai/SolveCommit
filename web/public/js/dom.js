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

/** Whether motion is off: see motion.js. */
export const still = {
  get matches() {
    return document.documentElement.classList.contains("still");
  },
};

/** Runs `work(true)` when the element comes on screen and `work(false)` when it leaves. */
export function whileSeen(element, work) {
  new IntersectionObserver((entries) => work(entries.at(-1).isIntersecting)).observe(element);
}

/** Counts a number up in place. It ends on exactly `to`. */
export function countUp(node, to, from = 0, time = 1100) {
  if (still.matches) return void (node.textContent = to);
  const start = performance.now();
  const step = (now) => {
    const part = Math.min(1, Math.max(0, (now - start) / time));
    node.textContent = Math.round(from + (to - from) * (1 - (1 - part) ** 3));
    if (part < 1 && node.isConnected) requestAnimationFrame(step);
  };
  node.textContent = from;
  requestAnimationFrame(step);
}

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
