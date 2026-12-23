import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { countMix, familyId, topicGroups, useView } from '../data';
import { Empty, PlatformFilter } from '../log/PlatformFilter';
import { ProblemRow } from '../log/ProblemRow';

/** Every problem, grouped by its most specific technique. */
export function TopicsPage() {
  const index = useView();
  const { hash } = useLocation();
  const groups = topicGroups(index);
  useEffect(() => {
    document.title = 'Topics · SolveCommit';
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  if (!index.problems.length) return <Empty />;
  return (
    <article className="page topics">
      <header className="topics-head">
        <h1>Topics</h1>
        <p>{index.problems.length} problems in {groups.length} topics. Each problem sits under its most specific technique.</p>
      </header>
      <PlatformFilter view={index} />
      <nav className="chips" aria-label="Topics">
        {groups.map((g) => (
          <a key={g.name} href={`#${familyId(g.name)}`} onClick={(e) => { e.preventDefault(); document.getElementById(familyId(g.name))?.scrollIntoView({ behavior: 'smooth' }); }}>
            {g.name} <span>{g.problems.length}</span>
          </a>
        ))}
      </nav>
      {groups.map((g) => {
        const mix = countMix(index, g.problems);
        return (
          <section key={g.name} id={familyId(g.name)} className="panel topic" aria-labelledby={`${familyId(g.name)}-h`}>
            <header>
              <h2 id={`${familyId(g.name)}-h`}>{g.name}</h2>
              <p className="topic-mix">
                {index.levels.list.map((l) => (mix[l.name] ? <span key={l.name} style={{ color: l.text }}>{l.short} {mix[l.name]}</span> : null))}
                <b>{g.problems.length}</b>
              </p>
            </header>
            <ol className="rows">
              {g.problems.map((p) => <ProblemRow key={p.id} index={index} p={p} />)}
            </ol>
          </section>
        );
      })}
    </article>
  );
}
