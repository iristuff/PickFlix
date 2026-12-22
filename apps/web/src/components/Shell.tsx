import { Link, NavLink, Outlet } from "react-router";
import { useIsWaking } from "../lib/wake";
import { useMe } from "../lib/session";
import { Reel } from "./bits";
import { Toasts } from "./Toasts";
import { candyFor, initials } from "../lib/format";

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="PickFlix home">
      <svg viewBox="0 0 40 40" aria-hidden="true" className="wordmark__box">
        <path d="M8 14h24l-3.5 22h-17z" fill="var(--cream)" />
        <path d="M12.5 14h4.5l.8 22h-4.3zM23 14h4.5l-1.6 22h-4.3z" fill="var(--cherry)" />
        <circle cx="13" cy="11" r="5" fill="var(--butter)" />
        <circle cx="20" cy="8" r="5.5" fill="var(--butter)" />
        <circle cx="27" cy="11" r="5" fill="var(--butter)" />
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
  return (
    <div className="shell">
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar__inner">
          <Wordmark />
          <nav className="topbar__nav" aria-label="Main">
            {user ? (
              <NavLink to="/me" className="topbar__me">
                <span className={`avatar candy-${candyFor(user.id)}`} aria-hidden="true">
                  {initials(user.name)}
                </span>
                <span className="topbar__me-name">{user.name}</span>
              </NavLink>
            ) : null}
          </nav>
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
