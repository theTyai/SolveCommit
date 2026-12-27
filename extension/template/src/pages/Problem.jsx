import { Suspense, use, useState } from 'react';
import { Link, useParams } from 'react-router';
import { NotFound } from '../App';
import { badgeOf, codeOf, PLATFORMS, solutionUrl, useIndex, usePage } from '../data';
import { Code } from '../parts/Code';

const DAY = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const day = (d) => DAY.format(new Date(`${d}T00:00:00Z`));

/** One problem: what is known about it, when it was solved, and the solution itself. */
export function ProblemPage() {
  const index = useIndex();
  const { platform, number } = useParams();
  const p = index.problems.find((x) => x.id === `${platform}:${number}`);
  usePage(p ? p.title : 'Not found');
  if (!p) return <NotFound what="This problem" />;
  const at = index.problems.indexOf(p);
  const [newer, older] = [index.problems[at - 1], index.problems[at + 1]];
  const badge = badgeOf(p);
  const site = PLATFORMS[p.platform];
  const facts = [
    ['Platform', site],
    [p.platform === 'leetcode' ? 'Difficulty' : 'Rating', p.platform === 'leetcode' ? p.difficulty : p.rating],
    ['Language', p.langName],
    ['Runtime', p.runtime && `${p.runtime}${p.runtimeBeats != null ? `, faster than ${Math.round(p.runtimeBeats)}%` : ''}`],
    ['Memory', p.memory && `${p.memory}${p.memoryBeats != null ? `, less than ${Math.round(p.memoryBeats)}%` : ''}`],
    ['Acceptance', p.acceptance != null && `${Math.round(p.acceptance * 10) / 10}%`],
    ['Contest', p.contest],
    ['Accepted', p.solves > 1 && `${p.solves} times`],
  ].filter(([, value]) => value);
  const gh = solutionUrl(index, p);
  return (
    <article className="page problem">
      <header>
        <p className="crumb"><Link to="/problems">Problems</Link></p>
        <h1><span className="num">{p.number}.</span> {p.title}</h1>
        <p className="problem-sum">
          <span className="badge" style={{ '--c': badge.color }} title={badge.title}>{badge.label === '—' ? 'Unrated' : badge.label}</span>
          {p.days.length > 0 && <span>Solved on {day(p.days.at(-1))}</span>}
        </p>
        <p className="prow-links">
          <a className="btn" href={p.url} target="_blank" rel="noreferrer">Open on {site}</a>
          {gh && <a className="btn" href={gh} target="_blank" rel="noreferrer">View on GitHub</a>}
        </p>
      </header>
      <div className="problem-cols">
        <section aria-labelledby="code-h">
          <h2 id="code-h" className="sr">Solution</h2>
          <Suspense fallback={<p className="panel code-wait" role="status">Loading the solution…</p>}><Solution index={index} p={p} key={p.id} /></Suspense>
        </section>
        <aside aria-label="Details">
          <dl className="facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
          {p.topics.length > 0 && (
            <>
              <h2>Topics</h2>
              <p className="tags">{p.topics.map((t) => <Link key={t} to={`/problems?topic=${encodeURIComponent(t)}`}>{t}</Link>)}</p>
            </>
          )}
          {p.days.length > 1 && (
            <>
              <h2>Solved on {p.days.length} days</h2>
              <ul className="days">{[...p.days].reverse().map((d) => <li key={d}><Link to={`/activity?date=${d}`}>{day(d)}</Link></li>)}</ul>
            </>
          )}
        </aside>
      </div>
      <nav className="around" aria-label="Other problems">
        {newer ? <Link to={linkTo(newer)}><span>Newer</span>{newer.title}</Link> : <span />}
        {older && <Link to={linkTo(older)}><span>Older</span>{older.title}</Link>}
      </nav>
    </article>
  );
}
export const linkTo = (p) => `/problem/${p.platform}/${p.number}`;

function Solution({ index, p }) {
  const [copied, setCopied] = useState(false);
  const text = p.code ? use(codeOf(p)) : null;
  if (text === null)
    return (
      <p className="panel code-wait">
        {p.code ? "The solution didn't load. " : 'The code is not shown on this website. '}
        {index.repo && <a href={solutionUrl(index, p)} target="_blank" rel="noreferrer">See it on GitHub</a>}
      </p>
    );
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => { setCopied(true); setTimeout(() => setCopied(false), 1500); },
      () => {},
    );
  return (
    <div className="panel code">
      <header><span>{p.file}</span><button type="button" className="btn" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></header>
      <Code text={text} lang={p.lang} />
    </div>
  );
}
