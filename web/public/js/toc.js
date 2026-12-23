/** Marks where you are in the list of sections. The guide also shows how far you have come. */
import { $, $$ } from "./dom.js";

const items = $$("#rail li");
const parts = items.map((li) => document.getElementById($("a", li).hash.slice(1)));

export function follow(changed = () => {}) {
  let last = -1;
  const look = () => {
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const passed = parts.filter((part) => part.getBoundingClientRect().top < innerHeight * 0.35).length;
    const at = end ? items.length - 1 : Math.max(0, passed - 1);
    if (at === last) return;
    last = at;
    items.forEach((li, i) => {
      li.classList.toggle("seen", i < at);
      if (i === at) li.setAttribute("aria-current", "true");
      else li.removeAttribute("aria-current");
    });
    changed(at, $("a", items[at]).textContent);
  };
  addEventListener("scroll", look, { passive: true });
  addEventListener("resize", look);
  look();
}
if (document.body.classList.contains("page-privacy")) follow();
