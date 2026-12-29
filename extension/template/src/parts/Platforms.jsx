import { Link } from 'react-router';
import { platformRows } from '../data';
import { Mark } from './Mark';

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Every platform with its count and how hard its problems were. Each leads to its problems. */
export function Platforms({ index }) {
  const rows = platformRows(index);
  return (
    <ul className="plats">
      {rows.map((r) => (
        <li key={r.id}>
          <Link to={`/problems?platform=${r.id}`}>
            <Mark platform={r.id} />
            <span className="plat-name">{r.name}</span>
            <b>{r.count}</b>
            <span className="split" aria-hidden="true">{r.levels.map((l) => (r.mix[l.name] ? <i key={l.name} style={{ flexGrow: r.mix[l.name], background: l.color }} /> : null))}</span>
            <span className="plat-note">
              {r.levels.filter((l) => r.mix[l.name] && l.name !== 'Unrated').map((l) => <span key={l.name} style={{ color: l.text }}>{l.short} {r.mix[l.name]}</span>)}
              {r.last && <span className="plat-last">Last on {DAY.format(new Date(`${r.last}T00:00:00Z`))}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
