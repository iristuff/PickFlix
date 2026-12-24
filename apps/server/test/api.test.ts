import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { WS_CLOSE, type RoomState } from "@pickflix/shared";
import { schema } from "../src/db/client.js";
import { Client, isState, startTestServer } from "./harness.js";

let t: Awaited<ReturnType<typeof startTestServer>>;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(async () => {
  await t?.stop();
});
beforeEach(async () => {
  await t.reset();
});

const guest = (name: string) => Client.guest(t.base, name);

/** Host + members in a lobby with movies 1..n pooled. */
async function lobby(names: string[], pool: number[] = [1, 2, 3], settings: object = {}) {
  const [host, ...rest] = await Promise.all(names.map(guest));
  const created = await host!.post("/rooms", { settings });
  expect(created.status).toBe(201);
  const code: string = created.data.room.code;
  for (const m of rest) expect((await m.post(`/rooms/${code}/join`)).status).toBe(200);
  for (const id of pool) expect((await host!.post(`/rooms/${code}/pool`, { tmdbId: id })).status).toBe(200);
  return { code, host: host!, members: rest, all: [host!, ...rest] };
}

describe("identity", () => {
  it("creates guests, reads /me, rejects anonymous calls", async () => {
    const anon = new Client(t.base);
    expect((await anon.get("/me")).status).toBe(401);
    const maya = await guest("Maya");
    const first = (await maya.get("/me")).data;
    expect(first.user).toMatchObject({ name: "Maya", isGuest: true, region: "US" });
    // Outside production the upgrade always works (dev shows the link), so it is offered.
    expect(first.emailSignIn).toBe(true);
    const p = await maya.patch("/me", { region: "gb", services: [8, 8, 9] });
    expect(p.data.user).toMatchObject({ region: "GB", services: [8, 9] });
    expect((await anon.post("/rooms", {})).status).toBe(401);
  });

  it("validates names and requires JSON bodies", async () => {
    const anon = new Client(t.base);
    expect((await anon.post("/auth/guest", { name: "  " })).status).toBe(400);
    const res = await fetch(`${t.base}/api/auth/guest`, { method: "POST", body: '{"name":"x"}', headers: { "content-type": "text/plain" } });
    expect(res.status).toBe(400);
  });

  it("upgrades a guest with a magic link, then merges a second guest into that account", async () => {
    const maya = await guest("Maya");
    const { code } = await (async () => {
      const r = await maya.post("/rooms", {});
      return r.data.room;
    })();
    const sent = await maya.post("/auth/email", { email: "Maya@Example.com" });
    expect(sent.data.devLink).toContain("/api/auth/verify?token=");
    const token = new URL(t.mailer.links[0]!.link).searchParams.get("token")!;
    const v = await maya.get(`/auth/verify?token=${token}`);
    expect(v.status).toBe(302);
    expect(v.headers.get("location")).toBe("http://app.test/?signedIn=1");
    expect((await maya.get("/me")).data.user).toMatchObject({ email: "maya@example.com", isGuest: false });
    // Reusing a link fails.
    expect((await maya.get(`/auth/verify?token=${token}`)).headers.get("location")).toContain("authError=expired");

    // Same person on another device as a guest: their room merges into the account.
    const phone = await guest("Maya phone");
    const r2 = (await phone.post("/rooms", {})).data.room.code;
    await phone.post("/auth/email", { email: "maya@example.com" });
    const token2 = new URL(t.mailer.links[1]!.link).searchParams.get("token")!;
    await phone.get(`/auth/verify?token=${token2}`);
    const me = (await phone.get("/me")).data.user;
    expect(me.email).toBe("maya@example.com");
    expect((await phone.get(`/rooms/${r2}`)).status).toBe(200);
    expect((await phone.get(`/rooms/${code}`)).status).toBe(200);
  });
});

