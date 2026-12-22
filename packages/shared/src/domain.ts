import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

/** Room codes avoid look-alike characters (I/L/1, O/0). */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;

export const REACTION_EMOJIS = ["🍿", "🔥", "😂", "😱", "👀", "💀", "❤️", "👎"] as const;

/* ------------------------------------------------------------------ */
/* Primitive schemas                                                   */
/* ------------------------------------------------------------------ */

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE_LENGTH, "Room codes are 6 characters")
  .regex(/^[A-Z0-9]+$/, "Room codes are letters and numbers only");

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(1, "Pick a name")
  .max(24, "Keep it under 24 characters")
  .regex(/^[^<>]+$/, "Names can't contain < or >");

/** ISO 3166-1 country code used for watch-provider availability. */
export const RegionSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Use a 2-letter country code");

export const TmdbIdSchema = z.coerce.number().int().positive();

export const RoomStatusSchema = z.enum(["lobby", "swiping", "voting", "done"]);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

/**
 * borda  – ranked points (top of a 3-rank ballot = 3 pts, then 2, then 1).
 * runoff – instant-runoff: lowest first-choice movie is eliminated each round
 *          until one has a majority.
 */
export const VotingMethodSchema = z.enum(["borda", "runoff"]);
export type VotingMethod = z.infer<typeof VotingMethodSchema>;

export const RoomNameSchema = z.string().trim().min(1, "Give the room a name").max(60, "Keep it under 60 characters");

const roomSettingsShape = {
  /** Fun display name, e.g. "Maya's Friday Showdown". The code is still how people join. */
  name: RoomNameSchema,
  /** Run a yes/no swipe round to shortlist the pool before ranked voting. */
  swipeRound: z.boolean(),
  /** How many movies survive the swipe round. */
  shortlistSize: z.number().int().min(2).max(12),
  votingMethod: VotingMethodSchema,
  /** How many movies each voter ranks. */
  maxRanks: z.number().int().min(1).max(5),
  /** Optional countdown for the voting phase, in seconds. null = no timer. */
  voteTimerSec: z.number().int().min(30).max(1800).nullable(),
  /** Optional countdown for the swipe phase, in seconds. null = no timer. */
  swipeTimerSec: z.number().int().min(30).max(1800).nullable(),
  /** Max movies each member may add to the pool. null = unlimited. */
  maxPicksPerMember: z.number().int().min(1).max(20).nullable(),
  /** Region used for "where to stream". */
  region: RegionSchema,
  /** Hide movies any member has marked as watched from suggestions. */
  hideWatched: z.boolean(),
};

export const RoomSettingsSchema = z.object(roomSettingsShape);
export type RoomSettings = z.infer<typeof RoomSettingsSchema>;
/** Any subset of settings (no defaults applied; merge onto existing settings). */
export const RoomSettingsPatchSchema = z.object(roomSettingsShape).partial();
export type RoomSettingsPatch = z.infer<typeof RoomSettingsPatchSchema>;

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  name: "Movie Time",
  swipeRound: false,
  shortlistSize: 6,
  votingMethod: "borda",
  maxRanks: 3,
  voteTimerSec: null,
  swipeTimerSec: null,
  maxPicksPerMember: null,
  region: "US",
  hideWatched: true,
};

/* ------------------------------------------------------------------ */
/* Movies                                                              */
/* ------------------------------------------------------------------ */

export interface Provider {
  id: number;
  name: string;
  /** TMDB image path, e.g. "/abc.jpg". Build URLs with tmdbImage(). */
  logoPath: string | null;
}

export interface WatchProviders {
  region: string;
  /** JustWatch page on TMDB for this movie+region (attribution required). */
  link: string | null;
  flatrate: Provider[];
  free: Provider[];
  rent: Provider[];
  buy: Provider[];
}

export interface Movie {
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  overview: string;
  /** TMDB vote average, 0–10. */
  rating: number;
  voteCount: number;
  /** Minutes. null when TMDB doesn't know (or only known after details fetch). */
  runtime: number | null;
  genres: string[];
}

export interface Trailer {
  /** YouTube video key. Build URLs with youtubeEmbedUrl()/youtubeWatchUrl(). */
  key: string;
  name: string;
}

export interface CastMember {
  name: string;
  character: string;
  profilePath: string | null;
}

export interface MovieDetails extends Movie {
  tagline: string | null;
  trailer: Trailer | null;
  director: string | null;
  cast: CastMember[];
  providers: WatchProviders | null;
}

