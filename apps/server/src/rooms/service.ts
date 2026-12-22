import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import {
  DEFAULT_ROOM_SETTINGS,
  RoomCodeSchema,
  WS_CLOSE,
  countBorda,
  countRunoff,
  funRoomName,
  rematchName,
  shortlistFromSwipes,
  validateBallot,
  type Movie,
  type RoomPreview,
  type RoomResults,
  type RoomSettings,
  type RoomSettingsPatch,
  type RoomState,
  type SuggestionsQuery,
} from "@pickflix/shared";
import type { Deps, UserRow } from "../context.js";
import { schema, type Tx } from "../db/client.js";
import { badRequest, conflict, forbidden, gone, notFound } from "../lib/http.js";
import { KeyedMutex, roomCode } from "../lib/util.js";
import { ensureMovie } from "../movies.js";
import type { MoviePage } from "../tmdb/client.js";
import type { RoomHub } from "./hub.js";

type RoomRow = typeof schema.rooms.$inferSelect;

const MAX_MEMBERS = 20;
const MAX_POOL = 50;

const isUniqueViolation = (err: unknown) =>
  typeof err === "object" && err !== null && ((err as { code?: string }).code === "23505" ||
    (err as { cause?: { code?: string } }).cause?.code === "23505");

const settingsOf = (room: RoomRow): RoomSettings => ({ ...DEFAULT_ROOM_SETTINGS, ...room.settings });
const deadline = (sec: number | null) => (sec ? new Date(Date.now() + sec * 1000) : null);

export class RoomService {
  private lock = new KeyedMutex();
  private timers = new Map<string, NodeJS.Timeout>();

  constructor(
    private deps: Deps,
    readonly hub: RoomHub,
  ) {
    hub.setRenderer((roomId, viewers, online) => this.render(roomId, viewers, online));
  }

  /* =========================== Lookups =========================== */

  async roomByCode(code: string, db: Tx = this.deps.db): Promise<RoomRow> {
    const parsed = RoomCodeSchema.safeParse(code);
    if (!parsed.success) throw notFound("No room with that code. Double-check it?");
    const [room] = await db.select().from(schema.rooms).where(eq(schema.rooms.code, parsed.data)).limit(1);
    if (!room) throw notFound("No room with that code. Double-check it?");
    return room;
  }