describe("rooms", () => {
  it("gives new rooms a host-personalised name, renamable any time", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam"]);
    const room = await host.room(code);
    expect(room.settings.name).toContain("Maya");
    expect((await members[0]!.patch(`/rooms/${code}/settings`, { name: "Nope" })).status).toBe(403);
    await host.post(`/rooms/${code}/start`);
    const renamed = await host.patch(`/rooms/${code}/settings`, { name: "Couch Squad" });
    expect(renamed.data.room.settings.name).toBe("Couch Squad");
    expect((await host.patch(`/rooms/${code}/settings`, { maxRanks: 2 })).status).toBe(409);
  });

  it("runs a full ranked-points round and only the host can drive it", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam", "Jo"]);
    const [sam, jo] = members as [Client, Client];
    expect((await sam.post(`/rooms/${code}/start`)).status).toBe(403);
    expect((await host.post(`/rooms/${code}/start`)).data.room.status).toBe("voting");

    expect((await sam.post(`/rooms/${code}/ballot`, { rankings: [9] })).status).toBe(400);
    expect((await sam.post(`/rooms/${code}/ballot`, { rankings: [1, 1] })).status).toBe(400);
    await host.post(`/rooms/${code}/ballot`, { rankings: [1, 2, 3] });
    await sam.post(`/rooms/${code}/ballot`, { rankings: [3, 1] }); // changed below
    const changed = await sam.post(`/rooms/${code}/ballot`, { rankings: [2, 1, 3] });
    expect(changed.data.room.me.ballot).toEqual([2, 1, 3]);
    expect(changed.data.room.members.filter((m: { hasVoted: boolean }) => m.hasVoted)).toHaveLength(2);
    expect(changed.data.room.status).toBe("voting");

    const last = await jo.post(`/rooms/${code}/ballot`, { rankings: [1, 3, 2] });
    const room: RoomState = last.data.room;
    expect(room.status).toBe("done");
    expect(room.results).toMatchObject({ method: "borda", winner: 1, ballotsCast: 3, tieBreak: null });
    expect(room.results!.standings.map((s) => [s.tmdbId, s.points])).toEqual([[1, 8], [2, 6], [3, 4]]);
    // No other member's ballot leaks into state.
    expect(JSON.stringify(room)).not.toContain('"rankings"');
    expect((await jo.post(`/rooms/${code}/ballot`, { rankings: [1] })).status).toBe(409);
  });

  it("supports instant runoff", async () => {
    const { code, host, members } = await lobby(["A", "B", "C", "D", "E"], [1, 2, 3], { votingMethod: "runoff" });
    await host.post(`/rooms/${code}/start`);
    const ballots = [[1, 3], [1, 3], [2, 1], [2, 1], [3, 2]];
    let room!: RoomState;
    for (const [i, c] of [host, ...members].entries()) room = (await c.post(`/rooms/${code}/ballot`, { rankings: ballots[i] })).data.room;
    expect(room.results).toMatchObject({ method: "runoff", winner: 2 });
    expect(room.results!.rounds![0]!.eliminated).toBe(3);
  });

  it("enforces join rules: unique names, lobby-only, rejoin, kicks", async () => {
    const { code, host } = await lobby(["Maya"], [1, 2]);
    const dup = await guest("maya");
    expect((await dup.post(`/rooms/${code}/join`)).status).toBe(409);
    expect((await dup.post(`/rooms/${code}/join`, { name: "Maya 2" })).status).toBe(200);
    const sam = await guest("Sam");
    await sam.post(`/rooms/${code}/join`);

    const kicked = await host.del(`/rooms/${code}/members/${(await sam.get("/me")).data.user.id}`);
    expect(kicked.data.room.members.map((m: { name: string }) => m.name)).toEqual(["Maya", "Maya 2"]);
    expect((await sam.post(`/rooms/${code}/join`)).status).toBe(403);
    expect((await sam.get(`/rooms/${code}`)).status).toBe(403);

    await host.post(`/rooms/${code}/start`);
    const late = await guest("Late");
    expect((await late.post(`/rooms/${code}/join`)).status).toBe(410);
    expect((await dup.post(`/rooms/${code}/join`)).status).toBe(200); // existing member rejoins fine
    expect((await late.get(`/rooms/${code}/preview`)).data.room).toMatchObject({ canJoin: false, hostName: "Maya" });
    expect((await new Client(t.base).get(`/rooms/NOPE00/preview`)).status).toBe(404);
  });

  it("guards the pool: duplicates, pick limits, who can remove", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam"], [1], { maxPicksPerMember: 2 });
    const sam = members[0]!;
    expect((await sam.post(`/rooms/${code}/pool`, { tmdbId: 1 })).status).toBe(409);
    await sam.post(`/rooms/${code}/pool`, { tmdbId: 2 });
    await sam.post(`/rooms/${code}/pool`, { tmdbId: 3 });
    expect((await sam.post(`/rooms/${code}/pool`, { tmdbId: 4 })).status).toBe(403);
    expect((await sam.del(`/rooms/${code}/pool/1`)).status).toBe(403);
    expect((await host.del(`/rooms/${code}/pool/2`)).status).toBe(200);
    const room = await sam.room(code);
    expect(room.pool.map((p) => p.movie.tmdbId)).toEqual([1, 3]);
    expect(room.pool[0]!.streamingOn.map((s) => s.name)).toEqual(["Netflix"]);
  });

  it("shortlists with a swipe round, then votes on the shortlist", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam"], [1, 2, 3, 4, 5], { swipeRound: true, shortlistSize: 2 });
    const sam = members[0]!;
    expect((await host.post(`/rooms/${code}/start`)).data.room.status).toBe("swiping");
    const likes: Record<number, [boolean, boolean]> = { 1: [true, true], 2: [false, false], 3: [true, false], 4: [true, true], 5: [false, false] };
    let room!: RoomState;
    for (const [id, [a, b]] of Object.entries(likes)) {
      await host.post(`/rooms/${code}/swipes`, { tmdbId: Number(id), liked: a });
      room = (await sam.post(`/rooms/${code}/swipes`, { tmdbId: Number(id), liked: b })).data.room;
    }
    expect(room.status).toBe("voting");
    expect(room.candidates).toEqual([4, 1]); // both 100%; Delta rated higher
    expect((await sam.post(`/rooms/${code}/ballot`, { rankings: [3] })).status).toBe(400);
    await host.post(`/rooms/${code}/ballot`, { rankings: [1] });
    const done = (await host.post(`/rooms/${code}/advance`)).data.room as RoomState;
    expect(done.status).toBe("done");
    expect(done.results!.swipes!.find((s) => s.tmdbId === 3)).toEqual({ tmdbId: 3, likes: 1, swipes: 2 });
  });

  it("closes voting when the timer runs out, extending it if nobody voted", async () => {
    const { code, host } = await lobby(["Maya", "Sam"], [1, 2], { voteTimerSec: 60 });
    const started = (await host.post(`/rooms/${code}/start`)).data.room as RoomState;
    expect(Date.parse(started.phaseEndsAt!)).toBeGreaterThan(Date.now() + 50_000);
    const expire = () => t.db.update(schema.rooms).set({ phaseEndsAt: new Date(Date.now() - 1000) }).where(eq(schema.rooms.code, code));
    const roomId = (await t.rooms.roomByCode(code)).id;

    await expire();
    await t.rooms.onDeadline(roomId);
    let room = await host.room(code);
    expect(room.status).toBe("voting");
    expect(Date.parse(room.phaseEndsAt!)).toBeGreaterThan(Date.now() + 50_000);

    await host.post(`/rooms/${code}/ballot`, { rankings: [2] });
    await expire();
    await t.rooms.onDeadline(roomId);
    room = await host.room(code);
    expect(room.status).toBe("done");
    expect(room.results!.winner).toBe(2);
  });

  it("hands hosting to the next member when the host leaves", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam", "Jo"], [1, 2]);
    await host.post(`/rooms/${code}/leave`);
    const room = await members[0]!.room(code);
    expect(room.members.find((m) => m.isHost)!.name).toBe("Sam");
    expect((await members[0]!.post(`/rooms/${code}/start`)).status).toBe(200);
  });

  it("rematches with the same crew, a numbered name and optional carry-over", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam"], [1, 2, 3]);
    await host.post(`/rooms/${code}/start`);
    await host.post(`/rooms/${code}/ballot`, { rankings: [1] });
    const old = (await members[0]!.post(`/rooms/${code}/ballot`, { rankings: [1] })).data.room as RoomState;
    const next = (await host.post(`/rooms/${code}/rematch`, { carryOverPool: true })).data.room as RoomState;
    expect(next.code).not.toBe(code);
    expect(next.groupId).toBe(old.groupId);
    expect(next.settings.name).toBe(`${old.settings.name}, Round 2`);
    expect(next.members.map((m) => m.name)).toEqual(["Maya", "Sam"]);
    expect(next.pool.map((p) => p.movie.tmdbId)).toEqual([2, 3]);
    expect((await members[0]!.room(code)).nextRoomCode).toBe(next.code);
    // Idempotent.
    expect((await host.post(`/rooms/${code}/rematch`, {})).data.room.code).toBe(next.code);

    const group = await members[0]!.get(`/groups/${old.groupId}/history`);
    expect(group.data.rooms).toHaveLength(1);
    expect((await (await guest("Stranger")).get(`/groups/${old.groupId}/history`)).status).toBe(404);
  });
});

