/** The popup in the hero. It goes through the same steps, with the same words, as the real one. */
import { $, $$, countUp, el, script } from "./dom.js";

const WAITING = [
  ["MARBLECOLL", "Marble Collection"],
  ["STSUM", "Subtree Sum"],
];

/** `sent` is told when the two problems reach GitHub. */
export function startPopup(root, note, sent) {
  const button = $(".pp-sync", root);
  const overall = $(".pp-overall", root);
  const pill = $(".pp-pill", root);
  const status = (text, tone = "") => {
    pill.textContent = text;
    pill.className = `pp-pill ${tone}`;
  };
  const recent = $(".pp-recent", root);
  const row = $('[data-site="codechef"]', root);
  const first = $$("li", recent).map((li) => li.cloneNode(true));
  const { wait } = script();
  let busy = false;

  const say = (count, text) => {
    $(".pp-count", row).textContent = `${count} of 58`;
    $("p", row).textContent = text;
    $(".meter", row).classList.toggle("full", count === 58);
  };

  async function sync() {
    if (busy) return;
    busy = true;
    if (button.dataset.done) {
      delete button.dataset.done;
      say(56, "2 problems still to push.");
      recent.replaceChildren(...first.map((li) => li.cloneNode(true)));
    }
    button.disabled = true;
    row.classList.add("busy");
    button.textContent = "Syncing…";
    overall.textContent = "2 problems still to push.";
    status("Syncing", "busy");
    note.textContent = "A demo of the popup, with example data.";
    say(56, "Reading your CodeChef history…");
    await wait(1300);
    for (const [i, [, title]] of WAITING.entries()) {
      say(56, `Reading solution ${i + 1} of 2 to push from CodeChef: ${title}…`);
      await wait(1300);
    }
    say(56, "Pushing 2 problems to GitHub (2 of 2)…");
    await wait(1200);
    for (const [number, title] of WAITING) {
      recent.prepend(el("li", { className: "new" }, el("span", {}, number), title));
      recent.lastElementChild.remove();
      sent();
      await wait(450);
    }
    say(58, "Up to date.");
    row.classList.remove("busy");
    status("Synced");
    const total = el("span", {}, "516");
    overall.replaceChildren(total, " problems saved on GitHub.");
    countUp(total, 516, 440, 900);
    root.classList.add("sent");
    setTimeout(() => root.classList.remove("sent"), 1500);
    button.disabled = false;
    button.textContent = "Sync now";
    button.dataset.done = "yes";
    note.textContent = "A demo of the popup. Press Sync now to replay it.";
    busy = false;
  }
  button.onclick = sync;
  return sync;
}
