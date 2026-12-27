import { Link } from 'react-router';
import { byDate, countMix, latestSolved, platformCounts, solvedDays, usePage, useView } from '../data';
import { Bars } from '../parts/Bars';
import { Heatmap } from '../parts/Heatmap';
import { Milestones } from '../parts/Milestones';
import { Empty, PlatformFilter } from '../parts/PlatformFilter';
import { ProblemRow } from '../parts/ProblemRow';
import { Profile } from '../parts/Profile';
import { Solved } from '../parts/Solved';
import { usePickDay } from './Activity';

const SINCE = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** The front page: who this is, the headline numbers, the heatmap, and the newest solutions. */
export function OverviewPage() {
  const index = useView();
  usePage('');
  const { pick } = usePickDay(index);
  if (!index.problems.length) return <Empty profile />;
  const days = solvedDays(index);
  const first = days.at(-1).date;
  const platforms = platformCounts(index);
  return (
    <article className="page log">
      <Profile />
      <PlatformFilter view={index} />
      <Milestones index={index} />
      <section className="panel log-base" aria-labelledby="base-h">
        <header className="sec-head">
          <h2 id="base-h">Activity</h2>
          <p><b>{index.problems.length}</b> problems on <b>{days.length}</b> days since {SINCE.format(new Date(`${first}T00:00:00Z`))}. Pick a day to see it.</p>
        </header>
        <Heatmap byDate={byDate(index)} levels={index.levels.list} leetcode={index.problems.some((p) => p.platform === 'leetcode')} first={first} today={index.today} timeZone={index.timeZone} selected={days[0].date} onPick={pick} />
      </section>
      <div className="log-top">
        <section className="panel solved-panel" aria-label="Problems solved">
          <Solved key={index.platform} levels={index.levels.list} mix={countMix(index, index.problems)} />
          {platforms.length > 1 && <Bars rows={platforms} label="Problems per platform" />}
        </section>
        <section className="panel latest" aria-labelledby="latest-h">
          <header className="sec-head">
            <h2 id="latest-h">Latest solutions</h2>
            <p><Link to={{ pathname: '/problems', search: index.platform ? `?platform=${index.platform}` : '' }}>See all {index.problems.length}</Link></p>
          </header>
          <ol className="rows">{latestSolved(index).slice(0, 5).map((p) => <ProblemRow key={p.id} index={index} p={p} />)}</ol>
        </section>
      </div>
    </article>
  );
}
