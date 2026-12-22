import { tmdbImage, type Movie, type RoomResults, type TieBreak } from "@pickflix/shared";
import { useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Eye, Play, Repeat, Share2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { JustWatch, Poster, ProviderChips } from "../components/bits";
import { Marquee } from "../components/Marquee";
import { toast } from "../components/Toasts";
import { api, errorMessage } from "../lib/api";
import { movieMeta, plural } from "../lib/format";
import { useRoom } from "./context";
import { RoomName } from "./Header";

/* ---------------- Confetti: popcorn & tickets ---------------- */
function Kernel() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%">
      <circle cx="9" cy="10" r="6" fill="#FFF7EC" />
      <circle cx="15" cy="9" r="5.5" fill="#FFF7EC" />
      <circle cx="12" cy="15" r="6" fill="#FFF7EC" />
      <circle cx="13" cy="12" r="2.2" fill="#FFD84D" />
    </svg>
  );
}
function TicketBit({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 30 18" width="100%" height="100%">
      <path d="M2 2h26v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4z" fill={color} />
      <path d="M20 3v12" stroke="#1C1013" strokeWidth="1.4" strokeDasharray="2 2" />
    </svg>
  );
}

function Confetti() {
  const reduce = useReducedMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        i,
        left: (i * 53) % 100,
        delay: (i % 9) * 0.12 + 0.9,
        dur: 2.6 + ((i * 7) % 10) / 6,
        size: 18 + ((i * 13) % 16),
        spin: (i % 2 ? 1 : -1) * (180 + ((i * 31) % 240)),
        kind: i % 3 === 0 ? "ticket" : "kernel",
        color: ["#FF3B4E", "#FFD84D", "#4BE3A6", "#3FA9F5", "#FF8FC7"][i % 5]!,
      })),
    [],
  );
  if (reduce) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p) => (
        <motion.span
          key={p.i}
          className="confetti__bit"
          style={{ left: `${p.left}%`, width: p.size, height: p.kind === "ticket" ? p.size * 0.6 : p.size }}
          initial={{ y: -60, rotate: 0, opacity: 1 }}
          animate={{ y: "105vh", rotate: p.spin, opacity: [1, 1, 0] }}
          transition={{ delay: p.delay, duration: p.dur, ease: [0.2, 0.6, 0.4, 1] }}
        >
          {p.kind === "ticket" ? <TicketBit color={p.color} /> : <Kernel />}
        </motion.span>
      ))}
    </div>
  );
}

/* ---------------- How it won ---------------- */
function tieBreakText(tb: TieBreak, winner: string, runnerUp?: string): string | null {
  const vs = runnerUp ? ` over ${runnerUp}` : "";
  switch (tb) {
    case "borda-points":
      return `Photo finish! ${winner} edged it${vs} on ranked points.`;
    case "first-choices":
      return `Tied on points! ${winner} won${vs} on more 1st-place votes.`;
    case "rank-counts":
      return `Tied on points and 1st places. ${winner} had more 2nd-place votes${vs}.`;
    case "tmdb-rating":
      return `A dead heat. ${winner} took it${vs} on its higher TMDB rating.`;
    case "coin-flip":
      return `A total tie, so we flipped a coin. ${winner} called it.`;
    default:
      return null;
  }
}

function RunoffSteps({ results, title }: { results: RoomResults; title: (id: number) => string }) {
  const rounds = results.rounds ?? [];
  const [step, setStep] = useState(rounds.length - 1);
  const round = rounds[step];
  if (!round) return null;
  const max = Math.max(1, ...round.tally.map((t) => t.votes));
  const sorted = [...round.tally].sort((a, b) => b.votes - a.votes);
  return (
    <div className="runoff">
      <div className="runoff__nav">
        <button className="icon-btn" onClick={() => setStep((s) => s - 1)} disabled={step === 0} aria-label="Previous round">
          <ChevronLeft />
        </button>
        <span className="display" aria-live="polite">
          Round {step + 1} of {rounds.length}
        </span>
        <button
          className="icon-btn"
          onClick={() => setStep((s) => s + 1)}
          disabled={step === rounds.length - 1}
          aria-label="Next round"
        >
          <ChevronRight />
        </button>
      </div>
      <ul className="bars">
        {sorted.map((t) => (
          <li key={t.tmdbId} data-out={round.eliminated === t.tmdbId}>
            <span className="bars__label">{title(t.tmdbId)}</span>
            <span className="bars__track">
              <motion.span
                className="bars__fill"
                initial={false}
                animate={{ width: `${(t.votes / max) * 100}%` }}
                transition={{ type: "spring", stiffness: 200, damping: 26 }}
              />
            </span>
            <span className="bars__n">{t.votes}</span>
          </li>
        ))}
      </ul>
      <p className="hint">
        {round.eliminated
          ? `${title(round.eliminated)} had the fewest 1st picks, so it sat this one out and its votes moved to each person's next pick.`
          : `${title(results.winner)} has a majority. Done!`}
        {round.exhausted ? ` ${plural(round.exhausted, "ballot")} had no picks left.` : ""}
      </p>
    </div>
  );
}

