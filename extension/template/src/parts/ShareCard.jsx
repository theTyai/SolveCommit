import { useRef, useState } from 'react';
import { byDate, platformRows, solvedDays, streaks, useIndex } from '../data';

const [W, H] = [1200, 630];
const CELL = 19;
const GAP = 5;

/** The picture's text and colours come from the page, so it matches the theme that is on. */
function draw(canvas, index) {
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(`--${name}`).trim();
  const font = (weight, size, family = 'sans') => `${weight} ${size}px ${color(family)}`;
  const c = canvas.getContext('2d');
  const write = (text, x, y, f, fill, max) => {
    c.font = f;
    c.fillStyle = fill;
    let s = text;
    while (max && s.length > 1 && c.measureText(s).width > max) s = `${s.slice(0, -2).trimEnd()}…`;
    c.fillText(s, x, y);
    return c.measureText(s).width;
  };
  c.fillStyle = color('bg');
  c.fillRect(0, 0, W, H);
  write(index.title, 64, 112, font(700, 54), color('ink'), W - 128);
  const s = streaks(index);
  const total = index.problems.length;
  let x = 64;
  for (const [n, what] of [[total, total === 1 ? 'problem solved' : 'problems solved'], [s.active, s.active === 1 ? 'active day' : 'active days'], [s.longest, 'day longest streak']]) {
    const wide = Math.max(write(String(n), x, 216, font(700, 64), color('accent')), write(what, x, 252, font(400, 24), color('soft')));
    x += wide + 56;
  }
  // The last weeks of the calendar, as many as fit.
  const days = byDate(index);
  const weeks = Math.floor((W - 128 + GAP) / (CELL + GAP));
  const today = Date.parse(index.today);
  const start = today - (new Date(today).getUTCDay() + (weeks - 1) * 7) * 86400000;
  for (let i = 0; start + i * 86400000 <= today; i++) {
    const n = days.get(new Date(start + i * 86400000).toISOString().slice(0, 10))?.problems.length ?? 0;
    c.fillStyle = color(`h${n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4}`);
    c.beginPath();
    c.roundRect(64 + Math.floor(i / 7) * (CELL + GAP), 306 + (i % 7) * (CELL + GAP), CELL, CELL, 4);
    c.fill();
  }
  x = 64;
  for (const r of platformRows(index)) {
    x += write(r.name, x, 536, font(600, 25), color('ink')) + 9;
    x += write(String(r.count), x, 536, font(400, 25), color('soft')) + 30;
  }
  write(location.host + location.pathname.replace(/\/$/, ''), 64, 586, font(400, 22), color('soft'), W - 128);
}

/** A picture of the profile to download or share, and the page's address. */
export function ShareCard() {
  const index = useIndex();
  const dialog = useRef(null);
  const canvas = useRef(null);
  const [said, setSaid] = useState('');
  const canShare = Boolean(navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
  const page = location.href.replace(/#.*$/, '');
  const open = async () => {
    setSaid('');
    dialog.current.showModal();
    await document.fonts.ready;
    draw(canvas.current, index);
  };
  const picture = () => new Promise((done) => canvas.current.toBlob(done, 'image/png'));
  const download = async () => {
    const url = URL.createObjectURL(await picture());
    Object.assign(document.createElement('a'), { href: url, download: 'coding-portfolio.png' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaid('Picture downloaded.');
  };
  const share = async () => {
    const files = [new File([await picture()], 'coding-portfolio.png', { type: 'image/png' })];
    await navigator.share({ files, url: page, title: index.title }).catch(() => {});
  };
  const copy = () => navigator.clipboard.writeText(page).then(() => setSaid('Link copied.'), () => setSaid(page));
  return (
    <>
      <button type="button" className="btn" onClick={open}>Share</button>
      <dialog ref={dialog} className="share" aria-labelledby="share-h" onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <div>
          <header><h2 id="share-h">Share this portfolio</h2><button type="button" className="btn" onClick={() => dialog.current.close()}>Close</button></header>
          <canvas ref={canvas} width={W} height={H} role="img" aria-label={`${index.title}: ${index.problems.length} problems solved on ${solvedDays(index).length} days`} />
          <p>
            <button type="button" className="btn main" onClick={download}>Download picture</button>
            {canShare && <button type="button" className="btn" onClick={share}>Share picture</button>}
            <button type="button" className="btn" onClick={copy}>Copy link</button>
            <span role="status">{said}</span>
          </p>
        </div>
      </dialog>
    </>
  );
}
