import { useState } from 'react';

/** LeetCode's solved card: a ring split by difficulty or rating, the total inside, the counts beside it. */
export function Solved({ levels, mix }) {
  const [hover, setHover] = useState(null);
  const total = levels.reduce((n, l) => n + mix[l.name], 0);
  const r = 58;
  const sweep = 0.75; // three quarters of a circle, open at the bottom
  const c = 2 * Math.PI * r;
  const gap = 4;
  let at = 0;
  return (
    <div className="solved">
      <div className="solved-ring">
        <svg viewBox="0 0 140 140" role="img" aria-label={`${total} solved: ${levels.map((l) => `${mix[l.name]} ${l.name}`).join(', ')}`}>
          <circle cx="70" cy="70" r={r} className="ring-track" strokeDasharray={`${c * sweep} ${c}`} transform="rotate(135 70 70)" />
          {levels.map(({ name: d, short, color, text }) => {
            const n = mix[d];
            if (!n || !total) return null;
            const len = (n / total) * c * sweep;
            const arc = (
              <circle
                key={d}
                cx="70"
                cy="70"
                r={r}
                className={hover && hover !== d ? 'ring-arc dim' : 'ring-arc'}
                stroke={color}
                strokeDasharray={`${Math.max(0.5, len - gap)} ${c}`}
                strokeDashoffset={-at}
                transform="rotate(135 70 70)"
                onMouseEnter={() => setHover(d)}
                onMouseLeave={() => setHover(null)}
              />
            );
            at += len;
            return arc;
          })}
        </svg>
        <p className="ring-mid">
          <b>{hover ? mix[hover] : total}</b>
          <span>{hover ? `${total ? Math.round((mix[hover] / total) * 100) : 0}% ${hover}` : 'Solved'}</span>
        </p>
      </div>
      <ul className={levels.length > 3 ? 'solved-split many' : 'solved-split'}>
        {levels.map(({ name: d, short, color, text }) => (
          <li key={d} onMouseEnter={() => setHover(d)} onMouseLeave={() => setHover(null)} className={hover && hover !== d ? 'dim' : ''}>
            <span style={{ color: text }}>{short}</span>
            <b>{mix[d]}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
