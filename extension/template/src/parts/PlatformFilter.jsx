import { Link, useLocation } from 'react-router';
import { PLATFORMS, useIndex } from '../data';
import { Mark } from './Mark';
import { Profile } from './Profile';

/** All, or one platform. Only platforms with problems are listed, and with one of them there is nothing to pick. */
export function PlatformFilter({ view }) {
  const index = useIndex();
  const { pathname, search } = useLocation();
  // What else is picked on the page stays picked.
  const to = (platform) => {
    const params = new URLSearchParams(search);
    if (platform) params.set('platform', platform);
    else params.delete('platform');
    return { pathname, search: params.size ? `?${params}` : '' };
  };
  if (view.platforms.length < 2) return null;
  const count = (platform) => index.problems.filter((p) => !platform || p.platform === platform).length;
  return (
    <nav className="platforms" aria-label="Platform">
      {[null, ...view.platforms].map((k) => (
        <Link key={k ?? 'all'} to={to(k)} replace preventScrollReset aria-current={view.platform === k ? 'true' : undefined}>
          {k && <Mark platform={k} />}{k ? PLATFORMS[k] : 'All'} <span>{count(k)}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Before the first solution arrives. */
export function Empty({ profile = false }) {
  return (
    <article className="page">
      {profile && <Profile />}
      <div className="nothing">
        <h1>No solutions yet</h1>
        <p>Solve a problem on one of your platforms. Once SolveCommit has saved it to this repo, it shows up here.</p>
      </div>
    </article>
  );
}
