import { validateBallot, type Movie } from "@pickflix/shared";
import { Reorder, useDragControls, useReducedMotion } from "motion/react";
import { ArrowDown, ArrowUp, CheckCircle2, GripVertical, Info, X, Check } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MovieMeta, Poster } from "../components/bits";
import { api } from "../lib/api";
import { Countdown, CrewProgress } from "./bits";
import { useRoom } from "./context";
import { RoomHeader } from "./Header";
import { methodBlurb } from "./Settings";

const ORD = ["1st", "2nd", "3rd", "4th", "5th"];

/**
 * One ballot row. Fine pointers drag the whole row; on touch only the grip starts a drag,
 * so the rest of the row still scrolls the page. The ↑/↓ buttons work everywhere.
 */
function BallotItem({
  id,
  movie: m,
  index: i,
  count,
  reduce,
  onMove,
  onRemove,
}: {
  id: number;
  movie: Movie;
  index: number;
  count: number;
  reduce: boolean;
  onMove: (i: number, dir: -1 | 1) => void;
  onRemove: (id: number) => void;
}) {
  const controls = useDragControls();
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return (
    <Reorder.Item value={id} className="ballot__item" dragListener={!reduce && !coarse} dragControls={controls}>
      <span className={`ballot__ord rank-badge ${i === 0 ? "rank-badge--first" : ""}`}>{ORD[i]}</span>
      <Poster movie={m} size="w92" className="ballot__poster" />
      <span className="ballot__title">{m.title}</span>
      <span className="ballot__tools">
        <button className="icon-btn" onClick={() => onMove(i, -1)} disabled={i === 0} aria-label={`Move ${m.title} up`}>
          <ArrowUp />
        </button>
        <button className="icon-btn" onClick={() => onMove(i, 1)} disabled={i === count - 1} aria-label={`Move ${m.title} down`}>
          <ArrowDown />
        </button>
        <button className="icon-btn" onClick={() => onRemove(id)} aria-label={`Remove ${m.title} from ballot`}>
          <X />
        </button>
        {reduce ? null : (
          <span
            className="ballot__grip"
            aria-hidden="true"
            onPointerDown={(e) => {
              e.preventDefault();
              controls.start(e);
            }}
          >
            <GripVertical />
          </span>
        )}
      </span>
    </Reorder.Item>
  );
}

