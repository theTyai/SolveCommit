import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DIFFICULTIES, languages, search, SORTS, topicCounts, usePage, useView } from '../data';
import { Empty, PlatformFilter } from '../parts/PlatformFilter';
import { ProblemRow } from '../parts/ProblemRow';

const PAGE = 30;

/** Every problem, with search, filters and sorting. All of it is in the address, so a search can be shared. */
export function ProblemsPage() {
  const index = useView();
  usePage('Problems');
  const [params, setParams] = useSearchParams();
  const get = (key) => params.get(key) ?? '';
  const [text, setText] = useState(get('q'));
  const [limit, setLimit] = useState(PAGE);
  const list = useRef(null);
  const set = (change) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(change)) value ? next.set(key, value) : next.delete(key);
    setLimit(PAGE);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  // The address follows once typing pauses. Browsers refuse to change it dozens of times in a row.
  useEffect(() => {
    if (text === get('q')) return;
    const wait = setTimeout(() => set({ q: text }), 250);
    return () => clearTimeout(wait);
  }, [text]);

  if (!index.problems.length) return <Empty />;
  const found = search(index, { text, level: get('level'), topic: get('topic'), lang: get('lang'), sort: get('sort') });
  const shown = found.slice(0, limit);
  const rated = index.problems.some((p) => p.platform !== 'leetcode');
  const levels = [
    ...(index.problems.some((p) => p.platform === 'leetcode') ? DIFFICULTIES : []),
    ...(rated ? ['Under 1000', '1000–1399', '1400–1899', '1900 and up', 'Unrated'] : []),
  ];
  const filtered = text || ['level', 'topic', 'lang'].some(get);
  const more = () => {
    const at = shown.length;
    setLimit(limit + PAGE);
    // The keyboard goes on with the first new row.
    requestAnimationFrame(() => list.current?.children[at]?.querySelector('a')?.focus({ preventScroll: true }));
  };
  return (
    <article className="page">
      <header className="page-head">
        <h1>Problems</h1>
        <p role="status">{filtered ? `${found.length} of ${index.problems.length}` : `${found.length} solved`}</p>
      </header>
      <PlatformFilter view={index} />
      <form className="find" role="search" onSubmit={(e) => e.preventDefault()}>
        <input type="search" value={text} onChange={(e) => { setText(e.target.value); setLimit(PAGE); }} placeholder="Search by name, number or topic" aria-label="Search problems by name, number or topic" />
        <Pick label="Difficulty" all="Any difficulty" value={get('level')} options={levels} onChange={(level) => set({ level })} />
        <Pick label="Topic" all="Any topic" value={get('topic')} options={topicCounts(index).map((t) => t.topic)} onChange={(topic) => set({ topic })} />
        <Pick label="Language" all="Any language" value={get('lang')} options={languages(index).map(([name]) => name)} onChange={(lang) => set({ lang })} />
        <Pick label="Sort by" all="Newest first" value={get('sort')} options={Object.entries(SORTS).map(([id, s]) => [id, s.name])} onChange={(sort) => set({ sort })} />
      </form>
      {found.length ? (
        <div className="panel"><ol className="rows" ref={list}>{shown.map((p) => <ProblemRow key={p.id} index={index} p={p} dated />)}</ol></div>
      ) : (
        <div className="panel no-match">
          <p>No problem matches.</p>
          <button type="button" className="btn" onClick={() => { setText(''); set({ q: '', level: '', topic: '', lang: '' }); }}>Clear search and filters</button>
        </div>
      )}
      {found.length > shown.length && (
        <p className="more-row"><button type="button" className="btn" onClick={more}>Show more</button> <span>{shown.length} of {found.length}</span></p>
      )}
    </article>
  );
}

function Pick({ label, all, value, options, onChange }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all}</option>
      {options.map((o) => { const [id, name] = [o].flat().length > 1 ? o : [o, o]; return <option key={id} value={id}>{name}</option>; })}
    </select>
  );
}
