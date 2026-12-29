/** The squares behind the hero: a contribution graph that lights up near the pointer, and in a ring after each commit. */
import { still, whileSeen } from "./dom.js";

const SIZE = 26;

export function startField(canvas) {
  const area = canvas.parentElement;
  const pen = canvas.getContext("2d");
  let cells = [];
  let columns = 0;
  let rings = [];
  let pointer = null;
  let running = false;
  let last = 0;
  // The squares have the colours of the theme that is on.
  let colors = [];
  let empty = "";
  const paint = () => {
    const css = getComputedStyle(document.documentElement);
    colors = [1, 2, 3, 4].map((n) => css.getPropertyValue(`--h${n}`).trim());
    empty = css.getPropertyValue("--cell").trim();
  };
  paint();
  addEventListener("themechange", () => {
    paint();
    draw(performance.now());
  });

  function size() {
    const sharp = Math.min(devicePixelRatio, 2);
    const { width, height } = area.getBoundingClientRect();
    canvas.width = width * sharp;
    canvas.height = height * sharp;
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    columns = Math.ceil(width / SIZE);
    cells = Array.from({ length: columns * Math.ceil(height / SIZE) }, () => ({ light: Math.random() < 0.08 ? Math.random() * 0.8 : 0 }));
    draw(0);
  }

  function draw(now) {
    pen.clearRect(0, 0, canvas.width, canvas.height);
    rings = rings.filter((ring) => now - ring.start < 1900);
    cells.forEach((cell, i) => {
      const x = (i % columns) * SIZE;
      const y = Math.floor(i / columns) * SIZE;
      for (const ring of rings) {
        const off = Math.abs(Math.hypot(x - ring.x, y - ring.y) - (now - ring.start) * 0.62);
        if (off < 34) cell.light = Math.max(cell.light, 1 - off / 60);
      }
      if (pointer) {
        const near = 1 - Math.hypot(x + 11 - pointer.x, y + 11 - pointer.y) / 130;
        if (near > 0) cell.light = Math.max(cell.light, near);
      }
      const lit = cell.light > 0.04;
      pen.globalAlpha = lit ? 0.25 + cell.light * 0.6 : 1;
      pen.fillStyle = lit ? colors[Math.min(3, Math.floor(cell.light * 4))] : empty;
      pen.beginPath();
      pen.roundRect(x, y, SIZE - 5, SIZE - 5, 4);
      pen.fill();
      pen.globalAlpha = 1;
      cell.light *= 0.965;
    });
  }

  function frame(now) {
    if (!running || still.matches) return;
    requestAnimationFrame(frame);
    // 30 pictures a second are plenty for this.
    if (now - last < 32) return;
    last = now;
    for (let n = 0; n < 2; n++) if (Math.random() < 0.55) cells[Math.floor(Math.random() * cells.length)].light = 0.5 + Math.random() * 0.5;
    draw(now);
  }

  new ResizeObserver(size).observe(area);
  whileSeen(area, (seen) => {
    const was = running;
    running = seen;
    if (seen && !was) requestAnimationFrame(frame);
  });
  area.addEventListener("pointermove", (e) => {
    const box = area.getBoundingClientRect();
    pointer = { x: e.clientX - box.left, y: e.clientY - box.top };
  });
  area.addEventListener("pointerleave", () => (pointer = null));

  /** A ring of light from the middle of `from`. */
  return (from) => {
    const [a, b] = [area.getBoundingClientRect(), from.getBoundingClientRect()];
    rings.push({ x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, start: performance.now() });
  };
}
