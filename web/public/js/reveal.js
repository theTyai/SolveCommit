/** Brings the parts of a page in as they come on screen, neighbours one after the other. */
import { $$ } from "./dom.js";

export function reveal(selector) {
  const watch = new IntersectionObserver(
    (entries) => {
      const now = entries.filter((e) => e.isIntersecting);
      now.forEach(({ target }, i) => {
        target.style.setProperty("--wait", `${i * 90}ms`);
        target.classList.add("in");
        watch.unobserve(target);
      });
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  for (const node of $$(selector)) {
    // What is already on screen stays put.
    if (node.getBoundingClientRect().top < innerHeight * 0.9) continue;
    node.classList.add("reveal");
    watch.observe(node);
  }
}
