import { Link } from 'react-router';
import { byDate, countMix, latestSolved, solvedDays, usePage, useView } from '../data';
import { Heatmap } from '../parts/Heatmap';
import { Lately } from '../parts/Lately';
import { Empty, PlatformFilter } from '../parts/PlatformFilter';
import { Platforms } from '../parts/Platforms';
import { ProblemRow } from '../parts/ProblemRow';
import { Profile } from '../parts/Profile';
import { Solved } from '../parts/Solved';
import { usePickDay } from './Activity';

const SINCE = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** The front page: who this is, what they have done in one sentence, every day of it, and the newest solutions. */
export function OverviewPage() {
  const index = useView();
  usePage('');
  const { pick } = usePickDay(index);
  if (!index.problems.length) return <Empty profile />;
  const days = solvedDays(index);
  const first = days.at(-1).date;
  const n = index.problems.length;
  return (
    <article className="page log home">
      <Profile />
      <section className="sum" aria-labelledby="sum-h">
        <h2 id="sum-h">{n} {n === 1 ? 'problem' : 'problems'} solved on {days.length} {days.length === 1 ? 'day' : 'days'} since {SINCE.format(new Date(`${first}T00:00:00Z`))}</h2>
        <PlatformFilter view={index} />
      </section>
      <section className="panel log-base" aria-label="Every day">
        <Heatmap byDate={byDate(index)} levels={index.levels.list} leetcode={index.problems.some((p) => p.platform === 'leetcode')} first={first} today={index.today} timeZone={index.timeZone} selected={days[0].date} onPick={pick} />
      </section>
      <Lately index={index} onPick={pick} />
      <div className="log-top">
        <section className="panel solved-panel" aria-label="Problems solved">
          <Solved key={index.platform} levels={index.levels.list} mix={countMix(index, index.problems)} />
          <Platforms index={index} />
        </section>
        <section className="panel latest" aria-labelledby="latest-h">
          <header className="sec-head">
            <h2 id="latest-h">Latest solutions</h2>
            <p><Link to={{ pathname: '/problems', search: index.platform ? `?platform=${index.platform}` : '' }}>See all {n}</Link></p>
          </header>
          <ol className="rows">{latestSolved(index).slice(0, 8).map((p) => <ProblemRow key={p.id} index={index} p={p} />)}</ol>
        </section>
      </div>
    </article>
  );
}
