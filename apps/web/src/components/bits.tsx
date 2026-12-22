import { tmdbImage, type Member, type Movie, type Provider, type TmdbImageSize } from "@pickflix/shared";
import { Check, Film } from "lucide-react";
import { useState } from "react";
import { candyFor, initials } from "../lib/format";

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
    <div className={`poster candy-${candyFor(String(movie.tmdbId))} ${className}`}>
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
      className={`avatar candy-${candyFor(member.userId)}`}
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
          fill="var(--butter)"
        />
      ))}
      <circle cx="16" cy="16" r="2.2" fill="var(--butter)" />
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
