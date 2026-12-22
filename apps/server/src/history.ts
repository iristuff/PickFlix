import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { HistoryEntry, Stats, WatchedMovie } from "@pickflix/shared";
import type { Db, Tx } from "./db/client.js";
import { schema } from "./db/client.js";
import { notFound } from "./lib/http.js";
import { storedMovies } from "./movies.js";

const HISTORY_LIMIT = 200;

/** Finished rooms, newest first, as seen by `userId`. */
async function entriesFor(db: Db, userId: string, rooms: (typeof schema.rooms.$inferSelect)[]): Promise<HistoryEntry[]> {
  if (rooms.length === 0) return [];
  const roomIds = rooms.map((r) => r.id);
  const winners = rooms.map((r) => r.results?.winner).filter((w): w is number => typeof w === "number");
  const [members, movies, myPicks, myWatched] = await Promise.all([
    db
      .select({ roomId: schema.roomMembers.roomId, name: schema.roomMembers.name })
      .from(schema.roomMembers)
      .where(and(inArray(schema.roomMembers.roomId, roomIds), isNull(schema.roomMembers.kickedAt)))
      .orderBy(schema.roomMembers.joinedAt),
    storedMovies(db, winners),
    db
      .select({ roomId: schema.poolEntries.roomId, tmdbId: schema.poolEntries.tmdbId })
      .from(schema.poolEntries)
      .where(and(inArray(schema.poolEntries.roomId, roomIds), eq(schema.poolEntries.addedBy, userId))),
    winners.length
      ? db
          .select({ tmdbId: schema.watched.tmdbId })
          .from(schema.watched)
          .where(and(eq(schema.watched.userId, userId), inArray(schema.watched.tmdbId, winners)))
      : Promise.resolve([]),
  ]);
  const namesByRoom = new Map<string, string[]>();
  for (const m of members) namesByRoom.set(m.roomId, [...(namesByRoom.get(m.roomId) ?? []), m.name]);
  const picked = new Set(myPicks.map((p) => `${p.roomId}:${p.tmdbId}`));
  const watched = new Set(myWatched.map((w) => w.tmdbId));

  return rooms.map((r) => {
    const winner = r.results?.winner ?? null;
    return {
      code: r.code,
      name: r.settings.name ?? "Movie Time",
      groupId: r.groupId,
      finishedAt: (r.finishedAt ?? r.createdAt).toISOString(),
      winner: winner !== null ? (movies.get(winner)?.data ?? null) : null,
      memberNames: namesByRoom.get(r.id) ?? [],
      pickedByMe: winner !== null && picked.has(`${r.id}:${winner}`),
      watched: winner !== null && watched.has(winner),
    };
  });
}

function finishedRoomsQuery(db: Db, userId: string) {
  return db
    .select({ room: schema.rooms })
    .from(schema.rooms)
    .innerJoin(
      schema.roomMembers,
      and(eq(schema.roomMembers.roomId, schema.rooms.id), eq(schema.roomMembers.userId, userId), isNull(schema.roomMembers.kickedAt)),
    )
    .where(eq(schema.rooms.status, "done"))
    .orderBy(desc(schema.rooms.finishedAt))
    .limit(HISTORY_LIMIT);
}

export async function myHistory(db: Db, userId: string): Promise<HistoryEntry[]> {
  const rows = await finishedRoomsQuery(db, userId);
  return entriesFor(db, userId, rows.map((r) => r.room));
}

export async function groupHistory(db: Db, userId: string, groupId: string): Promise<HistoryEntry[]> {
  if (!/^[0-9a-f-]{36}$/i.test(groupId)) throw notFound("We couldn't find that crew.");
  const [membership] = await db
    .select({ one: sql`1` })
    .from(schema.roomMembers)
    .innerJoin(schema.rooms, eq(schema.rooms.id, schema.roomMembers.roomId))
    .where(and(eq(schema.rooms.groupId, groupId), eq(schema.roomMembers.userId, userId)))
    .limit(1);
  if (!membership) throw notFound("We couldn't find that crew.");
  const rooms = await db
    .select()
    .from(schema.rooms)
    .where(and(eq(schema.rooms.groupId, groupId), eq(schema.rooms.status, "done")))
    .orderBy(desc(schema.rooms.finishedAt))
    .limit(HISTORY_LIMIT);
  return entriesFor(db, userId, rooms);
}

