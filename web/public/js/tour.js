/** One solve followed through four stages. It starts with Submit, or by itself once it is on screen. */
import { $, $$, el, script, still } from "./dom.js";
import { heat, perDay, streaks, weeks } from "./journey.js";

const TIMES = [0, 4200, 4600, 0];

export function startTour(root, { today, solves, onSolved }) {
  const stages = $$(".stages li", root);
  const scenes = $$(".scene", root);
  const submit = $("#submit", root);
  const [title, where] = $$(".result > *", root);
  const { wait, stop } = script();
  let touched = false;

  function drawMini(list) {
    const days = perDay(list);
    $("#mini-total").textContent = list.length;
    $("#mini-streak").textContent = `${streaks(days.keys(), today).current} days`;
    $("#mini-map").replaceChildren(
      ...weeks(today, 22).flatMap((week) =>
        week.map((day) =>
          el("i", { className: `${day ? `lv${heat(days.get(day)?.length ?? 0)}` : "later"}${day === today ? " today" : ""}` }),
        ),
      ),
    );
  }

  /** Shows a stage. `playing` lets its line fill up towards the next one. */
  function show(at, playing = false) {
    if (at === 3) drawMini(onSolved());
    scenes.forEach((s, i) => s.classList.toggle("on", i === at));
    stages.forEach((li, i) => {
      li.className = i < at ? "done" : "";
      $("button", li).toggleAttribute("aria-current", i === at);
      if (i === at) $("button", li).setAttribute("aria-current", "step");
    });
    if (at === 3) stages[3].className = "done";
    if (!playing || still.matches) return;
    stages[at].style.setProperty("--time", `${TIMES[at]}ms`);
    // Two frames, so the line starts from empty.
    requestAnimationFrame(() => requestAnimationFrame(() => stages[at].classList.add("play")));
  }

  const ready = () => {
    scenes[0].classList.remove("accepted");
    title.textContent = "Ready to submit";
    where.textContent = "LeetCode, in your browser";
    submit.disabled = false;
  };

  async function play() {
    stop();
    ready();
    show(0);
    submit.disabled = true;
    title.textContent = "Judging…";
    await wait(1300);
    scenes[0].classList.add("accepted");
    title.textContent = "Accepted";
    where.textContent = "That was your part. The rest happens by itself.";
    submit.disabled = false;
    submit.textContent = "Submit again";
    if (still.matches) return;
    await wait(2200);
    for (const at of [1, 2]) {
      show(at, true);
      await wait(TIMES[at]);
    }
    show(3);
  }

  submit.onclick = () => {
    touched = true;
    void play();
  };
  stages.forEach((li, i) => {
    $("button", li).onclick = () => {
      touched = true;
      stop();
      ready();
      show(i);
    };
  });
  show(0);
  return () => {
    if (!touched && !still.matches) void play();
  };
}
