import { tmdbImage, type Member, type Movie, type Provider, type TmdbImageSize } from "@pickflix/shared";
import { Check, Film, Star } from "lucide-react";
import { useState } from "react";
import { initials, rating, runtime, toneFor } from "../lib/format";

export function Poster({
  movie,
  size = "w342",
  className = "",
  eager = false,
}: {
  movie: Pick<Movie, "tmdbId" | "title" | "posterPath">;
  size?: TmdbImageSize;
  className?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const src = tmdbImage(movie.posterPath, size);
  return (
    <div className={`poster tone-${toneFor(String(movie.tmdbId))} ${className}`}>
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="poster__fallback" aria-hidden="true">
          {movie.title}
        </div>
      )}
    </div>
  );
}

export function Avatar({
  member,
  done,
  size,
}: {
  member: Pick<Member, "userId" | "name"> & { online?: boolean };
  done?: boolean;
  size?: number;
}) {
  return (
    <span
      className={`avatar tone-${toneFor(member.userId)}`}
      data-online={member.online === false ? "false" : "true"}
      style={size ? { width: size, height: size, fontSize: size * 0.34 } : undefined}
      title={member.name}
      aria-hidden="true"
    >
      {initials(member.name)}
      {done ? (
        <span className="avatar__check">
          <Check strokeWidth={3.5} />
        </span>
      ) : null}
    </span>
  );
}

export function ProviderChips({ providers, max = 4 }: { providers: Provider[]; max?: number }) {
  if (providers.length === 0) return null;
  const shown = providers.slice(0, max);
  return (
    <>
      {shown.map((p) => (
        <span className="chip" key={p.id}>
          {p.logoPath ? <img src={tmdbImage(p.logoPath, "w92")!} alt="" loading="lazy" /> : null}
          {p.name}
        </span>
      ))}
      {providers.length > max ? <span className="chip chip--dim">+{providers.length - max}</span> : null}
    </>
  );
}

export function JustWatch({ link }: { link?: string | null }) {
  return (
    <p className="attribution">
      Streaming data by{" "}
      {link ? (
        <a href={link} target="_blank" rel="noreferrer">
          JustWatch
        </a>
      ) : (
        "JustWatch"
      )}
    </p>
  );
}

export function Reel({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="currentColor" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle
          key={a}
          cx={16 + 8 * Math.cos((a * Math.PI) / 180)}
          cy={16 + 8 * Math.sin((a * Math.PI) / 180)}
          r="3.4"
          fill="var(--brass)"
        />
      ))}
      <circle cx="16" cy="16" r="2.2" fill="var(--brass)" />
    </svg>
  );
}

export function Empty({ title, children, icon }: { title: string; children?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="empty">
      {icon ?? <Film size={36} aria-hidden="true" />}
      <h3>{title}</h3>
      {children}
    </div>
  );
}

/** Year · runtime · rating · genres, with a drawn star for the TMDB rating. */
export function MovieMeta({ movie, genres = 0 }: { movie: Movie; genres?: number }) {
  const parts: React.ReactNode[] = [];
  if (movie.year) parts.push(movie.year);
  const rt = runtime(movie.runtime);
  if (rt) parts.push(rt);
  if (movie.rating)
    parts.push(
      <span className="meta-rating">
        <Star aria-hidden="true" fill="currentColor" strokeWidth={0} />
        <span className="sr-only">Rated </span>
        {rating(movie.rating)}
      </span>,
    );
  if (genres && movie.genres.length) parts.push(movie.genres.slice(0, genres).join(", "));
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {i > 0 ? " · " : null}
          {part}
        </span>
      ))}
    </>
  );
}