export async function myStats(db: Db, userId: string): Promise<Stats> {
  const history = await myHistory(db, userId);
  const genreCount = new Map<string, number>();
  for (const h of history) for (const g of h.winner?.genres ?? []) genreCount.set(g, (genreCount.get(g) ?? 0) + 1);

  // Crew: other members across my finished rooms, by user (latest name wins).
  const crewRows = await db.execute<{ name: string; count: number }>(sql`
    select (array_agg(other.name order by other.joined_at desc))[1] as name, count(*)::int as count
    from ${schema.roomMembers} me
    join ${schema.rooms} r on r.id = me.room_id and r.status = 'done'
    join ${schema.roomMembers} other on other.room_id = me.room_id and other.user_id <> me.user_id and other.kicked_at is null
    where me.user_id = ${userId} and me.kicked_at is null
    group by other.user_id
    order by count desc, name asc
    limit 8`);

  const top = (m: Map<string, number>) =>
    [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([name, count]) => ({ name, count }));

  return {
    roomsPlayed: history.length,
    picksThatWon: history.filter((h) => h.pickedByMe).length,
    winnersWatched: history.filter((h) => h.watched).length,
    topGenres: top(genreCount),
    crew: [...crewRows].map((r) => ({ name: r.name, count: Number(r.count) })),
  };
}

export async function watchedList(db: Db, userId: string): Promise<WatchedMovie[]> {
  const rows = await db
    .select({ movie: schema.movies.data, watchedAt: schema.watched.watchedAt })
    .from(schema.watched)
    .innerJoin(schema.movies, eq(schema.movies.tmdbId, schema.watched.tmdbId))
    .where(eq(schema.watched.userId, userId))
    .orderBy(desc(schema.watched.watchedAt));
  return rows.map((r) => ({ ...r.movie, watchedAt: r.watchedAt.toISOString() }));
}

/**
 * Moves everything a guest owns onto an existing account, then deletes
 * the guest. Rows that would collide (same room, same movie) keep the
 * account's version.
 */
export async function mergeUsers(tx: Tx, fromId: string, intoId: string) {
  if (fromId === intoId) return;
  const q = (s: ReturnType<typeof sql>) => tx.execute(s);
  await q(sql`update ${schema.roomMembers} set user_id = ${intoId}
    where user_id = ${fromId} and room_id not in (select room_id from ${schema.roomMembers} where user_id = ${intoId})`);
  await q(sql`update ${schema.swipes} set user_id = ${intoId}
    where user_id = ${fromId} and room_id not in (select room_id from ${schema.swipes} where user_id = ${intoId})`);
  await q(sql`update ${schema.ballots} set user_id = ${intoId}
    where user_id = ${fromId} and room_id not in (select room_id from ${schema.ballots} where user_id = ${intoId})`);
  await q(sql`update ${schema.rooms} set host_id = ${intoId} where host_id = ${fromId}`);
  await q(sql`update ${schema.poolEntries} set added_by = ${intoId} where added_by = ${fromId}`);
  await q(sql`insert into ${schema.watched} (user_id, tmdb_id, watched_at)
    select ${intoId}, tmdb_id, watched_at from ${schema.watched} where user_id = ${fromId}
    on conflict do nothing`);
  await q(sql`update ${schema.users} set services = (
      select coalesce(array_agg(distinct s), '{}') from (
        select unnest(services) s from ${schema.users} where id in (${fromId}, ${intoId})) x)
    where id = ${intoId}`);
  await tx.delete(schema.users).where(eq(schema.users.id, fromId));
}
