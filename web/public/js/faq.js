/** Search and topics for the questions. Without this script they are all there, in one list. */
import { $, $$, el } from "./dom.js";

const sections = $$("#faq section");
const input = $("#q");
let topic = null;

const fold = (text) => text.toLowerCase().replaceAll("’", "'");

function look() {
  const words = fold(input.value).split(/\s+/).filter(Boolean);
  let found = 0;
  for (const section of sections) {
    let here = 0;
    for (const question of $$("details", section)) {
      const text = fold(`${section.dataset.topic} ${question.textContent}`);
      const fits = (!topic || topic === section.dataset.topic) && words.every((word) => text.includes(word));
      question.hidden = !fits;
      if (fits) here++;
    }
    section.hidden = !here;
    found += here;
  }
  $("#faq-none").hidden = found > 0;
  $("#faq-count").textContent = words.length || topic ? `${found} ${found === 1 ? "question" : "questions"}` : "";
}

const buttons = ["All", ...sections.map((s) => s.dataset.topic)].map((name) => {
  const button = el("button", { type: "button", aria: { "aria-pressed": String(name === "All") } }, name);
  button.onclick = () => {
    topic = name === "All" ? null : name;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
    look();
  };
  return button;
});
$("#faq .filters").append(...buttons);
input.oninput = look;
