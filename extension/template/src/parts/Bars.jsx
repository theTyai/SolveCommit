/** Rows of { name, count, color } as bars, the largest one full. */
export function Bars({ rows, label }) {
  const most = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="bars" aria-label={label}>
      {rows.map(({ name, count, color = 'var(--h3)' }) => (
        <li key={name}>
          <span className="bar-name">{name}</span>
          <span className="bar-track" aria-hidden="true"><span className="bar-fill" style={{ width: `${(count / most) * 100}%`, background: color }} /></span>
          <b className="bar-n">{count}</b>
        </li>
      ))}
    </ul>
  );
}
