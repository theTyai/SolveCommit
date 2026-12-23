import { useState } from 'react';
import { MONTH_LONG, MONTH_SHORT, monthDate, monthTotals } from '../data';

const MONTHS = 12;

/** Problems solved per month by difficulty or rating, stacked, for the last 12 months. */
export function Trends({ index }) {
  const levels = index.levels.list;
  const months = monthTotals(index).slice(-MONTHS);
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...months.map((m) => m.total));
  const shown = hover === null ? null : months[hover];
  return (
    <section className="panel trends" aria-labelledby="trend-h">
      <header className="sec-head">
        <h2 id="trend-h">Difficulty Trends</h2>
        <p className="keys">{levels.map((l) => <span key={l.name}><i style={{ background: l.color }} />{l.name}</span>)}</p>
      </header>
      <p className="trend-read" aria-live="polite">
        {shown ? (
          <>
            <b>{MONTH_LONG.format(monthDate(shown.month))}</b> · {shown.total} solved
            {levels.map((l) => <span key={l.name} style={{ color: l.text }}>{l.name} {shown.mix[l.name]}</span>)}
          </>
        ) : (
          <>Hover a month to see its split.</>
        )}
      </p>
      <div className="trend-chart" role="img" aria-label={months.map((m) => `${MONTH_LONG.format(monthDate(m.month))}: ${levels.map((l) => `${m.mix[l.name]} ${l.name}`).join(', ')}`).join('; ')}>
        {months.map((m, i) => (
          <div key={m.month} className={hover !== null && hover !== i ? 'col dim' : 'col'} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="col-n">{m.total || ''}</span>
            <span className="col-bar" style={{ height: `${(m.total / max) * 100}%` }}>
              {[...levels].reverse().map((l) => (m.mix[l.name] ? <i key={l.name} style={{ flexGrow: m.mix[l.name], background: l.color }} /> : null))}
            </span>
            <span className="col-label">{MONTH_SHORT.format(monthDate(m.month))}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
