import { useState } from 'react';
import { topicCounts } from '../data';

const SHOWN = 12;

/** "What You're Learning": topics by how many solved problems carry them. */
export function Learning({ index }) {
  const [all, setAll] = useState(false);
  const topics = topicCounts(index);
  if (!topics.length) return null;
  const max = topics[0].count;
  const least = topics.at(-1).count;
  const list = all ? topics : topics.slice(0, SHOWN);
  const weakest = topics.filter((t) => t.count === least);
  return (
    <section className="panel learning" aria-labelledby="learn-h">
      <header className="sec-head">
        <h2 id="learn-h">What You're Learning</h2>
        <p>{topics.length} topics across {index.problems.length} problems</p>
      </header>
      <p className="learn-ends">
        <span><i className="dot strong" />Strongest: <b>{topics[0].topic}</b> · {max}</span>
        <span>
          <i className="dot weak" />Least practised: <b>{weakest.slice(0, 3).map((t) => t.topic).join(', ')}{weakest.length > 3 ? ` +${weakest.length - 3} more` : ''}</b> · {least}
        </span>
      </p>
      <ol className="bars">
        {list.map((t, i) => {
          const strong = i === 0;
          const weak = t.count === least && topics.length > 1;
          return (
            <li key={t.topic} className={strong ? 'strong' : weak ? 'weak' : ''} title={index.levels.list.map((l) => `${l.name} ${t.mix[l.name]}`).join(' · ')}>
              <span className="bar-name">{t.topic}</span>
              <span className="bar-track" aria-hidden="true">
                <span className="bar-fill" style={{ width: `${(t.count / max) * 100}%` }}>
                  {index.levels.list.map((l) => (t.mix[l.name] ? <i key={l.name} style={{ flexGrow: t.mix[l.name], background: l.color }} /> : null))}
                </span>
              </span>
              <b className="bar-n">{t.count}</b>
            </li>
          );
        })}
      </ol>
      {topics.length > SHOWN && (
        <button type="button" className="text-btn" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? 'Show top 12' : `Show all ${topics.length} topics`}
        </button>
      )}
    </section>
  );
}
