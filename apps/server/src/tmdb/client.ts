/**
 * Thin TMDB v3 client: normalises TMDB payloads into @pickflix/shared
 * types and caches aggressively (free tier is rate limited, and
 * movie metadata barely changes).
 */
import type { CastMember, Genre, Movie, MovieDetails, Provider, Trailer, WatchProviders } from "@pickflix/shared";
import { ApiError } from "../lib/http.js";
import { TtlCache } from "../lib/util.js";

export interface MoviePage {
  movies: Movie[];
  page: number;
  totalPages: number;
}

export interface DiscoverParams {
  genres?: number[];
  maxRuntime?: number;
  /** Provider ids; `providerMode` decides OR ("any") vs AND ("all"). */
  providers?: number[];
  providerMode?: "any" | "all";
  region?: string;
  sort?: "popular" | "top-rated" | "newest";
  page?: number;
}

/** Full details plus watch providers for *every* region (for storage). */
export interface MovieRecord {
  details: Omit<MovieDetails, "providers">;
  providersByRegion: Record<string, WatchProviders>;
}

/** What the rest of the server needs from TMDB. Tests provide a fake. */
export interface MovieSource {
  search(q: string, page: number): Promise<MoviePage>;
  trending(page: number): Promise<MoviePage>;
  discover(params: DiscoverParams): Promise<MoviePage>;
  similar(tmdbId: number, page: number): Promise<MoviePage>;
  record(tmdbId: number): Promise<MovieRecord>;
  genres(): Promise<Genre[]>;
  providers(region: string): Promise<Provider[]>;
}

/* ----------------------------- TMDB shapes ----------------------------- */

interface TmdbListMovie {
  id: number;
  title: string;
  release_date?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  vote_average: number;
  vote_count: number;
  genre_ids?: number[];
  adult?: boolean;
}
interface TmdbList {
  page: number;
  total_pages: number;
  results: TmdbListMovie[];
}
interface TmdbProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
  display_priority?: number;
  display_priorities?: Record<string, number>;
}
interface TmdbRegionProviders {
  link?: string;
  flatrate?: TmdbProvider[];
  free?: TmdbProvider[];
  ads?: TmdbProvider[];
  rent?: TmdbProvider[];
  buy?: TmdbProvider[];
}
interface TmdbDetails extends Omit<TmdbListMovie, "genre_ids"> {
  runtime: number | null;
  tagline: string | null;
  genres: { id: number; name: string }[];
  videos?: { results: { key: string; name: string; site: string; type: string; official: boolean; published_at?: string }[] };
  credits?: {
    cast: { name: string; character: string; profile_path: string | null; order: number }[];
    crew: { name: string; job: string }[];
  };
  "watch/providers"?: { results: Record<string, TmdbRegionProviders> };
}

/* ------------------------------ Mapping ------------------------------- */

const yearOf = (date?: string) => (date && /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null);
const round1 = (n: number) => Math.round((n ?? 0) * 10) / 10;

function mapProvider(p: TmdbProvider): Provider {
  return { id: p.provider_id, name: p.provider_name, logoPath: p.logo_path };
}

function mapRegionProviders(region: string, r: TmdbRegionProviders): WatchProviders {
  return {
    region,
    link: r.link ?? null,
    flatrate: (r.flatrate ?? []).map(mapProvider),
    // TMDB separates ad-supported ("ads") from "free"; both cost nothing.
    free: [...(r.free ?? []), ...(r.ads ?? [])].map(mapProvider),
    rent: (r.rent ?? []).map(mapProvider),
    buy: (r.buy ?? []).map(mapProvider),
  };
}

function pickTrailer(videos: TmdbDetails["videos"]): Trailer | null {
  const yt = (videos?.results ?? []).filter((v) => v.site === "YouTube");
  const score = (v: (typeof yt)[number]) => (v.type === "Trailer" ? 2 : v.type === "Teaser" ? 1 : 0) * 10 + (v.official ? 1 : 0);
  const best = yt.filter((v) => score(v) >= 10).sort((a, b) => score(b) - score(a))[0];
  return best ? { key: best.key, name: best.name } : null;
}

/* ------------------------------- Client ------------------------------- */

export class TmdbClient implements MovieSource {
  private readonly base = "https://api.themoviedb.org/3";
  private readonly auth: { headers: Record<string, string>; params: Record<string, string> };
  private lists = new TtlCache<MoviePage>(10 * 60_000, 500);
  private records = new TtlCache<MovieRecord>(6 * 60 * 60_000, 2000);
  private genreList = new TtlCache<Genre[]>(24 * 60 * 60_000, 1);
  private providerLists = new TtlCache<Provider[]>(24 * 60 * 60_000, 50);

  constructor(apiKey: string) {
    const key = apiKey.trim();
    // v3 keys are 32 hex chars; anything else is a v4 bearer token.
    this.auth = /^[a-f0-9]{32}$/i.test(key)
      ? { headers: {}, params: { api_key: key } }
      : { headers: { Authorization: `Bearer ${key}` }, params: {} };
  }

