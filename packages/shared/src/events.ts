/**
 * Realtime protocol for a room.
 *
 * Connect: new WebSocket(`${wsOrigin}/api/rooms/${code}/ws`)
 * The pf_session cookie authenticates; you must already be a member
 * (POST /api/rooms/:code/join first). The server sends a `state`
 * message immediately and after every change, so clients can simply
 * render the latest snapshot. Mutations go through the HTTP API.
 */
import { z } from "zod";
import { REACTION_EMOJIS, type RoomState } from "./domain.js";

export type ServerEvent =
  /** Full room snapshot (personalised `me`). Replace local state with it. */
  | { type: "state"; room: RoomState }
  /** Someone sent an emoji reaction. Ephemeral: show and forget. */
  | { type: "reaction"; userId: string; name: string; emoji: string }
  /** The host started a rematch; you're already a member of `code`. */
  | { type: "rematch"; code: string }
  /** The host removed you from the room. The socket closes after this. */
  | { type: "kicked" }
  | { type: "pong" }
  | { type: "error"; message: string };

export const ClientEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("react"), emoji: z.enum(REACTION_EMOJIS) }),
  /** Optional keep-alive; the server answers with pong. */
  z.object({ type: z.literal("ping") }),
]);
export type ClientEvent = z.infer<typeof ClientEventSchema>;

/** WebSocket close codes the server uses. */
export const WS_CLOSE = {
  NOT_MEMBER: 4003,
  NOT_FOUND: 4004,
  UNAUTHENTICATED: 4001,
  KICKED: 4009,
} as const;
