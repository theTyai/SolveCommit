/** The homepage. The demos share one list of solves, so the solve you submit shows up in the portfolio. */
import { $, $$, el, script, whenSeen } from "./dom.js";
import { dayOf, describe, makeJourney } from "./journey.js";
import { startPopup } from "./popup.js";
import { startPortfolio } from "./portfolio.js";
import { readStats, show } from "./stats.js";
import { startTour } from "./tour.js";

const today = dayOf(Date.now());
const before = makeJourney(today);
const solved = {
  ...describe([0, 746, "Min Cost Climbing Stairs", 0, []]),
  topics: ["Array", "Dynamic Programming"],
  day: today,
  language: "C++",
};
const after = [solved, ...before];

const sync = startPopup($("#popup"), $("#popup-note"));
whenSeen($("#popup"), () => !matchMedia("(prefers-reduced-motion: reduce)").matches && setTimeout(sync, 1400), 0.6);

const portfolio = startPortfolio($("#portfolio"), { today, solves: before });
let added = false;
const play = startTour($("#tour"), {
  today,
  solves: before,
  onSolved() {
    if (!added) portfolio.update(after);
    added = true;
    return after;
  },
});
whenSeen($("#submit"), play, 1);
$("#see-it").onclick = () => portfolio.point(solved.id);

// --- Features ---

// 18:00 to 23:00: a tick for every half-hourly check after the browser starts, and one for each submission.
const marks = [
  [1085, "start"],
  [1152, "sent"],
  [1307, "sent"],
];
for (let at = 1115; at <= 1380; at += 30) marks.push([at, ""]);
$("#ticks").append(...marks.sort((a, b) => a[0] - b[0]).map(([, className]) => el("i", { className })));

const box = $("#import");
$("button", box).onclick = async (e) => {
  const { wait } = script();
  const { target } = e;
  const again = target.dataset.done;
  const put = (n) => {
    $("b", box).textContent = n;
    $(".meter i", box).style.setProperty("width", `${(n / 342) * 100}%`);
  };
  if (again) {
    delete target.dataset.done;
    put(128);
  }
  target.disabled = true;
  // The extension brings a big import in batches of 50.
  for (const n of [178, 228, 278, 328, 342]) {
    $(".fine", box).textContent = `Pushing ${n - 128} of 214 to GitHub`;
    await wait(650);
    put(n);
  }
  $(".fine", box).textContent = "Nothing left to import";
  target.textContent = "Show it again";
  target.dataset.done = "yes";
  target.disabled = false;
};

const versions = [
  ["solution.cpp", "C++", "3 ms", "17.7 MB", "Once"],
  ["solution.py", "Python3", "7 ms", "18.2 MB", "Twice"],
  ["solution.cpp", "C++", "0 ms", "17.5 MB", "3 times"],
];
let version = 0;
$("#meta button").onclick = () => {
  version = (version + 1) % versions.length;
  const [file, ...facts] = versions[version];
  $("#meta code").textContent = file;
  $$("#meta dd").forEach((dd, i) => dd.replaceWith(el("dd", { className: "changed" }, facts[i])));
};

// --- The repo ---

const files = $$("#explorer .tree button");
const openFile = (button) => {
  for (const b of files) {
    b.setAttribute("aria-pressed", String(b === button));
    document.getElementById(b.getAttribute("aria-controls")).classList.toggle("on", b === button);
  }
};
for (const button of files) button.onclick = () => openFile(button);
openFile(files[0]);

$("#closing-map").append(
  ...Array.from({ length: 98 }, (_, i) => el("i", { className: `lv${(i * 7 + ((i * i) % 11)) % 13 < 5 ? ((i * 3) % 4) + 1 : 0}` })),
);

// --- Numbers from GitHub ---

const stats = $("#stats");
// Looked up only when used: with storage switched off, even naming it fails.
const store = { getItem: (key) => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) };
whenSeen(
  stats,
  async () => {
    const found = await readStats(stats.dataset.repo, { fetch: (url) => fetch(url), store, now: Date.now() });
    if (found) show($("dl", stats), found);
  },
  0,
);