  private async get<T>(path: string, params: Record<string, string | number | boolean | undefined> = {}): Promise<T> {
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries({ ...this.auth.params, ...params })) {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    }
    let res: Response;
    try {
      res = await fetch(url, { headers: { accept: "application/json", ...this.auth.headers }, signal: AbortSignal.timeout(8000) });
    } catch {
      throw new ApiError("upstream", "Couldn't reach the movie database. Try again in a moment.");
    }
    if (res.status === 404) throw new ApiError("not_found", "That movie couldn't be found.");
    if (res.status === 429) throw new ApiError("rate_limited", "The movie database is busy. Try again in a few seconds.");
    if (!res.ok) {
      console.error(`TMDB ${res.status} for ${path}`);
      throw new ApiError("upstream", "The movie database returned an error. Try again in a moment.");
    }
    return (await res.json()) as T;
  }

  private async mapList(list: TmdbList): Promise<MoviePage> {
    const genres = await this.genres().catch(() => [] as Genre[]);
    const byId = new Map(genres.map((g) => [g.id, g.name]));
    return {
      page: list.page,
      totalPages: Math.min(list.total_pages, 20),
      movies: list.results
        .filter((m) => !m.adult)
        .map((m) => ({
          tmdbId: m.id,
          title: m.title,
          year: yearOf(m.release_date),
          posterPath: m.poster_path,
          backdropPath: m.backdrop_path,
          overview: m.overview ?? "",
          rating: round1(m.vote_average),
          voteCount: m.vote_count ?? 0,
          runtime: null,
          genres: (m.genre_ids ?? []).map((id) => byId.get(id)).filter((g): g is string => !!g),
        })),
    };
  }

  private list(key: string, path: string, params: Record<string, string | number | boolean | undefined>) {
    return this.lists.wrap(key, async () => this.mapList(await this.get<TmdbList>(path, params)));
  }

  search(q: string, page: number) {
    const norm = q.trim().toLowerCase();
    return this.list(`search:${norm}:${page}`, "/search/movie", { query: norm, include_adult: false, language: "en-US", page });
  }

  trending(page: number) {
    return this.list(`trending:${page}`, "/trending/movie/week", { language: "en-US", page });
  }

  similar(tmdbId: number, page: number) {
    // "recommendations" is behaviour-based and noticeably better than "similar".
    return this.list(`recs:${tmdbId}:${page}`, `/movie/${tmdbId}/recommendations`, { language: "en-US", page });
  }

  discover(p: DiscoverParams) {
    const sortBy = { popular: "popularity.desc", "top-rated": "vote_average.desc", newest: "primary_release_date.desc" }[p.sort ?? "popular"];
    const params = {
      language: "en-US",
      include_adult: false,
      sort_by: sortBy,
      page: p.page ?? 1,
      with_genres: p.genres?.length ? p.genres.join(",") : undefined,
      "with_runtime.lte": p.maxRuntime,
      // Keep top-rated / newest meaningful.
      "vote_count.gte": p.sort === "top-rated" ? 300 : p.sort === "newest" ? 20 : undefined,
      "primary_release_date.lte": p.sort === "newest" ? new Date().toISOString().slice(0, 10) : undefined,
      with_watch_providers: p.providers?.length ? p.providers.join(p.providerMode === "all" ? "," : "|") : undefined,
      watch_region: p.providers?.length ? p.region ?? "US" : undefined,
      with_watch_monetization_types: p.providers?.length ? "flatrate|free|ads" : undefined,
    };
    return this.list(`discover:${JSON.stringify(params)}`, "/discover/movie", params);
  }

  record(tmdbId: number) {
    return this.records.wrap(String(tmdbId), async () => {
      const d = await this.get<TmdbDetails>(`/movie/${tmdbId}`, {
        language: "en-US",
        append_to_response: "videos,credits,watch/providers",
      });
      if (d.adult) throw new ApiError("not_found", "That movie couldn't be found.");
      const cast: CastMember[] = (d.credits?.cast ?? [])
        .sort((a, b) => a.order - b.order)
        .slice(0, 8)
        .map((c) => ({ name: c.name, character: c.character, profilePath: c.profile_path }));
      const providersByRegion: Record<string, WatchProviders> = {};
      for (const [region, r] of Object.entries(d["watch/providers"]?.results ?? {})) {
        providersByRegion[region] = mapRegionProviders(region, r);
      }
      return {
        details: {
          tmdbId: d.id,
          title: d.title,
          year: yearOf(d.release_date),
          posterPath: d.poster_path,
          backdropPath: d.backdrop_path,
          overview: d.overview ?? "",
          rating: round1(d.vote_average),
          voteCount: d.vote_count ?? 0,
          runtime: d.runtime || null,
          genres: d.genres.map((g) => g.name),
          tagline: d.tagline || null,
          trailer: pickTrailer(d.videos),
          director: d.credits?.crew.find((c) => c.job === "Director")?.name ?? null,
          cast,
        },
        providersByRegion,
      };
    });
  }

  genres() {
    return this.genreList.wrap("genres", async () => {
      const r = await this.get<{ genres: Genre[] }>("/genre/movie/list", { language: "en-US" });
      return r.genres;
    });
  }

  providers(region: string) {
    return this.providerLists.wrap(region, async () => {
      const r = await this.get<{ results: TmdbProvider[] }>("/watch/providers/movie", { watch_region: region, language: "en-US" });
      return r.results
        .sort(
          (a, b) =>
            (a.display_priorities?.[region] ?? a.display_priority ?? 999) -
            (b.display_priorities?.[region] ?? b.display_priority ?? 999),
        )
        .slice(0, 60)
        .map(mapProvider);
    });
  }
}

/** Movie (list shape) from a record, for storing in the movies table. */
export function movieFromRecord(r: MovieRecord): Movie {
  const { tmdbId, title, year, posterPath, backdropPath, overview, rating, voteCount, runtime, genres } = r.details;
  return { tmdbId, title, year, posterPath, backdropPath, overview, rating, voteCount, runtime, genres };
}