export function Vote() {
  const { room, act, code, isHost, openMovie } = useRoom();
  const reduce = useReducedMotion();
  const byId = useMemo(() => new Map(room.pool.map((p) => [p.movie.tmdbId, p.movie] as const)), [room.pool]);
  const candidates = room.candidates.map((id) => byId.get(id)).filter((m): m is Movie => !!m);
  const slots = Math.min(room.settings.maxRanks, candidates.length);
  const submitted = room.me.ballot;

  const [draft, setDraft] = useState<number[]>(() => submitted ?? []);
  // If the server's copy changes (e.g. another tab), follow it when we have no unsaved edits.
  const [synced, setSynced] = useState(submitted);
  useEffect(() => {
    if (JSON.stringify(submitted) !== JSON.stringify(synced)) {
      setSynced(submitted);
      setDraft(submitted ?? []);
    }
  }, [submitted, synced]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(submitted ?? []);
  const error = draft.length ? validateBallot(draft, room.candidates, room.settings.maxRanks) : null;

  const toggle = (id: number) =>
    setDraft((d) => (d.includes(id) ? d.filter((x) => x !== id) : d.length < slots ? [...d, id] : [...d.slice(0, -1), id]));
  const move = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      const j = i + dir;
      if (j < 0 || j >= d.length) return d;
      const next = [...d];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });

  const submit = () => void act(() => api.ballot(code, { rankings: draft }), submitted ? "Vote updated." : "Locked in!");
  const voted = room.members.filter((m) => m.hasVoted).length;

  return (
    <div className="phase">
      <RoomHeader compact>
        <Countdown endsAt={room.phaseEndsAt} />
      </RoomHeader>

      <div className="vote">
        <section className="vote__candidates" aria-labelledby="cand-title">
          <div className="row-head">
            <h2 id="cand-title" className="section-title">
              Pick your top {slots}
            </h2>
            <p className="hint">Tap in order: first tap is your 1st pick.</p>
          </div>
          <ul className="candgrid">
            {candidates.map((m) => {
              const rank = draft.indexOf(m.tmdbId);
              return (
                <li key={m.tmdbId} className="cand" data-ranked={rank >= 0}>
                  <button
                    className="cand__hit"
                    aria-pressed={rank >= 0}
                    aria-label={rank >= 0 ? `${m.title}, ranked ${ORD[rank]}. Tap to unrank.` : `Rank ${m.title}`}
                    onClick={() => toggle(m.tmdbId)}
                  >
                    <Poster movie={m} />
                    {rank >= 0 ? (
                      <span className={`cand__rank rank-badge ${rank === 0 ? "rank-badge--first" : ""}`} aria-hidden="true">
                        {ORD[rank]}
                      </span>
                    ) : null}
                  </button>
                  <div className="cand__body">
                    <h3 className="cand__title">{m.title}</h3>
                    <p className="hint"><MovieMeta movie={m} /></p>
                  </div>
                  <button className="cand__info icon-btn" aria-label={`${m.title} details`} onClick={() => openMovie(m.tmdbId)}>
                    <Info />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="vote__side">
          <section className="ballot panel" aria-labelledby="ballot-title">
            <div className="row-head">
              <h2 id="ballot-title" className="section-title">
                Your ballot
              </h2>
              {submitted && !dirty ? (
                <span className="chip chip--mint">
                  <CheckCircle2 size={14} aria-hidden="true" /> Locked in
                </span>
              ) : null}
            </div>
            <Reorder.Group axis="y" values={draft} onReorder={setDraft} className="ballot__list">
              {draft.map((id, i) => {
                const m = byId.get(id);
                if (!m) return null;
                return (
                  <BallotItem
                    key={id}
                    id={id}
                    movie={m}
                    index={i}
                    count={draft.length}
                    reduce={!!reduce}
                    onMove={move}
                    onRemove={toggle}
                  />
                );
              })}
            </Reorder.Group>
            {Array.from({ length: slots - draft.length }, (_, k) => (
              <div key={k} className="ballot__empty">
                <span className="ballot__ord ballot__ord--empty">{ORD[draft.length + k]}</span>
                <span className="hint">Tap a poster</span>
              </div>
            ))}
            {error ? <p className="field-error">{error}</p> : null}
            <button className="btn btn--primary btn--lg btn--block ballot__submit" disabled={!draft.length || !!error || !dirty} onClick={submit}>
              {submitted ? (dirty ? "Update my vote" : <>Vote's in <Check aria-hidden="true" /></>) : "Lock it in"}
            </button>
            <p className="hint">{methodBlurb(room.settings, slots)} You can change your vote until voting closes.</p>
          </section>

          <section className="panel phase__rail">
            <CrewProgress members={room.members} done={(m) => m.hasVoted} label="voted" />
            {isHost ? (
              <button
                className="btn btn--ghost btn--block"
                disabled={voted === 0}
                onClick={() => void act(() => api.advance(code))}
                title={voted === 0 ? "Needs at least one vote" : undefined}
              >
                Close voting now
              </button>
            ) : null}
          </section>
        </aside>
      </div>

      <div className="actionbar actionbar--mobile">
        <div className="actionbar__inner">
          <p className="actionbar__status">
            {draft.length}/{slots} ranked · {voted} of {room.members.length} voted
          </p>
          <button className="btn btn--primary" disabled={!draft.length || !!error || !dirty} onClick={submit}>
            {submitted ? (dirty ? "Update vote" : <>Locked <Check aria-hidden="true" /></>) : "Lock it in"}
          </button>
        </div>
      </div>
    </div>
  );
}
