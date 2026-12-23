import { PLATFORMS, badgeOf, solutionUrl } from '../data';

const TAGS = 3;

const Out = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3h7v7M13 3 4 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const CodeIcon = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 4 2 8l3.5 4M10.5 4 14 8l-3.5 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/** One problem: number, title, difficulty, its topic tags, and buttons to its page and the solution on GitHub. */
export function ProblemRow({ index, p }) {
  const gh = solutionUrl(index, p);
  const site = PLATFORMS[p.platform];
  const badge = badgeOf(p);
  const more = p.topics.length - TAGS;
  return (
    <li className="prow">
      <div className="prow-main">
        <a href={p.url} target="_blank" rel="noreferrer" className="prow-title">
          <span className="num">{p.number}.</span> {p.title}
        </a>
        {p.topics.length > 0 && (
          <p className="tags">
            {p.topics.slice(0, TAGS).map((t) => <span key={t}>{t}</span>)}
            {more > 0 && <span className="more" title={p.topics.slice(TAGS).join(', ')}>+{more}</span>}
          </p>
        )}
      </div>
      <span className="badge" style={{ '--c': badge.color }} title={badge.title}>{badge.label}</span>
      <span className="prow-links">
        <a className="btn" href={p.url} target="_blank" rel="noreferrer" aria-label={`${p.title} on ${site}`}><Out />{site}</a>
        {gh && <a className="btn gh" href={gh} target="_blank" rel="noreferrer" aria-label={`Solution to ${p.title} on GitHub`}><CodeIcon />{p.langName || 'Code'}</a>}
      </span>
    </li>
  );
}
