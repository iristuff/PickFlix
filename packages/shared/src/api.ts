/**
 * HTTP API contract. Every route lives under /api, speaks JSON, and
 * authenticates with the httpOnly `pf_session` cookie (set by
 * POST /api/auth/guest or the magic-link flow). Fetch with
 * `credentials: "include"`.
 *
 * Errors always look like ApiErrorBody with a matching HTTP status.
 * See docs/API.md for the human-readable version.
 */
import { z } from "zod";
import {
  DisplayNameSchema,
  RegionSchema,
  RoomSettingsPatchSchema,
  TmdbIdSchema,
  type Genre,
  type HistoryEntry,
  type Me,
  type Movie,
  type MovieDetails,
  type Provider,
  type RoomPreview,
  type RoomState,
  type Stats,
  type WatchedMovie,
} from "./domain.js";

export type ApiErrorCode =
  | "bad_request"
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "gone"
  | "rate_limited"
  | "upstream"
  | "internal";

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    /** Zod field errors for bad_request, keyed by field path. */
    fields?: Record<string, string>;
  };
}

/* ---------------------------- Auth / me ---------------------------- */

export const GuestSignInBody = z.object({ name: DisplayNameSchema });
export type GuestSignInBody = z.infer<typeof GuestSignInBody>;

export const EmailSignInBody = z.object({ email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")) });
export type EmailSignInBody = z.infer<typeof EmailSignInBody>;
export interface EmailSignInResponse {
  ok: true;
  /** Only in development (no mailer configured): the link to click. */
  devLink?: string;
}

export const UpdateMeBody = z
  .object({
    name: DisplayNameSchema,
    region: RegionSchema,
    services: z.array(z.number().int().positive()).max(50),
  })
  .partial();
export type UpdateMeBody = z.infer<typeof UpdateMeBody>;

export interface MeResponse {
  user: Me;
  /** Whether this server can finish an email magic-link sign-in (a mailer is set up, or dev links are shown). */
  emailSignIn: boolean;
}

/* ------------------------------ Rooms ------------------------------ */

export const CreateRoomBody = z.object({
  settings: RoomSettingsPatchSchema.optional(),
});
export type CreateRoomBody = z.infer<typeof CreateRoomBody>;

export const JoinRoomBody = z.object({
  /** Optional per-room display name; defaults to the user's name. */
  name: DisplayNameSchema.optional(),
});
export type JoinRoomBody = z.infer<typeof JoinRoomBody>;

export const UpdateSettingsBody = RoomSettingsPatchSchema;
export type UpdateSettingsBody = z.infer<typeof UpdateSettingsBody>;

export const AddToPoolBody = z.object({ tmdbId: TmdbIdSchema });
export type AddToPoolBody = z.infer<typeof AddToPoolBody>;

export const SwipeBody = z.object({ tmdbId: TmdbIdSchema, liked: z.boolean() });
export type SwipeBody = z.infer<typeof SwipeBody>;

export const BallotBody = z.object({
  /** tmdbIds, best first. Unique, all must be candidates, length 1..maxRanks. */
  rankings: z.array(TmdbIdSchema).min(1).max(5),
});
export type BallotBody = z.infer<typeof BallotBody>;

export const RematchBody = z.object({
  /** Carry over every pool movie except the winner into the new room. */
  carryOverPool: z.boolean().optional(),
});
export type RematchBody = z.infer<typeof RematchBody>;

export interface RoomResponse {
  room: RoomState;
}
/**
 * Short-lived (60 s), single-use ticket for opening the room WebSocket
 * from another origin (cookies aren't sent cross-site). Connect to
 * `${wsOrigin}/api/rooms/${code}/ws?ticket=${ticket}`.
 */
export interface WsTicketResponse {
  ticket: string;
}
export interface RoomPreviewResponse {
  room: RoomPreview;
}

export const SuggestionsQuery = z.object({
  /**
   * trending  – what's popular this week
   * for-room  – "more like" what's already in the pool (falls back to trending)
   * discover  – filtered by the fields below
   */
  mode: z.enum(["trending", "for-room", "discover"]).default("for-room"),
  genres: z.string().optional(), // comma-separated TMDB genre ids
  maxRuntime: z.coerce.number().int().positive().optional(),
  /** Only movies streaming on: anyone's services / every member's services. */
  services: z.enum(["any-member", "all-members"]).optional(),
  page: z.coerce.number().int().min(1).max(20).default(1),
});
export type SuggestionsQuery = z.infer<typeof SuggestionsQuery>;

/* ------------------------------ Movies ----------------------------- */

export const SearchQuery = z.object({
  q: z.string().trim().min(1).max(100),
  page: z.coerce.number().int().min(1).max(20).default(1),
});

export const DiscoverQuery = z.object({
  genres: z.string().optional(),
  maxRuntime: z.coerce.number().int().positive().optional(),
  providers: z.string().optional(), // comma-separated provider ids (OR)
  region: RegionSchema.optional(),
  sort: z.enum(["popular", "top-rated", "newest"]).default("popular"),
  page: z.coerce.number().int().min(1).max(20).default(1),
});

export interface MovieListResponse {
  movies: Movie[];
  page: number;
  totalPages: number;
}
export interface MovieDetailsResponse {
  movie: MovieDetails;
}
export interface GenresResponse {
  genres: Genre[];
}
export interface ProvidersResponse {
  providers: Provider[];
}

/* ------------------------- History & stats ------------------------- */

export interface HistoryResponse {
  rooms: HistoryEntry[];
}
export interface StatsResponse {
  stats: Stats;
}
export interface WatchedResponse {
  movies: WatchedMovie[];
}
