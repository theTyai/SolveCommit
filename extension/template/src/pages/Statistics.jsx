import { countMix, difficultyRows, languages, platformCounts, ratingRows, usePage, useView, weekdays } from '../data';
import { Bars } from '../parts/Bars';
import { Learning } from '../parts/Learning';
import { Milestones } from '../parts/Milestones';
import { Empty, PlatformFilter } from '../parts/PlatformFilter';
import { Solved } from '../parts/Solved';
import { Trends } from '../parts/Trends';

/** The numbers behind it all, for every platform or one of them. */
export function StatisticsPage() {
  const index = useView();
  usePage('Statistics');
  if (!index.problems.length) return <Empty />;
  const panels = [
    ['Platforms', platformCounts(index), index.platform === null],
    ['Difficulty on LeetCode', difficultyRows(index)],
    ['Ratings on Codeforces and CodeChef', ratingRows(index)],
    ['Languages', languages(index).map(([name, count]) => ({ name, count }))],
    ['Day of the week', weekdays(index)],
  ].filter(([, rows, show = true]) => show && rows.some((r) => r.count));
  return (
    <article className="page log">
      <header className="page-head"><h1>Statistics</h1></header>
      <PlatformFilter view={index} />
      <Milestones index={index} />
      <div className="log-insights">
        <Learning index={index} />
        <Trends index={index} />
      </div>
      <div className="stat-grid">
        <section className="panel solved-panel" aria-label="Problems solved"><Solved key={index.platform} levels={index.levels.list} mix={countMix(index, index.problems)} /></section>
        {panels.map(([title, rows]) => (
          <section key={title} className="panel stat" aria-label={title}>
            <h2>{title}</h2>
            <Bars rows={rows} label={title} />
          </section>
        ))}
      </div>
    </article>
  );
}
