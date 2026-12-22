import { tmdbImage, youtubeEmbedUrl, type Provider } from "@pickflix/shared";
import { useQuery } from "@tanstack/react-query";
import { Check, Play, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { JustWatch, Poster } from "../components/bits";
import { api, errorMessage } from "../lib/api";
import { movieMeta } from "../lib/format";
import { useRoom } from "./context";

function ProviderGroup({ label, list }: { label: string; list: Provider[] }) {
  if (!list.length) return null;
  return (
    <div className="pgroup">
      <span className="pgroup__label">{label}</span>
      <ul className="pgroup__list">
        {list.map((p) => (
          <li key={p.id} className="pgroup__item" title={p.name}>
            {p.logoPath ? <img src={tmdbImage(p.logoPath, "w92")!} alt="" loading="lazy" /> : null}
            <span>{p.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MovieSheet({ tmdbId, onClose }: { tmdbId: number | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { room, act, code } = useRoom();
  const [playing, setPlaying] = useState(false);
  const details = useQuery({
    queryKey: ["movie", tmdbId, room.settings.region],
    queryFn: () => api.movie(tmdbId!, room.settings.region),
    enabled: tmdbId !== null,
    staleTime: 10 * 60_000,
  });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (tmdbId !== null && !d.open) {
      setPlaying(false);
      d.showModal();
    }
    if (tmdbId === null && d.open) d.close();
  }, [tmdbId]);

  const m = details.data?.movie;
  const inPool = room.pool.some((p) => p.movie.tmdbId === tmdbId);
  const backdrop = m ? tmdbImage(m.backdropPath, "w1280") : null;
  const pv = m?.providers;

  return (
    <dialog
      ref={ref}
      className="sheet moviesheet"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-labelledby="ms-title"
    >
      <button className="icon-btn moviesheet__close" onClick={() => ref.current?.close()} aria-label="Close">
        <X />
      </button>
      {details.isError ? (
        <div className="moviesheet__body">
          <p className="field-error">{errorMessage(details.error)}</p>
        </div>
      ) : !m ? (
        <div className="moviesheet__body">
          <div className="skeleton" style={{ aspectRatio: "16/9" }} />
          <div className="skeleton" style={{ height: 32, width: "60%" }} />
          <div className="skeleton" style={{ height: 80 }} />
        </div>
      ) : (
        <>
          <div className="moviesheet__media">
            {playing && m.trailer ? (
              <iframe
                src={youtubeEmbedUrl(m.trailer.key)}
                title={`${m.title} trailer`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            ) : (
              <>
                {backdrop ? <img src={backdrop} alt="" /> : <div className="moviesheet__nobackdrop" />}
                {m.trailer ? (
                  <button className="moviesheet__play" onClick={() => setPlaying(true)}>
                    <Play fill="currentColor" aria-hidden="true" />
                    Play trailer
                  </button>
                ) : null}
              </>
            )}
          </div>
          <div className="moviesheet__body">
            <div className="moviesheet__head">
              <Poster movie={m} size="w185" className="moviesheet__poster" />
              <div>
                <h2 id="ms-title" className="display moviesheet__title">
                  {m.title}
                </h2>
                {m.tagline ? <p className="moviesheet__tagline">{m.tagline}</p> : null}
                <p className="hint">{movieMeta(m, { genres: 3 })}</p>
                {m.director ? <p className="hint">Directed by {m.director}</p> : null}
              </div>
            </div>
            {m.overview ? <p className="moviesheet__overview">{m.overview}</p> : null}

            {room.status === "lobby" ? (
              inPool ? (
                <button className="btn btn--ghost" onClick={() => void act(() => api.removeFromPool(code, m.tmdbId))}>
                  <Check aria-hidden="true" /> In the pool · remove
                </button>
              ) : (
                <button className="btn btn--primary" onClick={() => void act(() => api.addToPool(code, { tmdbId: m.tmdbId }), "Added to the pool!")}>
                  <Plus aria-hidden="true" /> Add to the pool
                </button>
              )
            ) : null}

            <section className="moviesheet__where" aria-labelledby="ms-where">
              <h3 id="ms-where" className="display">
                Where to watch ({pv?.region ?? room.settings.region})
              </h3>
              {pv && (pv.flatrate.length || pv.free.length || pv.rent.length || pv.buy.length) ? (
                <>
                  <ProviderGroup label="Stream" list={pv.flatrate} />
                  <ProviderGroup label="Free" list={pv.free} />
                  <ProviderGroup label="Rent" list={pv.rent} />
                  <ProviderGroup label="Buy" list={pv.buy} />
                </>
              ) : (
                <p className="hint">No streaming info for this region yet.</p>
              )}
              <JustWatch link={pv?.link} />
            </section>

            {m.cast.length ? (
              <section aria-labelledby="ms-cast">
                <h3 id="ms-cast" className="display">
                  Cast
                </h3>
                <ul className="cast">
                  {m.cast.slice(0, 12).map((c) => (
                    <li key={c.name + c.character}>
                      {c.profilePath ? (
                        <img src={tmdbImage(c.profilePath, "w185")!} alt="" loading="lazy" />
                      ) : (
                        <span className="cast__blank" aria-hidden="true" />
                      )}
                      <span className="cast__name">{c.name}</span>
                      <span className="hint">{c.character}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </>
      )}
    </dialog>
  );
}
