import { Component, Suspense, useEffect } from 'react';
import { HashRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useParams } from 'react-router';
import { useIndex, usePage } from './data';
import { ActivityPage } from './pages/Activity';
import { OverviewPage } from './pages/Overview';
import { ProblemPage } from './pages/Problem';
import { ProblemsPage } from './pages/Problems';
import { ResumePage } from './pages/Resume';
import { StatisticsPage } from './pages/Statistics';
import { TopicsPage } from './pages/Topics';
import { ThemeToggle } from './parts/ThemeToggle';

const PAGES = [
  ['/', 'Overview'],
  ['/activity', 'Activity'],
  ['/problems', 'Problems'],
  ['/topics', 'Topics'],
  ['/statistics', 'Statistics'],
];

/** HashRouter, so every page works on GitHub Pages and any other static host without server rewrites. */
export function App() {
  return (
    <HashRouter>
      <Catch>
        <Suspense fallback={<Loading />}>
          <Shell />
        </Suspense>
      </Catch>
    </HashRouter>
  );
}

/** Links from earlier versions of the website: a day, or the log on a date. */
function DayRedirect() {
  const { date = '' } = useParams();
  return <Navigate to={/^\d{4}-\d{2}-\d{2}$/.test(date) ? `/activity?date=${date}` : '/activity'} replace />;
}
function Home() {
  const date = new URLSearchParams(useLocation().search).get('date');
  return date ? <Navigate to={`/activity?date=${encodeURIComponent(date)}`} replace /> : <OverviewPage />;
}

function Shell() {
  const { title, repo } = useIndex();
  const { pathname, search } = useLocation();
  // The picked platform stays picked on the other pages.
  const platform = new URLSearchParams(search).get('platform');
  const keep = platform ? `?platform=${encodeURIComponent(platform)}` : '';
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main').focus(); }}>Skip to content</a>
      <header className="top">
        <Link to="/" className="brand">{title}</Link>
        <nav aria-label="Pages">
          {PAGES.map(([to, name]) => (
            <NavLink key={to} to={`${to}${keep}`} end={to === '/'} className={({ isActive }) => (isActive || (to === '/problems' && pathname.startsWith('/problem/')) ? 'active' : '')}>
              {name}
            </NavLink>
          ))}
        </nav>
        <ThemeToggle />
      </header>
      <main id="main" tabIndex={-1}>
        {/* Keyed by page, so that one page breaking doesn't take the others with it. */}
        <Catch key={pathname}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/activity" element={<ActivityPage />} />
            <Route path="/problems" element={<ProblemsPage />} />
            <Route path="/problem/:platform/:number" element={<ProblemPage />} />
            <Route path="/topics" element={<TopicsPage />} />
            <Route path="/statistics" element={<StatisticsPage />} />
            <Route path="/resume" element={<ResumePage />} />
            <Route path="/log" element={<Home />} />
            <Route path="/day/:date" element={<DayRedirect />} />
            <Route path="/techniques" element={<Navigate to="/topics" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Catch>
      </main>
      <footer className="made">
        {repo && <a href={`https://github.com/${repo}`} target="_blank" rel="noreferrer">All solutions on GitHub</a>}
        <a href="https://solvecommit.vercel.app" target="_blank" rel="noreferrer">Built with SolveCommit</a>
      </footer>
    </div>
  );
}

const Loading = () => (
  <div className="page loading" role="status">
    <p>Loading solutions…</p>
    <div className="loading-cells" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>
  </div>
);

export function NotFound({ what = 'This page' }) {
  usePage('Not found');
  return (
    <article className="page nothing">
      <h1>Not found</h1>
      <p>{what} doesn't exist here. It may have moved, or its link may be incomplete.</p>
      <p><Link className="btn" to="/problems">See all problems</Link></p>
    </article>
  );
}

class Catch extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error('SolveCommit: showing the fallback because', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <article className="page nothing" role="alert">
        <h1>This didn't load</h1>
        <p>{this.state.error.message}. Check your connection and try again.</p>
        <p><button type="button" className="btn" onClick={() => location.reload()}>Try again</button></p>
      </article>
    );
  }
}
