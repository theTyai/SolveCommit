/** On every page: the menu on small screens, the bar's background once the page moves, and the visitor's own browser first. */
import { $ } from "./dom.js";
import { reveal } from "./reveal.js";

const top = $("#top");
const menu = $(".menu");
const open = (yes) => {
  top.classList.toggle("open", yes);
  menu.setAttribute("aria-expanded", String(yes));
};
menu.onclick = () => open(!top.classList.contains("open"));
$("#nav").addEventListener("click", (e) => e.target.closest("a") && open(false));
addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !top.classList.contains("open")) return;
  open(false);
  menu.focus();
});

const moved = () => top.classList.toggle("moved", scrollY > 8);
addEventListener("scroll", moved, { passive: true });
moved();

// The button for the visitor's own browser comes first and stands out. Without this script that is Firefox.
if (!/firefox/i.test(navigator.userAgent)) {
  const own = $('[data-for="chrome"]');
  own?.parentElement.prepend(own);
  own?.classList.add("main");
  if (own) $('[data-for="firefox"]')?.classList.remove("main");
}

if (!document.body.classList.contains("page-index")) reveal(".step-text, .shot, .faq section, .release-head, .group, .text h2, .text ul");
