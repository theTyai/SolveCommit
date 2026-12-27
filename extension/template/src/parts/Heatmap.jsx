import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LEETCODE_ZONE, resetTime } from '../day.js';

const MONTH = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const TIP = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const TIP_LONG = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const at = (date) => Date.parse(`${date}T00:00:00Z`);
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const shiftDay = (date, n) => iso(at(date) + n * 86400000);

/** Shade by problems solved that day, like LeetCode's and GitHub's calendars. */
const level = (n) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4);

function blocks(first, last) {
  const out = [];
  for (let m = first; m <= last; ) {
    const start = at(`${m}-01`);
    const lead = new Date(start).getUTCDay();
    const len = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
    const weeks = [];
    for (let i = 0; i < lead + len; i++) {
      const w = Math.floor(i / 7);
      (weeks[w] ??= Array(7).fill(null))[i % 7] = i < lead ? null : iso(start + (i - lead) * 86400000);
    }
    out.push({ month: m, weeks });
    const d = new Date(start);
    d.setUTCMonth(d.getUTCMonth() + 1);
    m = d.toISOString().slice(0, 7);
  }
  return out;
}

/**
 * The base of the page: one block of week columns per month, from the first month with a
 * solve to this month, scrolled to the newest end. Drag, swipe, scroll or use the arrow keys.
 */
export function Heatmap({ byDate, levels, leetcode, first, today, timeZone, selected, onPick }) {
  const scroller = useRef(null);
  const drag = useRef(null);
  const keyed = useRef(false);
  const [tip, setTip] = useState(null);
  const months = blocks(first.slice(0, 7), today.slice(0, 7));
  const columns = months.reduce((n, b) => n + b.weeks.length, 0);
  const [cell, setCell] = useState(14);

  // Cells grow with the width so the months fill the panel; below 12px the row scrolls instead.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const fit = () => {
      const room = el.clientWidth - months.length * 14 - 8; // month gaps and year rule
      setCell(Math.max(12, Math.min(24, Math.floor(room / columns) - 4)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [columns, months.length]);

  // Start at the newest end, like LeetCode.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [months.length, cell]);

  // Keep the picked day in view, and keyboard focus on it when the keys moved it.
  useEffect(() => {
    const cell = scroller.current?.querySelector(`[data-date="${selected}"]`);
    if (!cell) return;
    if (keyed.current) {
      keyed.current = false;
      cell.focus({ preventScroll: true });
    }
    const el = scroller.current;
    const box = cell.getBoundingClientRect();
    const view = el.getBoundingClientRect();
    if (box.left < view.left + 8 || box.right > view.right - 8) el.scrollLeft += box.left - view.left - view.width / 2;
  }, [selected]);

  const onKey = (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = shiftDay(selected, step);
    if (next < `${first.slice(0, 7)}-01` || next > today) return;
    keyed.current = true;
    onPick(next);
  };

  const show = (date, el) => {
    const r = el.getBoundingClientRect();
    setTip({ date, x: r.left + r.width / 2, y: r.top });
  };
  const tipDay = tip && byDate.get(tip.date);
  const tipN = tipDay?.problems.length ?? 0;

  return (
    <div className="heat">
      <div
        ref={scroller}
        className="heat-scroll"
        style={{ '--cell': `${cell}px` }}
        role="grid"
        aria-label="Problems solved per day. Arrow keys move between days."
        onKeyDown={onKey}
        onScroll={() => setTip(null)}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0) return;
          drag.current = { x: e.clientX, left: scroller.current.scrollLeft, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          if (Math.abs(dx) > 4) d.moved = true;
          if (d.moved) scroller.current.scrollLeft = d.left - dx;
        }}
        onPointerUp={() => setTimeout(() => (drag.current = null))}
        onPointerLeave={() => (drag.current = null)}
      >
        {months.map((b, i) => {
          const year = b.month.slice(0, 4);
          const newYear = i === 0 || months[i - 1].month.slice(0, 4) !== year;
          return (
            <div key={b.month} className={newYear && i > 0 ? 'heat-month new-year' : 'heat-month'} role="rowgroup">
              <span className="heat-year" aria-hidden="true">{newYear ? year : ''}</span>
              <div className="heat-weeks">
                {b.weeks.map((w, c) => (
                  <div key={c} className="heat-week" role="row">
                    {w.map((date, r) => {
                      if (!date) return <span key={r} className="heat-cell blank" />;
                      const n = byDate.get(date)?.problems.length ?? 0;
                      const sel = date === selected;
                      return (
                        <button
                          key={r}
                          type="button"
                          role="gridcell"
                          data-date={date}
                          className={`heat-cell h${level(n)}${sel ? ' sel' : ''}${date > today ? ' future' : ''}`}
                          tabIndex={sel ? 0 : -1}
                          aria-label={`${n} ${n === 1 ? 'problem' : 'problems'} on ${TIP.format(new Date(at(date)))}`}
                          aria-selected={sel}
                          disabled={date > today}
                          onClick={() => !drag.current?.moved && onPick(date)}
                          onMouseEnter={(e) => show(date, e.currentTarget)}
                          onFocus={(e) => show(date, e.currentTarget)}
                          onMouseLeave={() => setTip(null)}
                          onBlur={() => setTip(null)}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
              <span className="heat-label">{MONTH.format(new Date(at(`${b.month}-01`)))}</span>
            </div>
          );
        })}
      </div>
      <div className="heat-foot">
        <p>{timeZone === LEETCODE_ZONE ? `${leetcode ? 'LeetCode day, resets' : 'A new day starts'} at ${resetTime()} your time` : `Days counted in ${timeZone.replaceAll('_', ' ')} time`}</p>
        <p className="heat-legend" aria-hidden="true">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`heat-cell h${l}`} />)}
          <span>More</span>
        </p>
      </div>
      {tip && (
        <div className="tip heat-tip" role="tooltip" style={{ left: tip.x, top: tip.y }}>
          <span className="tip-date">{TIP_LONG.format(new Date(at(tip.date)))}</span>
          <b>{tipN ? `${tipN} ${tipN === 1 ? 'problem' : 'problems'} solved` : 'No problems solved'}</b>
          {tipDay && (
            <span className="tip-mix">
              {levels.map((l) => <span key={l.name} style={{ color: l.text }}>{l.short} {tipDay.mix[l.name]}</span>)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
