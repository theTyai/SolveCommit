/** The homepage. The demos share one list of solves, so the solve you submit shows up in the portfolio. */
import { $, $$, countUp, el, script, still, whenSeen, whileSeen } from "./dom.js";
import { startField } from "./field.js";
import { dayOf, describe, makeJourney } from "./journey.js";
import { startPopup } from "./popup.js";
import { startPortfolio } from "./portfolio.js";
import { reveal } from "./reveal.js";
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

const popup = $("#popup");
const ring = startField($("#field"));
const sync = startPopup(popup, $("#popup-note"), () => ring(popup));
whenSeen(popup, () => !still.matches && setTimeout(sync, 2400), 0.5);
// The popup leans a little towards the pointer.
const hero = $(".hero-band");
const lean = (x, y) => {
  popup.style.setProperty("--ry", `${x * 9}deg`);
  popup.style.setProperty("--rx", `${y * -7}deg`);
};
hero.addEventListener("pointermove", (e) => {
  if (still.matches || e.pointerType !== "mouse") return;
  const box = popup.getBoundingClientRect();
  // Straight while the pointer is on it, so its buttons hold still.
  if (e.clientX > box.left && e.clientX < box.right && e.clientY > box.top && e.clientY < box.bottom) return lean(0, 0);
  lean(e.clientX / innerWidth - 0.75, e.clientY / innerHeight - 0.5);
});
hero.addEventListener("pointerleave", () => lean(0, 0));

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
whenSeen($("#portfolio"), () => portfolio.show(), 0.2);
$("#see-it").onclick = () => portfolio.point(solved.id);

// --- Features ---

// 18:00 to 23:00: a tick for every half-hourly check after the browser starts, and one for each submission.
const marks = [
  [1085, "start"],
  [1152, "sent"],
  [1307, "sent"],
];
for (let at = 1115; at <= 1380; at += 30) marks.push([at, ""]);
$("#ticks").append(
  ...marks.sort((a, b) => a[0] - b[0]).map(([at, className]) => el("i", { className, style: { "--at": (at - 1085) / 295 } })),
);
// These only move while they are on screen.
for (const part of [...$$(".features article"), $(".closing")]) whileSeen(part, (seen) => part.classList.toggle("live", seen));

const hold = $("#hold");
let over = false;
setInterval(() => {
  if (still.matches || !hold.closest(".live")) return;
  over = !over;
  hold.classList.toggle("over", over);
  $("span", hold).textContent = over ? "Contest over. 1 problem pushed." : "1 problem held until the contest ends.";
}, 4500);

const box = $("#import");
whenSeen(
  box,
  () => !still.matches && setTimeout(() => !$("button", box).disabled && !$("button", box).dataset.done && $("button", box).click(), 900),
  1,
);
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
  // The extension brings older solves in at most 5 at a time.
  for (let n = 133; n < 347; n += 5) {
    n = Math.min(n, 342);
    $(".fine", box).textContent = `Pushing ${n - 128} of 214 to GitHub`;
    await wait(90);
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
  ...Array.from({ length: 98 }, (_, i) =>
    el("i", {
      style: { "--c": i % 14, "--r": Math.floor(i / 14) },
      className: `lv${(i * 7 + ((i * i) % 11)) % 13 < 5 ? ((i * 3) % 4) + 1 : 0}`,
    }),
  ),
);

// --- Numbers from GitHub ---

const stats = $("#stats");
// Looked up only when used: with storage switched off, even naming it fails.
const store = { getItem: (key) => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) };
whenSeen(
  stats,
  async () => {
    const found = await readStats(stats.dataset.repo, { fetch: (url) => fetch(url), store, now: Date.now() });
    if (!found) return;
    show($("dl", stats), found);
    for (const dd of $$("dd", stats)) if (/^\d+$/.test(dd.textContent)) countUp(dd, Number(dd.textContent));
  },
  0,
);

reveal(
  ".head > *, .stages li, .stage, .portfolio, .features article, .explorer, .route, .facts div, #stats .row, .closing h2, .closing .lead, .closing .row",
);
