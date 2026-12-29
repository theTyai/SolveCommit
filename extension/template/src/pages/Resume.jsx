import { Link } from 'react-router';
import { DIFFICULTIES, languages, levelOf, platformRows, solvedDays, streaks, topicCounts, useIndex, usePage } from '../data';
import { Empty } from '../parts/PlatformFilter';

const SINCE = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const list = (items) => new Intl.ListFormat('en').format(items);

/** Everything on one sheet of paper, for a printer, a PDF or a recruiter in a hurry. Always black on white when printed. */
export function ResumePage() {
  const index = useIndex();
  usePage('Résumé');
  if (!index.problems.length) return <Empty />;
  const { profile, problems, title } = index;
  const s = streaks(index);
  const first = solvedDays(index).at(-1)?.date;
  const count = (level) => problems.filter((p) => levelOf(p) === level).length;
  const hardest = [...problems]
    .filter((p) => p.difficulty === 'Hard' || p.rating >= 1600)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (a.acceptance ?? 100) - (b.acceptance ?? 100));
  // Some of each platform, not only those with the highest numbers.
  const picked = [...hardest.filter((p) => p.rating).slice(0, 4), ...hardest.filter((p) => !p.rating)].slice(0, 8);
  const page = location.href.replace(/#.*$/, '');
  return (
    <article className="page resume">
      <p className="resume-do"><Link className="btn" to="/">Back to the portfolio</Link><button type="button" className="btn main" onClick={() => print()}>Print or save as PDF</button></p>
      <div className="sheet">
        <header>
          <h1>{profile?.name ?? title}</h1>
          {profile?.bio && <p>{profile.bio}</p>}
          <ul>
            <li><a href={page}>{page.replace(/^https?:\/\/|\/$/g, '')}</a></li>
            {(profile?.links ?? []).map(({ id, url }) => <li key={id}><a href={url}>{url.replace(/^https?:\/\/(www\.)?|\/$/g, '')}</a></li>)}
          </ul>
        </header>
        <section>
          <h2>Problem solving</h2>
          <p>
            Solved {problems.length} coding problems{first ? ` on ${s.active} days since ${SINCE.format(new Date(`${first}T00:00:00Z`))}` : ''}, with a longest streak of {s.longest} {s.longest === 1 ? 'day' : 'days'}.
            {DIFFICULTIES.some(count) && ` ${list(DIFFICULTIES.filter(count).map((d) => `${count(d)} ${d.toLowerCase()}`))} by difficulty.`}
          </p>
          <table>
            <tbody>
              {platformRows(index).map((r) => (
                <tr key={r.id}>
                  <th scope="row">{r.name}</th>
                  <td>{r.count} solved</td>
                  <td>{r.id === 'codeforces' && profile?.rating ? `Rated ${profile.rating}` : r.levels.filter((l) => r.mix[l.name] && l.name !== 'Unrated').map((l) => `${r.mix[l.name]} ${l.name.toLowerCase()}`).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2>Languages</h2>
          <p>{languages(index).slice(0, 6).map(([name, n]) => `${name} (${n})`).join(', ')}</p>
        </section>
        {topicCounts(index).length > 0 && (
          <section>
            <h2>Most practised topics</h2>
            <p>{topicCounts(index).slice(0, 12).map((t) => `${t.topic} (${t.count})`).join(', ')}</p>
          </section>
        )}
        {picked.length > 0 && (
          <section>
            <h2>Hardest problems solved</h2>
            <ul className="sheet-list">{picked.map((p) => <li key={p.id}><a href={p.url}>{p.title}</a> <span>{p.rating ? `rated ${p.rating}` : p.difficulty}</span></li>)}</ul>
          </section>
        )}
      </div>
    </article>
  );
}
