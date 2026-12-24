import { REACTION_EMOJIS, type Member } from "@pickflix/shared";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SmilePlus, Timer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "../components/bits";
import type { Reaction } from "../lib/useRoomSocket";
import { useRoom } from "./context";

/* ---------------- Countdown ---------------- */
export function Countdown({ endsAt }: { endsAt: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [endsAt]);
  if (!endsAt) return null;
  const left = Math.max(0, Math.round((new Date(endsAt).getTime() - now) / 1000));
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  return (
    <span className={`countdown ${left <= 10 ? "countdown--urgent" : ""}`} role="timer" aria-live="off">
      <Timer aria-hidden="true" />
      <span className="sr-only">Time left: </span>
      {mm}:{ss}
    </span>
  );
}

/* ---------------- Progress (who's done) ---------------- */
export function CrewProgress({ members, done, label }: { members: Member[]; done: (m: Member) => boolean; label: string }) {
  const count = members.filter(done).length;
  return (
    <div className="progress">
      <p className="progress__count">
        <span className="display">
          {count} of {members.length}
        </span>{" "}
        {label}
      </p>
      <ul className="progress__crew">
        {members.map((m) => (
          <li key={m.userId} title={`${m.name}${done(m) ? " (done)" : ""}`}>
            <Avatar member={m} done={done(m)} />
            <span className={done(m) ? "" : "hint"}>{m.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Reactions ---------------- */
export function ReactionLayer({ reactions }: { reactions: Reaction[] }) {
  const reduce = useReducedMotion();
  return (
    <div className="reactions" aria-hidden="true">
      <AnimatePresence>
        {reactions.map((r) => {
          const x = (r.id * 37) % 70;
          return (
            <motion.div
              key={r.id}
              className="reaction"
              style={{ left: `${10 + x}%` }}
              initial={{ y: 0, opacity: 0, scale: 0.6 }}
              animate={
                reduce
                  ? { opacity: [0, 1, 1, 0], y: -80 }
                  : { y: -420, opacity: [0, 1, 1, 0], scale: [0.6, 1.25, 1, 1], rotate: [0, -10, 8, 0] }
              }
              transition={{ duration: 2.8, ease: "easeOut" }}
            >
              <span className="reaction__emoji">{r.emoji}</span>
              <span className="reaction__name">{r.name}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/**
 * The reaction button. In the lobby it floats in the action bar's left slot; in phases
 * without a bottom bar (swipe, vote, reveal) it sits `inline` in the room header, with the
 * tray dropping down under it, so it never covers content.
 */
export function ReactionDock({ inline = false }: { inline?: boolean }) {
  const { send } = useRoom();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (inline && ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, inline]);

  return (
    <div ref={ref} className={`dock ${inline ? "dock--inline" : "dock--float"}`} data-open={open}>
      {open ? (
        <div className="dock__tray" role="group" aria-label="Send a reaction">
          {REACTION_EMOJIS.map((e) => (
            <button key={e} className="dock__emoji" onClick={() => send({ type: "react", emoji: e })} aria-label={`React ${e}`}>
              {e}
            </button>
          ))}
        </div>
      ) : null}
      <button
        className="dock__toggle"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Close reactions" : "Open reactions"}
        title="React"
      >
        {open ? <X /> : <SmilePlus />}
      </button>
    </div>
  );
}