  private async membership(db: Tx, roomId: string, userId: string) {
    const [m] = await db
      .select()
      .from(schema.roomMembers)
      .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.userId, userId)))
      .limit(1);
    return m;
  }

  /** The user's membership row if they're an active (not kicked) member. */
  async activeMembership(roomId: string, userId: string, db: Tx = this.deps.db) {
    const m = await this.membership(db, roomId, userId);
    return m && !m.kickedAt ? m : null;
  }

  private async requireMember(db: Tx, room: RoomRow, userId: string) {
    const m = await this.membership(db, room.id, userId);
    if (!m) throw forbidden("Join this room first.");
    if (m.kickedAt) throw forbidden("The host removed you from this room.");
    return m;
  }

  private requireHost(room: RoomRow, user: UserRow) {
    if (room.hostId !== user.id) throw forbidden("Only the host can do that.");
  }

  private requireLobby(room: RoomRow) {
    if (room.status !== "lobby") throw conflict("The room has already moved past the lobby.");
  }

  private async activeMembers(db: Tx, roomId: string) {
    return db
      .select()
      .from(schema.roomMembers)
      .where(and(eq(schema.roomMembers.roomId, roomId), isNull(schema.roomMembers.kickedAt)))
      .orderBy(asc(schema.roomMembers.joinedAt));
  }

  private async poolIds(db: Tx, roomId: string): Promise<number[]> {
    const rows = await db
      .select({ id: schema.poolEntries.tmdbId })
      .from(schema.poolEntries)
      .where(eq(schema.poolEntries.roomId, roomId))
      .orderBy(asc(schema.poolEntries.addedAt));
    return rows.map((r) => r.id);
  }

  private async ratings(db: Tx, ids: number[]): Promise<Record<number, number>> {
    if (ids.length === 0) return {};
    const rows = await db.select().from(schema.movies).where(inArray(schema.movies.tmdbId, ids));
    return Object.fromEntries(rows.map((r) => [r.tmdbId, r.data.rating]));
  }

  /* ======================= Mutation plumbing ====================== */

  /**
   * Runs `fn` with the room row locked: serialised in-process per room
   * and inside a transaction holding a row lock. Afterwards, connected
   * clients are notified and the phase timer is re-armed.
   */
  private async mutate<T>(code: string, fn: (tx: Tx, room: RoomRow) => Promise<T>): Promise<{ roomId: string; result: T }> {
    const { id } = await this.roomByCode(code);
    return this.lock.run(id, async () => {
      const result = await this.deps.db.transaction(async (tx) => {
        const [room] = await tx.select().from(schema.rooms).where(eq(schema.rooms.id, id)).for("update");
        return fn(tx, room!);
      });
      await this.afterChange(id);
      return { roomId: id, result };
    });
  }

  private async afterChange(roomId: string) {
    const [room] = await this.deps.db
      .select({ phaseEndsAt: schema.rooms.phaseEndsAt })
      .from(schema.rooms)
      .where(eq(schema.rooms.id, roomId));
    this.schedule(roomId, room?.phaseEndsAt ?? null);
    this.hub.notify(roomId);
  }

  /* ============================ State ============================= */

  private async bundle(roomId: string) {
    const db = this.deps.db;
    const [room] = await db.select().from(schema.rooms).where(eq(schema.rooms.id, roomId));
    if (!room) return null;
    const [members, pool, swipeRows, ballotRows] = await Promise.all([
      this.activeMembers(db, roomId),
      db
        .select({ entry: schema.poolEntries, movie: schema.movies })
        .from(schema.poolEntries)
        .innerJoin(schema.movies, eq(schema.movies.tmdbId, schema.poolEntries.tmdbId))
        .where(eq(schema.poolEntries.roomId, roomId))
        .orderBy(asc(schema.poolEntries.addedAt)),
      db.select().from(schema.swipes).where(eq(schema.swipes.roomId, roomId)),
      db.select().from(schema.ballots).where(eq(schema.ballots.roomId, roomId)),
    ]);
    const memberIds = members.map((m) => m.userId);
    const poolIds = pool.map((p) => p.entry.tmdbId);
    const watchedRows =
      memberIds.length && poolIds.length
        ? await db
            .select({ userId: schema.watched.userId, tmdbId: schema.watched.tmdbId })
            .from(schema.watched)
            .where(and(inArray(schema.watched.userId, memberIds), inArray(schema.watched.tmdbId, poolIds)))
        : [];
    return { room, members, pool, swipes: swipeRows, ballots: ballotRows, watched: watchedRows };
  }

  private stateFrom(b: NonNullable<Awaited<ReturnType<RoomService["bundle"]>>>, viewerId: string, online: Set<string>): RoomState {
    const { room } = b;
    const settings = settingsOf(room);
    const poolIds = new Set(b.pool.map((p) => p.entry.tmdbId));
    const swipeCount = new Map<string, number>();
    for (const s of b.swipes) if (poolIds.has(s.tmdbId)) swipeCount.set(s.userId, (swipeCount.get(s.userId) ?? 0) + 1);
    const voted = new Set(b.ballots.map((x) => x.userId));
    const watchedBy = new Map<number, string[]>();
    for (const w of b.watched) watchedBy.set(w.tmdbId, [...(watchedBy.get(w.tmdbId) ?? []), w.userId]);

    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      groupId: room.groupId,
      settings,
      createdAt: room.createdAt.toISOString(),
      members: b.members.map((m) => ({
        userId: m.userId,
        name: m.name,
        isHost: m.userId === room.hostId,
        online: online.has(m.userId),
        joinedAt: m.joinedAt.toISOString(),
        doneSwiping: poolIds.size > 0 && (swipeCount.get(m.userId) ?? 0) >= poolIds.size,
        hasVoted: voted.has(m.userId),
      })),
      pool: b.pool.map(({ entry, movie }) => ({
        movie: movie.data,
        addedBy: entry.addedBy ?? "",
        addedAt: entry.addedAt.toISOString(),
        streamingOn: movie.providers[settings.region]?.flatrate ?? [],
        watchedBy: watchedBy.get(entry.tmdbId) ?? [],
      })),
      candidates: room.candidates ?? [...poolIds],
      phaseEndsAt: room.phaseEndsAt?.toISOString() ?? null,
      results: room.results ?? null,
      nextRoomCode: room.nextRoomCode,
      me: {
        userId: viewerId,
        isHost: viewerId === room.hostId,
        swipes: Object.fromEntries(b.swipes.filter((s) => s.userId === viewerId).map((s) => [String(s.tmdbId), s.liked])),
        ballot: b.ballots.find((x) => x.userId === viewerId)?.rankings ?? null,
      },
    };
  }

  private async render(roomId: string, viewers: string[], online: Set<string>) {
    const out = new Map<string, RoomState>();
    const b = await this.bundle(roomId);
    if (!b) return out;
    const active = new Set(b.members.map((m) => m.userId));
    for (const v of viewers) if (active.has(v)) out.set(v, this.stateFrom(b, v, online));
    return out;
  }

  async view(roomId: string, viewerId: string): Promise<RoomState> {
    const b = await this.bundle(roomId);
    if (!b) throw notFound("No room with that code. Double-check it?");
    return this.stateFrom(b, viewerId, this.hub.online(roomId));
  }

  /* ======================== Phase changes ========================= */

  private async enterVoting(tx: Tx, room: RoomRow, candidates: number[]) {
    await tx
      .update(schema.rooms)
      .set({ status: "voting", candidates, phaseEndsAt: deadline(settingsOf(room).voteTimerSec) })
      .where(eq(schema.rooms.id, room.id));
  }

  private async finishSwiping(tx: Tx, room: RoomRow) {
    const pool = await this.poolIds(tx, room.id);
    const sw = await tx.select().from(schema.swipes).where(eq(schema.swipes.roomId, room.id));
    const { shortlist } = shortlistFromSwipes(pool, sw, settingsOf(room).shortlistSize, await this.ratings(tx, pool));
    await this.enterVoting(tx, room, shortlist);
  }

  private async finishVoting(tx: Tx, room: RoomRow) {
    const settings = settingsOf(room);
    const pool = await this.poolIds(tx, room.id);
    const candidates = room.candidates ?? pool;
    const ballotRows = await tx.select().from(schema.ballots).where(eq(schema.ballots.roomId, room.id));
    if (ballotRows.length === 0) throw conflict("Nobody has voted yet. Wait for at least one ballot.");
    const ratings = await this.ratings(tx, pool);
    const ballots = ballotRows.map((b) => b.rankings);
    const count = (settings.votingMethod === "runoff" ? countRunoff : countBorda)(ballots, candidates, settings.maxRanks, ratings);

    const sw = await tx.select().from(schema.swipes).where(eq(schema.swipes.roomId, room.id));
    const swipeTally = sw.length ? shortlistFromSwipes(pool, sw, settings.shortlistSize, ratings).tally : null;

    const finishedAt = new Date();
    const results: RoomResults = {
      method: settings.votingMethod,
      winner: count.winner,
      ballotsCast: ballots.length,
      tieBreak: count.tieBreak,
      standings: count.standings,
      rounds: count.rounds,
      swipes: swipeTally,
      finishedAt: finishedAt.toISOString(),
    };
    await tx
      .update(schema.rooms)
      .set({ status: "done", results, phaseEndsAt: null, finishedAt })
      .where(eq(schema.rooms.id, room.id));
  }

  /** Advance automatically once every active member has finished the phase. */
  private async checkProgress(tx: Tx, room: RoomRow) {
    const members = await this.activeMembers(tx, room.id);
    if (members.length === 0) return;
    if (room.status === "swiping") {
      const pool = new Set(await this.poolIds(tx, room.id));
      const sw = await tx.select().from(schema.swipes).where(eq(schema.swipes.roomId, room.id));
      const counts = new Map<string, number>();
      for (const s of sw) if (pool.has(s.tmdbId)) counts.set(s.userId, (counts.get(s.userId) ?? 0) + 1);
      if (members.every((m) => (counts.get(m.userId) ?? 0) >= pool.size)) await this.finishSwiping(tx, room);
    } else if (room.status === "voting") {
      const voted = new Set(
        (await tx.select({ userId: schema.ballots.userId }).from(schema.ballots).where(eq(schema.ballots.roomId, room.id))).map(
          (b) => b.userId,
        ),
      );
      if (voted.size > 0 && members.every((m) => voted.has(m.userId))) await this.finishVoting(tx, room);
    }
  }

  /* ============================ Timers ============================ */

  private schedule(roomId: string, at: Date | null) {
    clearTimeout(this.timers.get(roomId));
    this.timers.delete(roomId);
    if (!at) return;
    const ms = Math.min(Math.max(0, at.getTime() - Date.now()), 2 ** 31 - 1);
    const t = setTimeout(() => {
      this.timers.delete(roomId);
      this.onDeadline(roomId).catch((err) => console.error("phase timer failed", err));
    }, ms);
    t.unref();
    this.timers.set(roomId, t);
  }

  async onDeadline(roomId: string) {
    await this.lock.run(roomId, async () => {
      await this.deps.db.transaction(async (tx) => {
        const [room] = await tx.select().from(schema.rooms).where(eq(schema.rooms.id, roomId)).for("update");
        if (!room?.phaseEndsAt || room.phaseEndsAt.getTime() > Date.now() + 50) return;
        if (room.status === "swiping") return this.finishSwiping(tx, room);
        if (room.status === "voting") {
          const [row] = await tx
            .select({ n: sql<number>`count(*)::int` })
            .from(schema.ballots)
            .where(eq(schema.ballots.roomId, room.id));
          if ((row?.n ?? 0) > 0) return this.finishVoting(tx, room);
          // Nobody voted: give everyone another round of the timer.
          return void (await tx
            .update(schema.rooms)
            .set({ phaseEndsAt: deadline(settingsOf(room).voteTimerSec) })
            .where(eq(schema.rooms.id, room.id)));
        }
        await tx.update(schema.rooms).set({ phaseEndsAt: null }).where(eq(schema.rooms.id, room.id));
      });
      await this.afterChange(roomId);
    });
  }

  /** Re-arm timers for rooms mid-phase (after a restart). */
  async restoreTimers() {
    const rows = await this.deps.db
      .select({ id: schema.rooms.id, at: schema.rooms.phaseEndsAt })
      .from(schema.rooms)
      .where(and(isNotNull(schema.rooms.phaseEndsAt), inArray(schema.rooms.status, ["swiping", "voting"])));
    for (const r of rows) this.schedule(r.id, r.at);
  }

  shutdown() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }

  /* ========================== Public API ========================== */

  async create(user: UserRow, patch: RoomSettingsPatch = {}): Promise<RoomState> {
    const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, region: user.region, name: funRoomName(user.name), ...patch };
    for (let attempt = 0; ; attempt++) {
      try {
        const roomId = await this.deps.db.transaction(async (tx) => {
          const [room] = await tx
            .insert(schema.rooms)
            .values({ code: roomCode(), groupId: crypto.randomUUID(), hostId: user.id, settings })
            .returning({ id: schema.rooms.id });
          await tx.insert(schema.roomMembers).values({ roomId: room!.id, userId: user.id, name: user.name });
          return room!.id;
        });
        return this.view(roomId, user.id);
      } catch (err) {
        if (!isUniqueViolation(err) || attempt >= 5) throw err;
      }
    }
  }

  async preview(code: string, user: UserRow | null): Promise<RoomPreview> {
    const room = await this.roomByCode(code);
    const members = await this.activeMembers(this.deps.db, room.id);
    const me = user ? await this.membership(this.deps.db, room.id, user.id) : undefined;
    const isMember = !!me && !me.kickedAt;
    return {
      code: room.code,
      hostName: members.find((m) => m.userId === room.hostId)?.name ?? "Someone",
      status: room.status,
      memberCount: members.length,
      canJoin: isMember || (room.status === "lobby" && !me?.kickedAt && members.length < MAX_MEMBERS),
      isMember,
    };
  }

  async join(code: string, user: UserRow, name?: string): Promise<RoomState> {
    const displayName = name ?? user.name;
    try {
      const { roomId } = await this.mutate(code, async (tx, room) => {
        const existing = await this.membership(tx, room.id, user.id);
        if (existing?.kickedAt) throw forbidden("The host removed you from this room.");
        if (existing) return;
        if (room.status === "done") throw gone("This movie session is over. Ask the host to start a rematch.");
        if (room.status !== "lobby") throw gone("Voting has already started in this room. Catch the next round!");
        const members = await this.activeMembers(tx, room.id);
        if (members.length >= MAX_MEMBERS) throw forbidden("This room is full.");
        if (members.some((m) => m.name.toLowerCase() === displayName.toLowerCase())) {
          throw conflict(`Someone here is already called ${displayName}. Try another name.`);
        }
        await tx.insert(schema.roomMembers).values({ roomId: room.id, userId: user.id, name: displayName });
      });
      return this.view(roomId, user.id);
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(`Someone here is already called ${displayName}. Try another name.`);
      throw err;
    }
  }

  async get(code: string, user: UserRow): Promise<RoomState> {
    const room = await this.roomByCode(code);
    await this.requireMember(this.deps.db, room, user.id);
    return this.view(room.id, user.id);
  }

  async updateSettings(code: string, user: UserRow, patch: RoomSettingsPatch): Promise<RoomState> {
    const { roomId } = await this.mutate(code, async (tx, room) => {
      this.requireHost(room, user);
      // Renaming is fine any time; everything else only in the lobby.
      const onlyName = Object.keys(patch).every((k) => k === "name");
      if (!onlyName) this.requireLobby(room);
      await tx
        .update(schema.rooms)
        .set({ settings: { ...settingsOf(room), ...patch } })
        .where(eq(schema.rooms.id, room.id));
    });
    return this.view(roomId, user.id);
  }

  async addToPool(code: string, user: UserRow, tmdbId: number): Promise<RoomState> {
    // Cheap checks first, then fetch from TMDB outside the room lock.
    const room = await this.roomByCode(code);
    await this.requireMember(this.deps.db, room, user.id);
    this.requireLobby(room);
    await ensureMovie(this.deps.db, this.deps.tmdb, tmdbId);

    const { roomId } = await this.mutate(code, async (tx, room) => {
      await this.requireMember(tx, room, user.id);
      this.requireLobby(room);
      const pool = await tx.select().from(schema.poolEntries).where(eq(schema.poolEntries.roomId, room.id));
      if (pool.some((p) => p.tmdbId === tmdbId)) throw conflict("That one's already in the pool.");
      if (pool.length >= MAX_POOL) throw forbidden(`The pool is full (${MAX_POOL} movies). Time to vote!`);
      const limit = settingsOf(room).maxPicksPerMember;
      if (limit !== null && pool.filter((p) => p.addedBy === user.id).length >= limit) {
        throw forbidden(`You've used all ${limit} of your picks. Remove one to add another.`);
      }
      await tx.insert(schema.poolEntries).values({ roomId: room.id, tmdbId, addedBy: user.id });
    });
    return this.view(roomId, user.id);
  }

  async removeFromPool(code: string, user: UserRow, tmdbId: number): Promise<RoomState> {
    const { roomId } = await this.mutate(code, async (tx, room) => {
      await this.requireMember(tx, room, user.id);
      this.requireLobby(room);
      const where = and(eq(schema.poolEntries.roomId, room.id), eq(schema.poolEntries.tmdbId, tmdbId));
      const [entry] = await tx.select().from(schema.poolEntries).where(where);
      if (!entry) throw notFound("That movie isn't in the pool.");
      if (entry.addedBy !== user.id && room.hostId !== user.id) throw forbidden("You can only remove movies you added.");
      await tx.delete(schema.poolEntries).where(where);
    });
    return this.view(roomId, user.id);
  }

  async start(code: string, user: UserRow): Promise<RoomState> {
    const { roomId } = await this.mutate(code, async (tx, room) => {
      this.requireHost(room, user);
      this.requireLobby(room);
      const pool = await this.poolIds(tx, room.id);
      if (pool.length < 2) throw conflict("Add at least two movies before starting.");
      const s = settingsOf(room);
      if (s.swipeRound && pool.length > s.shortlistSize) {
        await tx
          .update(schema.rooms)
          .set({ status: "swiping", candidates: null, phaseEndsAt: deadline(s.swipeTimerSec) })
          .where(eq(schema.rooms.id, room.id));
      } else {
        await this.enterVoting(tx, room, pool);
      }
    });
    return this.view(roomId, user.id);
  }

  async swipe(code: string, user: UserRow, tmdbId: number, liked: boolean): Promise<RoomState> {
    const { roomId } = await this.mutate(code, async (tx, room) => {
      await this.requireMember(tx, room, user.id);
      if (room.status !== "swiping") throw conflict("The swipe round is over.");
      const pool = await this.poolIds(tx, room.id);
      if (!pool.includes(tmdbId)) throw badRequest("That movie isn't in the pool.");
      await tx
        .insert(schema.swipes)
        .values({ roomId: room.id, userId: user.id, tmdbId, liked })
        .onConflictDoUpdate({ target: [schema.swipes.roomId, schema.swipes.userId, schema.swipes.tmdbId], set: { liked } });
      await this.checkProgress(tx, room);
    });
    return this.view(roomId, user.id);
  }

  async ballot(code: string, user: UserRow, rankings: number[]): Promise<RoomState> {
    const { roomId } = await this.mutate(code, async (tx, room) => {
      await this.requireMember(tx, room, user.id);
      if (room.status === "done") throw conflict("Voting has closed.");
      if (room.status !== "voting") throw conflict("Voting hasn't started yet.");
      const candidates = room.candidates ?? (await this.poolIds(tx, room.id));
      const error = validateBallot(rankings, candidates, settingsOf(room).maxRanks);
      if (error) throw badRequest(error);
      await tx
        .insert(schema.ballots)
        .values({ roomId: room.id, userId: user.id, rankings })
        .onConflictDoUpdate({
          target: [schema.ballots.roomId, schema.ballots.userId],
          set: { rankings, submittedAt: new Date() },
        });
      await this.checkProgress(tx, room);
    });
    return this.view(roomId, user.id);
  }

  async advance(code: string, user: UserRow): Promise<RoomState> {
    const { roomId } = await this.mutate(code, async (tx, room) => {
      this.requireHost(room, user);
      if (room.status === "swiping") return this.finishSwiping(tx, room);
      if (room.status === "voting") return this.finishVoting(tx, room);
      throw conflict("There's nothing to skip right now.");
    });
    return this.view(roomId, user.id);
  }

  /** Removes the user's membership and their swipes/ballot. Hosts hand off to the next member. */
  async leave(code: string, user: UserRow): Promise<void> {
    const { roomId } = await this.mutate(code, async (tx, room) => {
      await this.requireMember(tx, room, user.id);
      await this.dropParticipation(tx, room.id, user.id);
      await tx
        .delete(schema.roomMembers)
        .where(and(eq(schema.roomMembers.roomId, room.id), eq(schema.roomMembers.userId, user.id)));
      if (room.hostId === user.id) {
        const [next] = await this.activeMembers(tx, room.id);
        if (next) await tx.update(schema.rooms).set({ hostId: next.userId }).where(eq(schema.rooms.id, room.id));
      }
      if (room.status !== "done") await this.checkProgress(tx, room);
    });
    this.hub.disconnect(roomId, user.id, 1000, "Left the room");
  }

  async kick(code: string, user: UserRow, targetId: string): Promise<RoomState> {
    const { roomId } = await this.mutate(code, async (tx, room) => {
      this.requireHost(room, user);
      if (targetId === user.id) throw badRequest("You can't remove yourself. Leave the room instead.");
      const target = await this.membership(tx, room.id, targetId);
      if (!target || target.kickedAt) throw notFound("That person isn't in the room.");
      await this.dropParticipation(tx, room.id, targetId);
      await tx
        .update(schema.roomMembers)
        .set({ kickedAt: new Date() })
        .where(and(eq(schema.roomMembers.roomId, room.id), eq(schema.roomMembers.userId, targetId)));
      if (room.status !== "done") await this.checkProgress(tx, room);
    });
    this.hub.sendTo(roomId, targetId, { type: "kicked" });
    this.hub.disconnect(roomId, targetId, WS_CLOSE.KICKED, "Removed by host");
    return this.view(roomId, user.id);
  }

  private async dropParticipation(tx: Tx, roomId: string, userId: string) {
    await tx.delete(schema.swipes).where(and(eq(schema.swipes.roomId, roomId), eq(schema.swipes.userId, userId)));
    await tx.delete(schema.ballots).where(and(eq(schema.ballots.roomId, roomId), eq(schema.ballots.userId, userId)));
  }

  async rematch(code: string, user: UserRow, carryOverPool: boolean): Promise<RoomState> {
    const { roomId: oldId, result: newId } = await this.mutate(code, async (tx, room) => {
      this.requireHost(room, user);
      if (room.status !== "done") throw conflict("Finish this round before starting a rematch.");
      if (room.nextRoomCode) return (await this.roomByCode(room.nextRoomCode, tx)).id;

      const members = await this.activeMembers(tx, room.id);
      let created: { id: string; code: string } | undefined;
      for (let attempt = 0; !created; attempt++) {
        // Savepoint so a code collision doesn't abort the outer transaction.
        try {
          created = await tx.transaction(async (sp) => {
            const [r] = await sp
              .insert(schema.rooms)
              .values({
                code: roomCode(),
                groupId: room.groupId,
                hostId: room.hostId,
                settings: { ...settingsOf(room), name: rematchName(settingsOf(room).name) },
              })
              .returning({ id: schema.rooms.id, code: schema.rooms.code });
            return r!;
          });
        } catch (err) {
          if (!isUniqueViolation(err) || attempt >= 5) throw err;
        }
      }
      await tx.insert(schema.roomMembers).values(members.map((m) => ({ roomId: created!.id, userId: m.userId, name: m.name })));
      if (carryOverPool) {
        const pool = await tx.select().from(schema.poolEntries).where(eq(schema.poolEntries.roomId, room.id));
        const keep = pool.filter((p) => p.tmdbId !== room.results?.winner);
        if (keep.length) {
          await tx
            .insert(schema.poolEntries)
            .values(keep.map((p) => ({ roomId: created!.id, tmdbId: p.tmdbId, addedBy: p.addedBy, addedAt: p.addedAt })));
        }
      }
      await tx.update(schema.rooms).set({ nextRoomCode: created.code }).where(eq(schema.rooms.id, room.id));
      return created.id;
    });
    const state = await this.view(newId, user.id);
    this.hub.broadcast(oldId, { type: "rematch", code: state.code });
    return state;
  }

  async suggestions(code: string, user: UserRow, q: SuggestionsQuery): Promise<MoviePage> {
    const { tmdb, db } = this.deps;
    const room = await this.roomByCode(code);
    await this.requireMember(db, room, user.id);
    const settings = settingsOf(room);
    const pool = await this.poolIds(db, room.id);
    const members = await this.activeMembers(db, room.id);
    const memberIds = members.map((m) => m.userId);

    let page: MoviePage;
    if (q.mode === "trending" || (q.mode === "for-room" && pool.length === 0)) {
      page = await tmdb.trending(q.page);
    } else if (q.mode === "for-room") {
      const seeds = pool.slice(-3).reverse();
      const lists = await Promise.all(seeds.map((id) => tmdb.similar(id, q.page).catch(() => null)));
      const merged: Movie[] = [];
      const seen = new Set<number>();
      const longest = Math.max(0, ...lists.map((l) => l?.movies.length ?? 0));
      for (let i = 0; i < longest; i++) {
        for (const l of lists) {
          const m = l?.movies[i];
          if (m && !seen.has(m.tmdbId)) {
            seen.add(m.tmdbId);
            merged.push(m);
          }
        }
      }
      page = { movies: merged, page: q.page, totalPages: Math.max(1, ...lists.map((l) => l?.totalPages ?? 1)) };
    } else {
      let providers: number[] | undefined;
      if (q.services) {
        const users = await db
          .select({ services: schema.users.services })
          .from(schema.users)
          .where(inArray(schema.users.id, memberIds));
        const sets = users.map((u) => new Set(u.services)).filter((s) => s.size > 0);
        providers =
          q.services === "any-member"
            ? [...new Set(sets.flatMap((s) => [...s]))]
            : [...(sets[0] ?? [])].filter((id) => sets.every((s) => s.has(id)));
        if (providers.length === 0) return { movies: [], page: 1, totalPages: 0 };
      }
      page = await tmdb.discover({
        genres: q.genres?.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0),
        maxRuntime: q.maxRuntime,
        providers,
        providerMode: q.services === "all-members" ? "all" : "any",
        region: settings.region,
        page: q.page,
      });
    }

    const exclude = new Set(pool);
    if (settings.hideWatched && memberIds.length) {
      const seen = await db
        .select({ id: schema.watched.tmdbId })
        .from(schema.watched)
        .where(inArray(schema.watched.userId, memberIds));
      for (const s of seen) exclude.add(s.id);
    }
    return { ...page, movies: page.movies.filter((m) => !exclude.has(m.tmdbId)) };
  }
}
