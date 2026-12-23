/**
 * Decides whether things move: "motion" or "still" on <html>. The visitor's own choice wins, otherwise what their
 * system asks for. A plain script in the head, so nothing flashes before it is decided.
 */
(() => {
  const root = document.documentElement;
  const less = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let own = null;
  try {
    own = localStorage.getItem("motion");
  } catch {
    // Storage is switched off: the choice lasts for this page.
  }
  const apply = (on) => {
    root.classList.toggle("motion", on);
    root.classList.toggle("still", !on);
  };
  root.classList.add("js");
  apply(own ? own === "on" : !less);

  const choose = (value) => {
    let kept = true;
    try {
      localStorage.setItem("motion", value);
    } catch {
      kept = false;
    }
    apply(value === "on");
    // From the start, so the opening plays too.
    if (value === "on" && kept) location.reload();
  };

  addEventListener("DOMContentLoaded", () => {
    const ask = document.getElementById("motion-ask");
    const button = document.querySelector("[data-motion]");
    const label = () => (button.textContent = root.classList.contains("motion") ? "Pause animations" : "Play animations");
    ask.hidden = !(less && !own);
    button.hidden = false;
    label();
    button.onclick = () => {
      choose(root.classList.contains("motion") ? "off" : "on");
      ask.hidden = true;
      label();
    };
    for (const b of ask.querySelectorAll("button"))
      b.onclick = () => {
        ask.hidden = true;
        choose(b.dataset.motionSet);
        label();
      };
  });
})();
