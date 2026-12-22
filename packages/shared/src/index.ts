export * from "./domain.js";
export * from "./api.js";
export * from "./events.js";
export * from "./voting.js";
export * from "./names.js";

export type TmdbImageSize = "w92" | "w185" | "w342" | "w500" | "w780" | "w1280" | "original";

/** Build a TMDB image URL from a path like "/abc.jpg". */
export function tmdbImage(path: string | null | undefined, size: TmdbImageSize = "w342"): string | null {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
}

export function youtubeEmbedUrl(key: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0`;
}

export function youtubeWatchUrl(key: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(key)}`;
}
