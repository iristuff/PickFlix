import type { PoolEntry } from "@pickflix/shared";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from "motion/react";
import { Heart, Info, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Poster, ProviderChips } from "../components/bits";
import { api } from "../lib/api";
import { movieMeta } from "../lib/format";
import { Countdown, CrewProgress } from "./bits";
import { useRoom } from "./context";
import { RoomHeader } from "./Header";

function SwipeCard({ entry, onDecide }: { entry: PoolEntry; onDecide: (liked: boolean) => void }) {
  const { openMovie } = useRoom();
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-14, 14]);
  const yes = useTransform(x, [30, 140], [0, 1]);
  const no = useTransform(x, [-140, -30], [1, 0]);
  const m = entry.movie;

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 120 || info.velocity.x > 600) onDecide(true);
    else if (info.offset.x < -120 || info.velocity.x < -600) onDecide(false);
  };

  return (
    <motion.article
      className="swipecard"
      style={{ x, rotate }}
      drag={reduce ? false : "x"}
      dragSnapToOrigin
      dragElastic={0.6}
      onDragEnd={onDragEnd}
      initial={reduce ? { opacity: 0 } : { scale: 0.92, y: 24, opacity: 0 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, transition: { duration: 0.25 } }}
      aria-roledescription="movie card"
      aria-label={m.title}
    >
      <Poster movie={m} size="w500" eager className="swipecard__poster" />
      <motion.span className="swipecard__stamp swipecard__stamp--yes" style={{ opacity: yes }} aria-hidden="true">
        Yep
      </motion.span>
      <motion.span className="swipecard__stamp swipecard__stamp--no" style={{ opacity: no }} aria-hidden="true">
        Nope
      </motion.span>
      <div className="swipecard__body">
        <h2 className="display swipecard__title">{m.title}</h2>
        <p className="swipecard__meta">{movieMeta(m, { genres: 3 })}</p>
        {m.overview ? <p className="swipecard__overview">{m.overview}</p> : null}
        <div className="poolcard__chips">
          <ProviderChips providers={entry.streamingOn} max={3} />
        </div>
        <button className="btn btn--quiet btn--sm swipecard__more" onClick={() => openMovie(m.tmdbId)}>
          <Info aria-hidden="true" /> Trailer & details
        </button>
      </div>
    </motion.article>
  );
}

export function Swipe() {
  const { room, act, code, isHost } = useRoom();
  const swiped = room.me.swipes;
  const queue = room.pool.filter((p) => !(String(p.movie.tmdbId) in swiped));
  const current = queue[0];
  const [sending, setSending] = useState(false);
  const total = room.pool.length;
  const doneCount = total - queue.length;

  const decide = useCallback(
    async (liked: boolean) => {
      if (!current || sending) return;
      setSending(true);
      await act(() => api.swipe(code, { tmdbId: current.movie.tmdbId, liked }));
      setSending(false);
    },
    [current, sending, act, code],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowRight") void decide(true);
      if (e.key === "ArrowLeft") void decide(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide]);

  const waiting = room.members.filter((m) => !m.doneSwiping);

  return (
    <div className="phase">
      <RoomHeader compact>
        <Countdown endsAt={room.phaseEndsAt} />
      </RoomHeader>
      <div className="phase__grid">
        <section className="swipe" aria-label="Swipe round">
          {current ? (
            <>
              <p className="swipe__count" aria-live="polite">
                <span className="display">
                  {doneCount + 1} / {total}
                </span>{" "}
                Would you watch it today?
              </p>
              <div className="swipe__stack">
                <AnimatePresence mode="popLayout">
                  <SwipeCard key={current.movie.tmdbId} entry={current} onDecide={decide} />
                </AnimatePresence>
              </div>
              <div className="swipe__buttons">
                <button className="swipe__btn swipe__btn--no" onClick={() => void decide(false)} disabled={sending}>
                  <X strokeWidth={3} aria-hidden="true" />
                  Nope <kbd>←</kbd>
                </button>
                <button className="swipe__btn swipe__btn--yes" onClick={() => void decide(true)} disabled={sending}>
                  <Heart strokeWidth={3} aria-hidden="true" />
                  Yep <kbd>→</kbd>
                </button>
              </div>
            </>
          ) : (
            <div className="swipe__done">
              <h2 className="display">All swiped!</h2>
              <p className="hint">
                {waiting.length
                  ? `Waiting on ${waiting.map((m) => m.name).join(", ")}. The shortlist drops when everyone's done.`
                  : "Building the shortlist…"}
              </p>
            </div>
          )}
        </section>
        <aside className="phase__rail panel">
          <CrewProgress members={room.members} done={(m) => m.doneSwiping} label="done swiping" />
          <p className="hint">
            Drag the card, tap the buttons, or use ← → keys. The top {room.settings.shortlistSize} go to the vote.
          </p>
          {isHost ? (
            <button className="btn btn--ghost btn--block" onClick={() => void act(() => api.advance(code))}>
              Skip to voting
            </button>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
