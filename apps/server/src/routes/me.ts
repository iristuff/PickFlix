import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { TmdbIdSchema, type HistoryResponse, type StatsResponse, type WatchedResponse } from "@pickflix/shared";
import { requireUser } from "../auth.js";
import type { AppEnv, Deps } from "../context.js";
import { schema } from "../db/client.js";
import { groupHistory, myHistory, myStats, watchedList } from "../history.js";
import { parse } from "../lib/http.js";
import { ensureMovie } from "../movies.js";

export function meRoutes(deps: Deps) {
  const { db, tmdb } = deps;
  const r = new Hono<AppEnv>();

  r.get("/me/history", async (c) => c.json<HistoryResponse>({ rooms: await myHistory(db, requireUser(c).id) }));
  r.get("/me/stats", async (c) => c.json<StatsResponse>({ stats: await myStats(db, requireUser(c).id) }));
  r.get("/groups/:groupId/history", async (c) =>
    c.json<HistoryResponse>({ rooms: await groupHistory(db, requireUser(c).id, c.req.param("groupId")) }),
  );

  r.get("/me/watched", async (c) => c.json<WatchedResponse>({ movies: await watchedList(db, requireUser(c).id) }));

  r.put("/me/watched/:tmdbId", async (c) => {
    const user = requireUser(c);
    const tmdbId = parse(TmdbIdSchema, c.req.param("tmdbId"));
    await ensureMovie(db, tmdb, tmdbId);
    await db.insert(schema.watched).values({ userId: user.id, tmdbId }).onConflictDoNothing();
    return c.json({ ok: true });
  });

  r.delete("/me/watched/:tmdbId", async (c) => {
    const user = requireUser(c);
    const tmdbId = parse(TmdbIdSchema, c.req.param("tmdbId"));
    await db.delete(schema.watched).where(and(eq(schema.watched.userId, user.id), eq(schema.watched.tmdbId, tmdbId)));
    return c.json({ ok: true });
  });

  return r;
}
