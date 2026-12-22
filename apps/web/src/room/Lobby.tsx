import type { PoolEntry } from "@pickflix/shared";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Eye, Play, Plus, X } from "lucide-react";
import { useState } from "react";
import { Poster, ProviderChips, JustWatch, Empty } from "../components/bits";
import { api } from "../lib/api";
import { candyFor, listNames, memberName, movieMeta, plural } from "../lib/format";
import { AddMovies } from "./AddMovies";
import { useRoom } from "./context";
import { Crew, RoomHeader } from "./Header";
import { Settings, SettingsSummary } from "./Settings";

function PoolCard({ entry, index }: { entry: PoolEntry; index: number }) {
  const { room, isHost, act, code, openMovie } = useRoom();
  const m = entry.movie;
  const mine = entry.addedBy === room.me.userId;
  const canRemove = mine || isHost;
  const seenBy = entry.watchedBy.map((id) => memberName(room, id));
  const reduce = useReducedMotion();
  return (
    <motion.li
      className="poolcard"
      layout={!reduce}
      initial={reduce ? false : { opacity: 0, scale: 0.9, rotate: index % 2 ? 2 : -2 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      exit={{ opacity: 0, scale: 0.85 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
    >
      <button className="poolcard__hit" onClick={() => openMovie(m.tmdbId)} aria-label={`${m.title}: details and trailer`}>
        <Poster movie={m} />
        <span className="poolcard__play" aria-hidden="true">
          <Play size={16} fill="currentColor" />
        </span>
      </button>
      <span className={`sticker poolcard__by candy-${candyFor(entry.addedBy)} tilt-${index % 4}`}>
        {mine ? "your pick" : `${memberName(room, entry.addedBy)}'s pick`}
      </span>
      {canRemove ? (
        <button
          className="poolcard__remove"
          aria-label={`Remove ${m.title} from the pool`}
          onClick={() => void act(() => api.removeFromPool(code, m.tmdbId))}
        >
          <X size={16} strokeWidth={3} />
        </button>
      ) : null}
      <div className="poolcard__body">
        <h3 className="poolcard__title display">{m.title}</h3>
        <p className="poolcard__meta">{movieMeta(m, { genres: 2 })}</p>
        <div className="poolcard__chips">
          <ProviderChips providers={entry.streamingOn} max={3} />
          {seenBy.length ? (
            <span className="chip chip--seen">
              <Eye size={12} aria-hidden="true" /> seen by {listNames(seenBy, 2)}
            </span>
          ) : null}
        </div>
      </div>
    </motion.li>
  );
}

export function Lobby() {
  const { room, isHost, act, code } = useRoom();
  const [tab, setTab] = useState<"pool" | "add" | "room">("pool");
  const canStart = room.pool.length >= 2;
  const host = room.members.find((m) => m.isHost);
  const myPicks = room.pool.filter((p) => p.addedBy === room.me.userId).length;
  const limit = room.settings.maxPicksPerMember;
  const willSwipe = room.settings.swipeRound && room.pool.length > room.settings.shortlistSize;

  return (
    <div className="lobby">
      <RoomHeader />

      <div className="tabs-mobile segmented" role="tablist" aria-label="Lobby sections">
        {(
          [
            ["pool", `Pool ${room.pool.length}`],
            ["add", "Add movies"],
            ["room", isHost ? "Settings" : "Crew & rules"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="lobby__grid" data-tab={tab}>
        <section className="lobby__pool" aria-labelledby="pool-title">
          <div className="row-head">
            <h2 id="pool-title" className="section-title">
              The pool <span className="count">{room.pool.length}</span>
            </h2>
            <p className="hint">
              {limit ? `You've added ${myPicks} of ${limit}` : "Tap a poster for the trailer & where to stream"}
            </p>
          </div>
          {room.pool.length === 0 ? (
            <Empty title="Pool's empty. Feed it." icon={<Plus size={36} aria-hidden="true" />}>
              <p>Search for something or grab a suggestion. Everyone in the room can add.</p>
              <button className="btn btn--butter tabs-mobile-only" onClick={() => setTab("add")}>
                Add movies
              </button>
            </Empty>
          ) : (
            <>
              <ul className="pool">
                <AnimatePresence initial={false}>
                  {room.pool.map((e, i) => (
                    <PoolCard key={e.movie.tmdbId} entry={e} index={i} />
                  ))}
                </AnimatePresence>
              </ul>
              <JustWatch />
            </>
          )}
        </section>

        <aside className="lobby__add" aria-label="Add movies">
          <AddMovies />
        </aside>

        <aside className="lobby__room" aria-label={isHost ? "Room settings" : "Crew and rules"}>
          <div className="lobby__crew-mobile">
            <Crew />
          </div>
          {isHost ? <Settings /> : <SettingsSummary />}
        </aside>
      </div>

      <div className="actionbar">
        <div className="actionbar__inner">
          <p className="actionbar__status">
            {canStart
              ? willSwipe
                ? `${plural(room.pool.length, "movie")} → swipe round → top ${room.settings.shortlistSize}`
                : `${plural(room.pool.length, "movie")} ready to vote on`
              : `Need ${2 - room.pool.length} more ${room.pool.length === 1 ? "movie" : "movies"} to start`}
          </p>
          {isHost ? (
            <button
              className="btn btn--primary btn--lg"
              disabled={!canStart}
              onClick={() => void act(() => api.start(code))}
            >
              {willSwipe ? "Start swiping" : "Start the vote"}
            </button>
          ) : (
            <p className="actionbar__wait">Waiting on {host?.name ?? "the host"} to start…</p>
          )}
        </div>
      </div>
    </div>
  );
}