export interface Genre {
  id: number;
  name: string;
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

export interface Me {
  id: string;
  name: string;
  email: string | null;
  /** True until the user attaches an email (magic link). */
  isGuest: boolean;
  region: string;
  /** TMDB provider ids of the streaming services this user has. */
  services: number[];
}

/* ------------------------------------------------------------------ */
/* Rooms                                                               */
/* ------------------------------------------------------------------ */

export interface Member {
  userId: string;
  name: string;
  isHost: boolean;
  /** Has a live WebSocket connection to the room right now. */
  online: boolean;
  joinedAt: string;
  /** Finished swiping every movie in the pool (swiping phase). */
  doneSwiping: boolean;
  /** Has a ballot in (voting phase). */
  hasVoted: boolean;
}

export interface PoolEntry {
  movie: Movie;
  addedBy: string; // userId
  addedAt: string;
  /** Subscription services carrying it in the room's region (flatrate only). */
  streamingOn: Provider[];
  /** Member userIds who have marked this movie as watched. */
  watchedBy: string[];
}

export interface BordaStanding {
  tmdbId: number;
  position: number; // 1-based, ties broken
  points: number;
  /** rankCounts[0] = # of 1st-place rankings, [1] = 2nd, … */
  rankCounts: number[];
}

export interface RunoffRound {
  /** First-choice tally among remaining movies this round. */
  tally: { tmdbId: number; votes: number }[];
  /** Movie knocked out at the end of this round, null on the final round. */
  eliminated: number | null;
  /** Ballots with no remaining choices. */
  exhausted: number;
}

export interface SwipeTally {
  tmdbId: number;
  likes: number;
  swipes: number;
}

export type TieBreak =
  | null
  | "borda-points"
  | "first-choices"
  | "rank-counts"
  | "tmdb-rating"
  | "coin-flip";

export interface RoomResults {
  method: VotingMethod;
  winner: number; // tmdbId
  ballotsCast: number;
  /** Set when the top two were level on the primary measure. */
  tieBreak: TieBreak;
  /** Always present, regardless of method: final ordering of every candidate. */
  standings: BordaStanding[];
  /** Present when method === "runoff". */
  rounds: RunoffRound[] | null;
  /** Present when a swipe round happened. */
  swipes: SwipeTally[] | null;
  finishedAt: string;
}

export interface RoomState {
  code: string;
  status: RoomStatus;
  hostId: string;
  /** Rooms created via rematch share a groupId with the original. */
  groupId: string;
  settings: RoomSettings;
  createdAt: string;
  members: Member[];
  pool: PoolEntry[];
  /** tmdbIds on the ballot. Whole pool unless a swipe round produced a shortlist. */
  candidates: number[];
  /** When the current phase's timer runs out (ISO), or null. */
  phaseEndsAt: string | null;
  results: RoomResults | null;
  /** Set once the host starts a rematch. */
  nextRoomCode: string | null;
  /** Per-viewer data (each WebSocket connection gets its own). */
  me: {
    userId: string;
    isHost: boolean;
    /** tmdbId -> liked, for movies this viewer has swiped. */
    swipes: Record<string, boolean>;
    /** This viewer's ranking (tmdbIds, best first), or null. */
    ballot: number[] | null;
  };
}

/** Public, pre-join peek at a room (no auth needed). */
export interface RoomPreview {
  code: string;
  hostName: string;
  status: RoomStatus;
  memberCount: number;
  /** False once the room has left the lobby (unless the viewer is already a member). */
  canJoin: boolean;
  isMember: boolean;
}

/* ------------------------------------------------------------------ */
/* History & stats                                                     */
/* ------------------------------------------------------------------ */

export interface HistoryEntry {
  code: string;
  /** The room's fun name at the time it finished. */
  name: string;
  groupId: string;
  finishedAt: string;
  winner: Movie | null;
  memberNames: string[];
  /** The viewer added the winning movie. */
  pickedByMe: boolean;
  /** The viewer has marked the winner as watched. */
  watched: boolean;
}

export interface Stats {
  roomsPlayed: number;
  /** Rooms where the winning movie was one the viewer added. */
  picksThatWon: number;
  winnersWatched: number;
  topGenres: { name: string; count: number }[];
  /** People the viewer has picked with most often. */
  crew: { name: string; count: number }[];
}

export interface WatchedMovie extends Movie {
  watchedAt: string;
}
