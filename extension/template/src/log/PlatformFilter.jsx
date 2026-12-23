import { Link, useLocation } from 'react-router';
import { PLATFORMS, useIndex } from '../data';

/** All, or one platform. Only platforms with problems are listed, and with one of them there is nothing to pick. */
export function PlatformFilter({ view }) {
  const index = useIndex();
  const { pathname } = useLocation();
  if (view.platforms.length < 2) return null;
  const count = (platform) => index.problems.filter((p) => !platform || p.platform === platform).length;
  return (
    <nav className="platforms" aria-label="Platform">
      {[null, ...view.platforms].map((k) => (
        <Link key={k ?? 'all'} to={{ pathname, search: k ? `?platform=${k}` : '' }} replace preventScrollReset aria-current={view.platform === k ? 'true' : undefined}>
          {k ? PLATFORMS[k] : 'All'} <span>{count(k)}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Before the first solution arrives. */
export function Empty() {
  return (
    <article className="page">
      <div className="nothing">
        <h1>No solutions yet</h1>
        <p>Solve a problem on LeetCode, Codeforces or CodeChef. Once SolveCommit has saved it to this repo, it shows up here.</p>
      </div>
    </article>
  );
}
