import { inArray, sql } from "drizzle-orm";
import type { Movie, MovieDetails } from "@pickflix/shared";
import type { Tx } from "./db/client.js";
import { schema } from "./db/client.js";
import { movieFromRecord, type MovieSource } from "./tmdb/client.js";

const REFRESH_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Makes sure a movie is in our table (fetching from TMDB when missing
 * or stale) and returns its list-shape data.
 */
export async function ensureMovie(db: Tx, tmdb: MovieSource, tmdbId: number): Promise<Movie> {
  const [existing] = await db
    .select()
    .from(schema.movies)
    .where(sql`${schema.movies.tmdbId} = ${tmdbId}`)
    .limit(1);
  if (existing && Date.now() - existing.fetchedAt.getTime() < REFRESH_AFTER_MS) return existing.data;

  const record = await tmdb.record(tmdbId);
  const data = movieFromRecord(record);
  await db
    .insert(schema.movies)
    .values({ tmdbId, data, providers: record.providersByRegion, fetchedAt: new Date() })
    .onConflictDoUpdate({
      target: schema.movies.tmdbId,
      set: { data, providers: record.providersByRegion, fetchedAt: new Date() },
    });
  return data;
}

export async function movieDetails(db: Tx, tmdb: MovieSource, tmdbId: number, region: string): Promise<MovieDetails> {
  const record = await tmdb.record(tmdbId);
  // Opportunistically refresh our stored copy if we have one.
  await db
    .update(schema.movies)
    .set({ data: movieFromRecord(record), providers: record.providersByRegion, fetchedAt: new Date() })
    .where(sql`${schema.movies.tmdbId} = ${tmdbId}`);
  return { ...record.details, providers: record.providersByRegion[region] ?? null };
}

export async function storedMovies(db: Tx, ids: number[]) {
  if (ids.length === 0) return new Map<number, typeof schema.movies.$inferSelect>();
  const rows = await db.select().from(schema.movies).where(inArray(schema.movies.tmdbId, ids));
  return new Map(rows.map((r) => [r.tmdbId, r]));
}
