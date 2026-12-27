import { useState } from 'react';
import { MONTH_LONG, MONTH_SHORT, monthDate, monthTotals } from '../data';

const MONTHS = 12;

/** Problems solved per month by difficulty or rating, stacked, for the last 12 months. With `onPick`, a month can be picked. */
export function Trends({ index, picked = null, onPick = null }) {
  const levels = index.levels.list;
  const months = monthTotals(index).slice(-MONTHS);
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...months.map((m) => m.total));
  const shown = hover === null ? months.find((m) => m.month === picked) : months[hover];
  return (
    <section className="panel trends" aria-labelledby="trend-h">
      <header className="sec-head">
        <h2 id="trend-h">Problems solved each month</h2>
        <p className="keys">{levels.map((l) => <span key={l.name}><i style={{ background: l.color }} />{l.name}</span>)}</p>
      </header>
      <p className="trend-read" aria-live="polite">
        {shown ? (
          <>
            <b>{MONTH_LONG.format(monthDate(shown.month))}</b> · {shown.total} solved
            {levels.map((l) => <span key={l.name} style={{ color: l.text }}>{l.name} {shown.mix[l.name]}</span>)}
          </>
        ) : (
          <>{onPick ? 'Pick a month to see it on the heatmap.' : 'Hover a month to see its split.'}</>
        )}
      </p>
      <div className="trend-chart" role="group" aria-label="Months">
        {months.map((m, i) => {
          const name = `${MONTH_LONG.format(monthDate(m.month))}: ${levels.map((l) => `${m.mix[l.name]} ${l.name}`).join(', ')}`;
          const Tag = onPick ? 'button' : 'div';
          return (
            <Tag
              key={m.month}
              {...(onPick ? { type: 'button', onClick: () => onPick(m.month), 'aria-pressed': m.month === picked } : { role: 'img' })}
              aria-label={name}
              className={`col${hover !== null && hover !== i ? ' dim' : ''}${m.month === picked ? ' picked' : ''}`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <span className="col-n">{m.total || ''}</span>
              <span className="col-bar" style={{ height: `${(m.total / max) * 100}%` }}>
                {[...levels].reverse().map((l) => (m.mix[l.name] ? <i key={l.name} style={{ flexGrow: m.mix[l.name], background: l.color }} /> : null))}
              </span>
              <span className="col-label">{MONTH_SHORT.format(monthDate(m.month))}</span>
            </Tag>
          );
        })}
      </div>
    </section>
  );
}
