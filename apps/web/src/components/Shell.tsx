import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useIsWaking } from "../lib/wake";
import { useMe } from "../lib/session";
import { Reel } from "./bits";
import { Toasts } from "./Toasts";
import { initials, toneFor } from "../lib/format";

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="PickFlix home">
      <svg viewBox="0 0 32 32" aria-hidden="true" className="wordmark__box" fill="none" stroke="var(--brass)" strokeWidth="1.7">
        <rect x="3.5" y="6" width="25" height="20" rx="3" />
        <path d="M10 6v20m12-20v20M3.5 13H10m-6.5 6H10m12-6h6.5M22 19h6.5" />
      </svg>
      <span className="display">PickFlix</span>
    </Link>
  );
}

export function WakeBanner() {
  const waking = useIsWaking();
  if (!waking) return null;
  return (
    <div className="wake" role="status">
      <Reel />
      Waking up the projector… first load can take a minute.
    </div>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <Wordmark />
        <p className="attribution">
          Movie data from{" "}
          <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
            TMDB
          </a>
          . This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming data by{" "}
          <a href="https://www.justwatch.com/" target="_blank" rel="noreferrer">
            JustWatch
          </a>
          .
        </p>
      </div>
    </footer>
  );
}

export function Shell() {
  const me = useMe();
  const user = me.data;
  const { pathname } = useLocation();
  return (
    <div className="shell">
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar__inner">
          <Wordmark />
          {user ? (
            <nav className="topbar__nav" aria-label="Main">
              <NavLink to="/me" className="topbar__me">
                <span className={`avatar tone-${toneFor(user.id)}`} aria-hidden="true">
                  {initials(user.name)}
                </span>
                <span className="topbar__me-name">{user.name}</span>
              </NavLink>
            </nav>
          ) : pathname === "/" ? <span className="hint topbar__guest">No account needed</span> : null}
        </div>
      </header>
      <main id="main" className="main">
        <Outlet />
      </main>
      <Footer />
      <WakeBanner />
      <Toasts />
    </div>
  );
}
