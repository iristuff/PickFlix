import type { Movie, SuggestionsQuery } from "@pickflix/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Check, Plus, Search, Sparkles } from "lucide-react";
import { useDeferredValue, useEffect, useState } from "react";
import { Poster } from "../components/bits";
import { api, errorMessage } from "../lib/api";
import { movieMeta } from "../lib/format";
import { useRoom } from "./context";

type Mode = "search" | "for-room" | "trending" | "discover";

const RUNTIMES = [
  { label: "Any length", value: undefined },
  { label: "Under 1h 45", value: 105 },
  { label: "Under 2h", value: 120 },
  { label: "Under 2h 30", value: 150 },
] as const;

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function ResultRow({ movie }: { movie: Movie }) {
  const { room, act, code, openMovie } = useRoom();
  const inPool = room.pool.some((p) => p.movie.tmdbId === movie.tmdbId);
  const [adding, setAdding] = useState(false);
  return (
    <li className="result">
      <button className="result__main" onClick={() => openMovie(movie.tmdbId)}>
        <Poster movie={movie} size="w92" className="result__poster" />
        <span className="result__text">
          <span className="result__title">{movie.title}</span>
          <span className="hint">{movieMeta(movie)}</span>
        </span>
      </button>
      {inPool ? (
        <span className="result__in" aria-label="Already in the pool">
          <Check size={18} strokeWidth={3} />
        </span>
      ) : (
        <button
          className="result__add"
          disabled={adding}
          aria-label={`Add ${movie.title} to the pool`}
          onClick={async () => {
            setAdding(true);
            await act(() => api.addToPool(code, { tmdbId: movie.tmdbId }));
            setAdding(false);
          }}
        >
          <Plus size={20} strokeWidth={3} />
        </button>
      )}
    </li>
  );
}

export function AddMovies() {
  const { code, room } = useRoom();
  const [mode, setMode] = useState<Mode>(room.pool.length ? "for-room" : "trending");
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), 300);
  const [genres, setGenres] = useState<number[]>([]);
  const [maxRuntime, setMaxRuntime] = useState<number | undefined>(undefined);
  const [services, setServices] = useState<SuggestionsQuery["services"] | undefined>(undefined);
  const deferredPoolSize = useDeferredValue(room.pool.length);

  const genreList = useQuery({ queryKey: ["genres"], queryFn: api.genres, staleTime: Infinity, enabled: mode === "discover" });

  const search = useQuery({
    queryKey: ["search", query],
    queryFn: () => api.search(query),
    enabled: mode === "search" && query.length > 0,
    placeholderData: keepPreviousData,
  });

  const suggest = useQuery({
    queryKey: ["suggest", code, mode, genres.join(","), maxRuntime, services, mode === "for-room" ? deferredPoolSize : 0],
    queryFn: () =>
      api.suggestions(code, {
        mode: mode as SuggestionsQuery["mode"],
        genres: genres.length ? genres.join(",") : undefined,
        maxRuntime,
        services,
      }),
    enabled: mode !== "search",
    placeholderData: keepPreviousData,
  });

  const active = mode === "search" ? search : suggest;
  const movies = mode === "search" && !query ? [] : (active.data?.movies ?? []);

  return (
    <div className="add panel">
      <h2 className="section-title">Add movies</h2>
      <div className="segmented add__modes" role="tablist" aria-label="Find movies">
        {(
          [
            ["search", "Search"],
            ["for-room", "Like these"],
            ["trending", "Trending"],
            ["discover", "Filters"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
      </div>

      {mode === "search" ? (
        <label className="add__search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search movies</span>
          <input
            className="input"
            type="search"
            placeholder="Title, like “Paddington 2”"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
        </label>
      ) : null}

      {mode === "discover" ? (
        <div className="add__filters">
          <div className="add__genres" role="group" aria-label="Genres">
            {(genreList.data?.genres ?? []).map((g) => {
              const on = genres.includes(g.id);
              return (
                <button
                  key={g.id}
                  className={`chip ${on ? "chip--mint" : "chip--dim"}`}
                  aria-pressed={on}
                  onClick={() => setGenres((list) => (on ? list.filter((x) => x !== g.id) : [...list, g.id]))}
                >
                  {g.name}
                </button>
              );
            })}
          </div>
          <div className="add__filter-row">
            <label className="field">
              <span>Length</span>
              <select
                className="select"
                value={maxRuntime ?? ""}
                onChange={(e) => setMaxRuntime(e.target.value ? Number(e.target.value) : undefined)}
              >
                {RUNTIMES.map((r) => (
                  <option key={r.label} value={r.value ?? ""}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Streaming on</span>
              <select
                className="select"
                value={services ?? ""}
                onChange={(e) => setServices((e.target.value || undefined) as SuggestionsQuery["services"])}
              >
                <option value="">Anywhere</option>
                <option value="any-member">Anyone's services</option>
                <option value="all-members">Everyone's services</option>
              </select>
            </label>
          </div>
        </div>
      ) : null}

      {mode === "for-room" && room.pool.length === 0 ? (
        <p className="hint add__note">
          <Sparkles size={14} aria-hidden="true" /> Add a movie first and we'll find more like it. Showing trending for now.
        </p>
      ) : null}

      <div className="add__results" aria-live="polite" aria-busy={active.isFetching}>
        {active.isError ? (
          <p className="field-error">{errorMessage(active.error)}</p>
        ) : mode === "search" && !query ? (
          <p className="hint add__note">Type a title to search TMDB.</p>
        ) : active.isLoading ? (
          <ul className="results">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="skeleton" style={{ height: 66 }} />
            ))}
          </ul>
        ) : movies.length === 0 ? (
          <p className="hint add__note">
            {mode === "search" ? `Nothing called “${query}”. Try another spelling?` : "No matches. Loosen the filters?"}
          </p>
        ) : (
          <ul className="results" data-stale={active.isPlaceholderData}>
            {movies.map((m) => (
              <ResultRow key={m.tmdbId} movie={m} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
