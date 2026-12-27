import { useNavigate, useSearchParams } from 'react-router';
import { byDate, MONTH_LONG, monthDate, monthTotals, solvedDays, usePage, useView } from '../data';
import { DayList } from '../parts/DayList';
import { Heatmap } from '../parts/Heatmap';
import { Empty, PlatformFilter } from '../parts/PlatformFilter';
import { Trends } from '../parts/Trends';

const valid = (d) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

/** The picked day, kept in the address as ?date=, so it can be linked to. */
export function usePickDay(index) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const asked = params.get('date');
  const pick = (date) =>
    navigate(
      { pathname: '/activity', search: `?${new URLSearchParams({ ...(index.platform && { platform: index.platform }), date })}` },
      { replace: Boolean(asked), preventScrollReset: true },
    );
  return { date: valid(asked) ? asked : (solvedDays(index)[0]?.date ?? index.today), pick };
}

/** Day by day and month by month. */
export function ActivityPage() {
  const index = useView();
  usePage('Activity');
  const { date, pick } = usePickDay(index);
  if (!index.problems.length) return <Empty />;
  const map = byDate(index);
  const days = solvedDays(index);
  const month = monthTotals(index).find((m) => m.month === date.slice(0, 7));
  return (
    <article className="page log">
      <header className="page-head">
        <h1>Activity</h1>
        {month && <p>{MONTH_LONG.format(monthDate(month.month))}: {month.total} {month.total === 1 ? 'problem' : 'problems'} on {month.active} {month.active === 1 ? 'day' : 'days'}</p>}
      </header>
      <PlatformFilter view={index} />
      <section className="panel log-base" aria-label="Problems solved per day">
        <Heatmap byDate={map} levels={index.levels.list} leetcode={index.problems.some((p) => p.platform === 'leetcode')} first={days.at(-1).date} today={index.today} timeZone={index.timeZone} selected={date} onPick={pick} />
      </section>
      <div className="log-insights">
        <DayList index={index} date={date} day={map.get(date)} />
        <Trends index={index} picked={date.slice(0, 7)} onPick={(m) => pick(days.find((d) => d.date.startsWith(m))?.date ?? `${m}-01`)} />
      </div>
    </article>
  );
}
