import { lately, streaks } from '../data';

const DAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
const LONG = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
const at = (date) => new Date(`${date}T00:00:00Z`);
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** How it is going now: the last seven days, the streak, and this month beside its goal or the month before. */
export function Lately({ index, onPick }) {
  const { week, month, thisMonth, lastMonth } = lately(index);
  const { current, longest } = streaks(index);
  const today = week.at(-1).count > 0;
  // A goal is for everything together, not for one platform.
  const goal = index.platform ? 0 : index.profile?.goal;
  const more = thisMonth - lastMonth;
  return (
    <section className="lately" aria-label="Lately">
      <div className="lately-week">
        <h2>{current ? `${days(current)} in a row` : 'Last seven days'}</h2>
        <ol>
          {week.map(({ date, count }) => (
            <li key={date}>
              <button type="button" className={count ? 'done' : ''} onClick={() => onPick(date)} aria-label={`${LONG.format(at(date))}: ${count} solved`}>
                {count ? <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.500 8.500 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}
              </button>
              <span aria-hidden="true">{DAY.format(at(date))}</span>
            </li>
          ))}
        </ol>
        <p>{current && !today ? 'Nothing yet today. ' : ''}{longest > current ? `The longest streak is ${days(longest)}.` : longest > 1 ? 'The longest streak so far.' : ''}</p>
      </div>
      <div className="lately-month">
        <h2>{thisMonth} new in {MONTH.format(at(`${month}-01`))}</h2>
        {goal ? (
          <>
            <div className="goal" role="progressbar" aria-label="Goal for this month" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(goal, thisMonth)}><i style={{ width: `${Math.min(100, (thisMonth / goal) * 100)}%` }} /></div>
            <p>{thisMonth >= goal ? `The goal of ${goal} is reached.` : `${goal - thisMonth} more to reach the goal of ${goal}.`}</p>
          </>
        ) : (
          <p>{more === 0 ? 'As many as last month by this day.' : `${Math.abs(more)} ${more > 0 ? 'more' : 'fewer'} than last month by this day.`}</p>
        )}
      </div>
    </section>
  );
}
