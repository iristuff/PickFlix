import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useIsWaking } from "../lib/wake";
import { useMe } from "../lib/session";
import { Reel } from "./bits";
import { Curtain } from "./Curtain";
import { Toasts } from "./Toasts";
import { initials, toneFor } from "../lib/format";

/** The Popcorn poll mark: a popcorn bucket whose stripes are vote bars. */
export function PopcornMark({ className = "wordmark__mark" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <circle cx="20" cy="18" r="7" fill="var(--brass)" />
      <circle cx="32" cy="14" r="8" fill="var(--brass)" />
      <circle cx="44" cy="18" r="7" fill="var(--brass)" />
      <path d="M10 22H54L47 59H17Z" fill="var(--board)" />
      <rect x="20" y="38" width="6" height="17" rx="1" fill="var(--wall)" />
      <rect x="29" y="29" width="6" height="26" rx="1" fill="var(--wall)" />
      <rect x="38" y="44" width="6" height="11" rx="1" fill="var(--wall)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="PickFlix home">
      <PopcornMark />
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
      <Curtain />
    </div>
  );
}
