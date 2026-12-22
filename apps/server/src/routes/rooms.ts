import { Hono } from "hono";
import type { UpgradeWebSocket } from "hono/ws";
import {
  AddToPoolBody,
  BallotBody,
  ClientEventSchema,
  CreateRoomBody,
  JoinRoomBody,
  RematchBody,
  SuggestionsQuery,
  SwipeBody,
  TmdbIdSchema,
  UpdateSettingsBody,
  WS_CLOSE,
  type MovieListResponse,
  type RoomPreviewResponse,
  type RoomResponse,
  type WsTicketResponse,
} from "@pickflix/shared";
import { requireUser } from "../auth.js";
import type { AppEnv } from "../context.js";
import { body, parse, query } from "../lib/http.js";
import { RateLimiter } from "../lib/util.js";
import type { Connection } from "../rooms/hub.js";
import type { RoomService } from "../rooms/service.js";
import type { TicketStore } from "../rooms/tickets.js";

export function roomRoutes(rooms: RoomService, tickets: TicketStore, upgradeWebSocket: UpgradeWebSocket) {
  const r = new Hono<AppEnv>();
  const suggestLimit = new RateLimiter(60, 60_000);
  const hub = rooms.hub;
  const code = (c: { req: { param(k: string): string | undefined } }) => c.req.param("code") ?? "";

  r.post("/", async (c) => {
    const { settings } = await body(c, CreateRoomBody);
    return c.json<RoomResponse>({ room: await rooms.create(requireUser(c), settings) }, 201);
  });

  r.get("/:code/preview", async (c) => c.json<RoomPreviewResponse>({ room: await rooms.preview(code(c), c.get("user")) }));

  r.post("/:code/join", async (c) => {
    const { name } = await body(c, JoinRoomBody);
    return c.json<RoomResponse>({ room: await rooms.join(code(c), requireUser(c), name) });
  });

  r.get("/:code", async (c) => c.json<RoomResponse>({ room: await rooms.get(code(c), requireUser(c)) }));

  r.patch("/:code/settings", async (c) => {
    const patch = await body(c, UpdateSettingsBody);
    return c.json<RoomResponse>({ room: await rooms.updateSettings(code(c), requireUser(c), patch) });
  });

  r.post("/:code/pool", async (c) => {
    const { tmdbId } = await body(c, AddToPoolBody);
    return c.json<RoomResponse>({ room: await rooms.addToPool(code(c), requireUser(c), tmdbId) });
  });

  r.delete("/:code/pool/:tmdbId", async (c) => {
    const tmdbId = parse(TmdbIdSchema, c.req.param("tmdbId"));
    return c.json<RoomResponse>({ room: await rooms.removeFromPool(code(c), requireUser(c), tmdbId) });
  });

  r.post("/:code/start", async (c) => c.json<RoomResponse>({ room: await rooms.start(code(c), requireUser(c)) }));
  r.post("/:code/advance", async (c) => c.json<RoomResponse>({ room: await rooms.advance(code(c), requireUser(c)) }));

  r.post("/:code/swipes", async (c) => {
    const { tmdbId, liked } = await body(c, SwipeBody);
    return c.json<RoomResponse>({ room: await rooms.swipe(code(c), requireUser(c), tmdbId, liked) });
  });

  r.post("/:code/ballot", async (c) => {
    const { rankings } = await body(c, BallotBody);
    return c.json<RoomResponse>({ room: await rooms.ballot(code(c), requireUser(c), rankings) });
  });

  r.post("/:code/leave", async (c) => {
    await rooms.leave(code(c), requireUser(c));
    return c.json({ ok: true });
  });

  r.delete("/:code/members/:userId", async (c) =>
    c.json<RoomResponse>({ room: await rooms.kick(code(c), requireUser(c), c.req.param("userId")) }),
  );

  r.post("/:code/rematch", async (c) => {
    const { carryOverPool } = await body(c, RematchBody);
    return c.json<RoomResponse>({ room: await rooms.rematch(code(c), requireUser(c), carryOverPool ?? false) }, 201);
  });

  r.get("/:code/suggestions", async (c) => {
    const user = requireUser(c);
    suggestLimit.check(user.id);
    return c.json<MovieListResponse>(await rooms.suggestions(code(c), user, query(c, SuggestionsQuery)));
  });

  r.post("/:code/ws-ticket", async (c) => {
    const user = requireUser(c);
    const room = await rooms.get(code(c), user); // membership check
    return c.json<WsTicketResponse>({ ticket: tickets.issue(user.id, room.code) });
  });

  r.get(
    "/:code/ws",
    upgradeWebSocket(async (c) => {
      const roomCode = code(c).toUpperCase();
      const ticket = c.req.query("ticket");
      const userId = ticket ? tickets.redeem(ticket, roomCode) : (c.get("user")?.id ?? null);

      let roomId: string | null = null;
      let memberName = "";
      let reject: { code: number; reason: string } | null = null;
      try {
        const room = await rooms.roomByCode(roomCode);
        roomId = room.id;
        const m = userId ? await rooms.activeMembership(room.id, userId) : null;
        if (!userId) reject = { code: WS_CLOSE.UNAUTHENTICATED, reason: "Sign in first" };
        else if (!m) reject = { code: WS_CLOSE.NOT_MEMBER, reason: "Not a member of this room" };
        else memberName = m.name;
      } catch {
        reject = { code: WS_CLOSE.NOT_FOUND, reason: "No such room" };
      }

      let conn: Connection | null = null;
      const reactions = new RateLimiter(6, 3_000);
      return {
        onOpen(_evt, ws) {
          if (reject || !roomId || !userId) return ws.close(reject?.code ?? 1011, reject?.reason ?? "");
          conn = {
            userId,
            send: (event) => {
              if (ws.readyState === 1) ws.send(JSON.stringify(event));
            },
            close: (code, reason) => ws.close(code, reason),
          };
          hub.add(roomId, conn);
        },
        onMessage(evt, ws) {
          if (!conn || !roomId) return;
          let msg;
          try {
            msg = ClientEventSchema.parse(JSON.parse(String(evt.data)));
          } catch {
            return conn.send({ type: "error", message: "Unrecognised message" });
          }
          if (msg.type === "ping") return conn.send({ type: "pong" });
          try {
            reactions.check(conn.userId);
          } catch {
            return; // silently drop reaction spam
          }
          hub.broadcast(roomId, { type: "reaction", userId: conn.userId, name: memberName, emoji: msg.emoji });
          void ws;
        },
        onClose() {
          if (conn && roomId) hub.remove(roomId, conn);
        },
      };
    }),
  );

  return r;
}
