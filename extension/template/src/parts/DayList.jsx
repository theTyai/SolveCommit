import { useRef, useState } from 'react';
import { ProblemRow } from './ProblemRow';

const LONG = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const PER_PAGE = 3;

/** The picked day's questions, three at a time, so the panel keeps its height however busy the day was. */
export function DayList({ index, date, day }) {
  // Keyed by date and platform, so another choice starts on its first page.
  return <DayPages key={`${date} ${index.platform}`} index={index} date={date} day={day} />;
}

function DayPages({ index, date, day }) {
  const slider = useRef(null);
  const [page, setPage] = useState(0);
  const problems = day?.problems ?? [];
  const n = problems.length;
  const pages = [];
  for (let i = 0; i < n; i += PER_PAGE) pages.push(problems.slice(i, i + PER_PAGE));
  const many = pages.length > 1;
  const from = page * PER_PAGE + 1;
  const to = Math.min(n, from + PER_PAGE - 1);

  const go = (to) => {
    const el = slider.current;
    if (!el || to < 0 || to >= pages.length) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: to * el.clientWidth, behavior: still ? 'auto' : 'smooth' });
  };

  return (
    <section className="panel daylist" aria-labelledby="daylist-h">
      <header>
        <div aria-live="polite">
          <h2 id="daylist-h">{LONG.format(new Date(`${date}T00:00:00Z`))}</h2>
          <p className="day-sum">
            <b>{n}</b> {n === 1 ? 'problem' : 'problems'} solved
            {day && index.levels.list.map((l) => (day.mix[l.name] ? <span key={l.name} className="pill" style={{ color: l.text }}>{day.mix[l.name]} {l.short}</span> : null))}
          </p>
        </div>
        {many && (
          <div className="pager">
            <span className="pager-dots" aria-hidden="true">{pages.map((_, i) => <i key={i} className={i === page ? 'on' : ''} />)}</span>
            <span className="pager-n" aria-live="polite">{from === to ? from : `${from}–${to}`} of {n}</span>
            <button type="button" onClick={() => go(page - 1)} disabled={page === 0} aria-label="Previous problems"><Chevron d="M10 3 5 8l5 5" /></button>
            <button type="button" onClick={() => go(page + 1)} disabled={page === pages.length - 1} aria-label="Next problems"><Chevron d="m6 3 5 5-5 5" /></button>
          </div>
        )}
      </header>
      {n ? (
        <div
          ref={slider}
          className="slider"
          role="group"
          aria-label={many ? 'Problems, three at a time. Left and right arrow keys change the page.' : 'Problems'}
          tabIndex={many ? 0 : undefined}
          onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          onKeyDown={(e) => {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (!many || !step) return;
            e.preventDefault();
            go(page + step);
          }}
        >
          {pages.map((ps, i) => (
            <ol key={i} className="rows" start={i * PER_PAGE + 1} inert={i !== page}>
              {ps.map((p) => <ProblemRow key={p.id} index={index} p={p} />)}
            </ol>
          ))}
        </div>
      ) : (
        <p className="empty">No problems solved on this day.</p>
      )}
    </section>
  );
}

const Chevron = ({ d }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
