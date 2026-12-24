import { Component, Suspense, useEffect } from 'react';
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation, useParams } from 'react-router';
import { LogPage, LogRedirect } from './pages/Log';
import { TopicsPage } from './pages/Topics';

/** HashRouter, so every page works on GitHub Pages without server rewrites. */
export function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}

/** Old links to a day land on the log with that day picked. */
function DayRedirect() {
  const { date = '' } = useParams();
  return <Navigate to={/^\d{4}-\d{2}-\d{2}$/.test(date) ? `/?date=${date}` : '/'} replace />;
}

function Shell() {
  const { pathname, search } = useLocation();
  // The picked platform stays picked on the other page.
  const platform = new URLSearchParams(search).get('platform');
  const keep = platform ? `?platform=${encodeURIComponent(platform)}` : '';
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <NavLink to="/" className="brand" end>SolveCommit</NavLink>
        <nav aria-label="Pages">
          <NavLink to={`/${keep}`} end>Log</NavLink>
          <NavLink to={`/topics${keep}`}>Topics</NavLink>
        </nav>
      </header>
      <main id="main">
        <Catch>
          <Suspense fallback={<p className="loading">Loading…</p>}>
            <Routes>
              <Route path="/" element={<LogPage />} />
              <Route path="/topics" element={<TopicsPage />} />
              <Route path="/log" element={<LogRedirect />} />
              <Route path="/day/:date" element={<DayRedirect />} />
              <Route path="/techniques" element={<Navigate to="/topics" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Catch>
      </main>
      <footer className="made">Built with <a href="https://solvecommit.vercel.app" target="_blank" rel="noopener">SolveCommit</a></footer>
    </div>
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
    return <p className="page error">Couldn't load this page: {this.state.error.message}</p>;
  }
}