describe("suggestions, watched, history", () => {
  it("filters out pooled and watched movies, and resolves shared services", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam"], [1]);
    await members[0]!.put("/me/watched/2");
    const s = await host.get(`/rooms/${code}/suggestions?mode=for-room`);
    expect(s.data.movies.map((m: { tmdbId: number }) => m.tmdbId)).toEqual([3, 4, 5]);

    expect((await host.get(`/rooms/${code}/suggestions?mode=discover&services=all-members`)).data.movies).toEqual([]);
    await host.patch("/me", { services: [8, 9] });
    await members[0]!.patch("/me", { services: [9, 337] });
    await host.get(`/rooms/${code}/suggestions?mode=discover&services=all-members&genres=18`);
    expect(t.tmdb.discoverCalls.at(-1)).toMatchObject({ providers: [9], providerMode: "all", genres: [18] });

    const room = await host.room(code);
    expect(room.pool[0]!.watchedBy).toEqual([]);
    await host.put("/me/watched/1");
    expect((await host.room(code)).pool[0]!.watchedBy).toHaveLength(1);
    expect((await host.get("/me/watched")).data.movies.map((m: { title: string }) => m.title)).toEqual(["Alpha"]);
  });

  it("builds history and stats", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam"], [1, 2]);
    await members[0]!.post(`/rooms/${code}/pool`, { tmdbId: 4 });
    await host.post(`/rooms/${code}/start`);
    await host.post(`/rooms/${code}/ballot`, { rankings: [4] });
    await members[0]!.post(`/rooms/${code}/ballot`, { rankings: [4] });
    await members[0]!.put("/me/watched/4");
    const h = (await members[0]!.get("/me/history")).data.rooms;
    expect(h[0]).toMatchObject({ code, pickedByMe: true, watched: true, memberNames: ["Maya", "Sam"] });
    expect(h[0].winner.title).toBe("Delta");
    const stats = (await members[0]!.get("/me/stats")).data.stats;
    expect(stats).toMatchObject({ roomsPlayed: 1, picksThatWon: 1, winnersWatched: 1, crew: [{ name: "Maya", count: 1 }] });
    expect(stats.topGenres.map((g: { name: string }) => g.name)).toEqual(["Drama", "Romance"]);
  });
});

