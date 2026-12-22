import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import {
  DiscoverQuery,
  RegionSchema,
  SearchQuery,
  TmdbIdSchema,
  type GenresResponse,
  type MovieDetailsResponse,
  type MovieListResponse,
  type ProvidersResponse,
} from "@pickflix/shared";
import { requireUser } from "../auth.js";
import type { AppEnv, Deps } from "../context.js";
import { parse, query } from "../lib/http.js";
import { RateLimiter } from "../lib/util.js";
import { movieDetails } from "../movies.js";

const PageQuery = z.object({ page: z.coerce.number().int().min(1).max(20).default(1) });
const RegionQuery = z.object({ region: RegionSchema.optional() });

/** Movie browsing. Signed-in users only (keeps our TMDB quota ours). */
export function movieRoutes(deps: Deps) {
  const { tmdb, db } = deps;
  const limit = new RateLimiter(120, 60_000);
  const r = new Hono<AppEnv>();

  // Scoped paths: this router is mounted at /api, so "*" would cover every API route.
  const gate: MiddlewareHandler<AppEnv> = async (c, next) => {
    limit.check(requireUser(c).id, "Easy there, speed-scroller. Try again in a moment.");
    await next();
  };
  r.use("/movies/*", gate);
  r.use("/meta/*", gate);

  r.get("/movies/search", async (c) => {
    const { q, page } = query(c, SearchQuery);
    return c.json<MovieListResponse>(await tmdb.search(q, page));
  });

  r.get("/movies/trending", async (c) => c.json<MovieListResponse>(await tmdb.trending(query(c, PageQuery).page)));

  r.get("/movies/discover", async (c) => {
    const q = query(c, DiscoverQuery);
    const ids = (s?: string) => s?.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
    return c.json<MovieListResponse>(
      await tmdb.discover({
        genres: ids(q.genres),
        maxRuntime: q.maxRuntime,
        providers: ids(q.providers),
        region: q.region ?? requireUser(c).region,
        sort: q.sort,
        page: q.page,
      }),
    );
  });

  r.get("/movies/:tmdbId", async (c) => {
    const id = parse(TmdbIdSchema, c.req.param("tmdbId"));
    const region = query(c, RegionQuery).region ?? requireUser(c).region;
    return c.json<MovieDetailsResponse>({ movie: await movieDetails(db, tmdb, id, region) });
  });

  r.get("/movies/:tmdbId/similar", async (c) => {
    const id = parse(TmdbIdSchema, c.req.param("tmdbId"));
    return c.json<MovieListResponse>(await tmdb.similar(id, query(c, PageQuery).page));
  });

  r.get("/meta/genres", async (c) => c.json<GenresResponse>({ genres: await tmdb.genres() }));

  r.get("/meta/providers", async (c) => {
    const region = query(c, RegionQuery).region ?? requireUser(c).region;
    return c.json<ProvidersResponse>({ providers: await tmdb.providers(region) });
  });

  return r;
}