function Standings({ results, byId }: { results: RoomResults; byId: Map<number, Movie> }) {
  const max = Math.max(1, ...results.standings.map((s) => s.points));
  return (
    <ol className="standings">
      {results.standings.map((s) => {
        const m = byId.get(s.tmdbId);
        if (!m) return null;
        const firsts = s.rankCounts[0] ?? 0;
        return (
          <li key={s.tmdbId} className="standing" data-winner={s.position === 1}>
            <span className="standing__pos display">{s.position}</span>
            <Poster movie={m} size="w92" className="standing__poster" />
            <div className="standing__main">
              <p className="standing__title">{m.title}</p>
              <span className="bars__track">
                <span className="bars__fill" style={{ width: `${(s.points / max) * 100}%` }} />
              </span>
              <p className="hint">
                {s.rankCounts.map((n, i) => (n ? `${n}× ${["1st", "2nd", "3rd", "4th", "5th"][i]}` : null)).filter(Boolean).join(" · ") ||
                  "No votes this time"}
              </p>
            </div>
            <span className="standing__pts">
              <span className="display">{s.points}</span> pts
            </span>
            <span className="sr-only">{firsts} first-place votes</span>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------------- Reveal ---------------- */
export function Reveal() {
  const { room, act, code, isHost, openMovie } = useRoom();
  const qc = useQueryClient();
  const results = room.results;
  const byId = useMemo(() => new Map(room.pool.map((p) => [p.movie.tmdbId, p.movie] as const)), [room.pool]);
  const entry = room.pool.find((p) => p.movie.tmdbId === results?.winner);
  const [watched, setWatched] = useState(() => entry?.watchedBy.includes(room.me.userId) ?? false);
  const [carry, setCarry] = useState(true);
  if (!results || !entry) return null;
  const w = entry.movie;
  const title = (id: number) => byId.get(id)?.title ?? "A movie";
  const runnerUp = results.standings.find((s) => s.position === 2);
  const tb = tieBreakText(results.tieBreak, w.title, runnerUp ? title(runnerUp.tmdbId) : undefined);
  const backdrop = tmdbImage(w.backdropPath, "w1280");
  const host = room.members.find((m) => m.isHost);

  const toggleWatched = async () => {
    try {
      if (watched) await api.unmarkWatched(w.tmdbId);
      else await api.markWatched(w.tmdbId);
      setWatched(!watched);
      void qc.invalidateQueries({ queryKey: ["watched"] });
      void qc.invalidateQueries({ queryKey: ["history"] });
      if (!watched) toast("Marked as watched. Enjoy the movie!");
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  };

  const share = async () => {
    const text = `${room.settings.name} picked ${w.title}${w.year ? ` (${w.year})` : ""} on PickFlix 🍿`;
    try {
      if (navigator.share) await navigator.share({ title: "PickFlix", text });
      else {
        await navigator.clipboard.writeText(text);
        toast("Copied the result. Brag away.");
      }
    } catch {
      /* cancelled */
    }
  };

  return (
    <div className="reveal">
      <section className="reveal__hero" aria-labelledby="winner-title">
        {backdrop ? <img className="reveal__backdrop" src={backdrop} alt="" /> : null}
        <div className="reveal__scrim" />
        <Confetti />
        <div className="reveal__inner">
          <div className="reveal__room">
            <RoomName />
          </div>
          <div className="reveal__stage">
            <motion.div
              className="reveal__poster"
              initial={{ y: 40, rotate: -6, opacity: 0 }}
              animate={{ y: 0, rotate: -3, opacity: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 160, damping: 16 }}
            >
              <Poster movie={w} size="w500" eager />
            </motion.div>
            <div className="reveal__text">
              <h1 id="winner-title" className="sr-only">
                The pick: {w.title}
              </h1>
              <Marquee size="xl" label="And the main character is…" text={w.title} spell delay={0.4} sub={movieMeta(w, { genres: 2 })} />
              <div className="reveal__streams">
                {entry.streamingOn.length ? (
                  <>
                    <span className="hint">Stream it on</span>
                    <ProviderChips providers={entry.streamingOn} max={5} />
                  </>
                ) : (
                  <span className="hint">Not on anyone's services. Check rent & buy in the details.</span>
                )}
              </div>
              <div className="reveal__actions">
                <button className="btn btn--primary btn--lg" onClick={() => openMovie(w.tmdbId)}>
                  <Play fill="currentColor" aria-hidden="true" /> Trailer & where to watch
                </button>
                <button className={`btn ${watched ? "btn--butter" : "btn--ghost"}`} onClick={toggleWatched} aria-pressed={watched}>
                  {watched ? <Check aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  {watched ? "Watched it" : "We watched it"}
                </button>
                <button className="btn btn--ghost" onClick={share}>
                  <Share2 aria-hidden="true" /> Share
                </button>
              </div>
              <JustWatch />
            </div>
          </div>
        </div>
      </section>

      <div className="reveal__details">
        <section className="panel reveal__block" aria-labelledby="count-title">
          <div className="row-head">
            <h2 id="count-title" className="section-title">
              The count
            </h2>
            <span className="hint">{plural(results.ballotsCast, "ballot")}</span>
          </div>
          {tb ? <p className="callout">{tb}</p> : null}
          <Standings results={results} byId={byId} />
        </section>

        <section className="panel reveal__block" aria-labelledby="how-title">
          <h2 id="how-title" className="section-title">
            How it won
          </h2>
          {results.method === "runoff" ? (
            <RunoffSteps results={results} title={title} />
          ) : (
            <p className="hint">
              Ranked points: every 1st pick was worth {room.settings.maxRanks}, every 2nd {Math.max(1, room.settings.maxRanks - 1)}, and so on.{" "}
              {w.title} collected the most. Ties go to more 1st-place votes, then 2nd-place, then TMDB rating.
            </p>
          )}
          {results.swipes?.length ? (
            <>
              <hr className="tear" />
              <h3 className="display reveal__sub">Swipe round</h3>
              <ul className="bars">
                {[...results.swipes]
                  .sort((a, b) => b.likes - a.likes)
                  .map((s) => (
                    <li key={s.tmdbId} data-out={!room.candidates.includes(s.tmdbId)}>
                      <span className="bars__label">{title(s.tmdbId)}</span>
                      <span className="bars__track">
                        <span className="bars__fill bars__fill--mint" style={{ width: `${(s.likes / Math.max(1, s.swipes)) * 100}%` }} />
                      </span>
                      <span className="bars__n">
                        {s.likes}/{s.swipes}
                      </span>
                    </li>
                  ))}
              </ul>
              <p className="hint">Dimmed ones didn't make the shortlist. Maybe next round.</p>
            </>
          ) : null}
        </section>

        <section className="panel reveal__block reveal__again" aria-labelledby="again-title">
          <h2 id="again-title" className="section-title">
            Run it back?
          </h2>
          {room.nextRoomCode ? (
            <Link to={`/r/${room.nextRoomCode}`} className="btn btn--butter btn--lg btn--block">
              Go to the rematch <ArrowRight aria-hidden="true" />
            </Link>
          ) : isHost ? (
            <>
              <p className="hint">Same crew, fresh room. Everyone gets pulled in automatically.</p>
              <label className="setting">
                <span className="setting__text">
                  <span className="setting__label">Bring the other picks along</span>
                  <span className="hint">Everything except {w.title}.</span>
                </span>
                <span className="switch">
                  <input type="checkbox" role="switch" checked={carry} onChange={(e) => setCarry(e.target.checked)} />
                  <span />
                </span>
              </label>
              <button className="btn btn--primary btn--lg btn--block" onClick={() => void act(() => api.rematch(code, { carryOverPool: carry }))}>
                <Repeat aria-hidden="true" /> Rematch
              </button>
            </>
          ) : (
            <p className="hint">If {host?.name ?? "the host"} starts a rematch, you'll hop straight in.</p>
          )}
          <Link to="/me" className="btn btn--quiet btn--block">
            See your history & stats
          </Link>
        </section>
      </div>
    </div>
  );
}
