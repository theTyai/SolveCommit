import { readStats, show } from "./stats.js";

// Puts the visitor's own browser first. Without this script both are there, Firefox first.
if (!/firefox/i.test(navigator.userAgent)) {
  const own = document.querySelector('[data-for="chrome"]');
  own?.parentElement.prepend(own);
}

const stats = document.getElementById("stats");
if (stats) {
  const found = await readStats(stats.dataset.repo, {
    fetch: (url) => fetch(url),
    store: localStorage,
    now: Date.now(),
  });
  if (found) show(stats.querySelector("dl"), found);
}