describe("realtime", () => {
  it("pushes state, presence and reactions; tickets are single-use", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam"], [1, 2]);
    const sam = members[0]!;
    const a = await host.connect(code);
    await a.waitFor(isState());
    const b = await sam.connect(code, "ticket");
    await b.waitFor(isState());
    await a.waitFor(isState((r) => r.members.every((m) => m.online)));

    await host.post(`/rooms/${code}/pool`, { tmdbId: 3 });
    const s = await b.waitFor(isState((r) => r.pool.length === 3));
    expect(s.room.me.userId).toBe((await sam.get("/me")).data.user.id);

    b.ws.send(JSON.stringify({ type: "react", emoji: "🍿" }));
    const reaction = await a.waitFor((e): e is Extract<typeof e, { type: "reaction" }> => e.type === "reaction");
    expect(reaction).toMatchObject({ name: "Sam", emoji: "🍿" });

    b.ws.close();
    await a.waitFor(isState((r) => r.members.some((m) => m.name === "Sam" && !m.online)));

    // Reused ticket / non-member / unknown room are rejected with close codes.
    const ticket = (await sam.post(`/rooms/${code}/ws-ticket`)).data.ticket;
    const wsUrl = `${t.base.replace("http", "ws")}/api/rooms/${code}/ws?ticket=${ticket}`;
    const { default: WebSocket } = await import("ws");
    const first = new WebSocket(wsUrl);
    await new Promise((r) => first.once("open", r));
    const second = new WebSocket(wsUrl);
    expect(await new Promise((r) => second.once("close", r))).toBe(WS_CLOSE.UNAUTHENTICATED);
    first.close();

    const stranger = await guest("Stranger");
    expect((await (await stranger.connect(code)).closed).code).toBe(WS_CLOSE.NOT_MEMBER);
    expect((await stranger.post(`/rooms/${code}/ws-ticket`)).status).toBe(403);
    expect((await (await stranger.connect("ZZZZZZ")).closed).code).toBe(WS_CLOSE.NOT_FOUND);
    a.ws.close();
  });

  it("tells kicked members and sends everyone to the rematch", async () => {
    const { code, host, members } = await lobby(["Maya", "Sam", "Jo"], [1, 2]);
    const [sam, jo] = members as [Client, Client];
    const s = await sam.connect(code);
    const j = await jo.connect(code);
    await s.waitFor(isState());
    await host.del(`/rooms/${code}/members/${(await sam.get("/me")).data.user.id}`);
    await s.waitFor((e): e is { type: "kicked" } => e.type === "kicked");
    expect((await s.closed).code).toBe(WS_CLOSE.KICKED);

    await host.post(`/rooms/${code}/start`);
    await host.post(`/rooms/${code}/ballot`, { rankings: [1] });
    await jo.post(`/rooms/${code}/ballot`, { rankings: [2, 1] });
    await j.waitFor(isState((r) => r.status === "done"));
    const next = (await host.post(`/rooms/${code}/rematch`, {})).data.room.code;
    const ev = await j.waitFor((e): e is { type: "rematch"; code: string } => e.type === "rematch");
    expect(ev.code).toBe(next);
    expect((await jo.get(`/rooms/${next}`)).status).toBe(200);
    j.ws.close();
  });
});
