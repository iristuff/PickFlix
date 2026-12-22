import type {
  AddToPoolBody,
  ApiErrorBody,
  ApiErrorCode,
  BallotBody,
  CreateRoomBody,
  EmailSignInBody,
  EmailSignInResponse,
  GenresResponse,
  GuestSignInBody,
  HistoryResponse,
  JoinRoomBody,
  MeResponse,
  MovieDetailsResponse,
  MovieListResponse,
  ProvidersResponse,
  RematchBody,
  RoomPreviewResponse,
  RoomResponse,
  StatsResponse,
  SuggestionsQuery,
  SwipeBody,
  UpdateMeBody,
  UpdateSettingsBody,
  WatchedResponse,
  WsTicketResponse,
} from "@pickflix/shared";
import { wake } from "./wake";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | "network";
  readonly fields?: Record<string, string>;
  constructor(status: number, code: ApiErrorCode | "network", message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function errorMessage(err: unknown, fallback = "Something went sideways. Try again?"): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

type Query = Record<string, string | number | boolean | undefined | null>;

function qs(query?: Query): string {
  if (!query) return "";
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

async function request<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
  const done = wake.track();
  let res: Response;
  try {
    res = await fetch(`/api${path}${qs(query)}`, {
      method,
      credentials: "include",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "network", "Can't reach PickFlix right now. Check your connection.");
  } finally {
    done();
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON (e.g. a proxy error page) */
  }
  if (!res.ok) {
    const e = (data as ApiErrorBody | null)?.error;
    if (e) throw new ApiError(res.status, e.code, e.message, e.fields);
    // Render's free tier answers 502/503 while it boots.
    if (res.status === 502 || res.status === 503 || res.status === 504)
      throw new ApiError(res.status, "upstream", "The projector is still warming up. Give it a few seconds.");
    throw new ApiError(res.status, "internal", "Something went sideways. Try again?");
  }
  return data as T;
}

const enc = encodeURIComponent;

export const api = {
  me: () => request<MeResponse>("GET", "/me"),
  guest: (body: GuestSignInBody) => request<MeResponse>("POST", "/auth/guest", body),
  updateMe: (body: UpdateMeBody) => request<MeResponse>("PATCH", "/me", body),
  emailSignIn: (body: EmailSignInBody) => request<EmailSignInResponse>("POST", "/auth/email", body),
  logout: () => request<{ ok: true }>("POST", "/auth/logout"),

  createRoom: (body: CreateRoomBody = {}) => request<RoomResponse>("POST", "/rooms", body),
  preview: (code: string) => request<RoomPreviewResponse>("GET", `/rooms/${enc(code)}/preview`),
  join: (code: string, body: JoinRoomBody = {}) => request<RoomResponse>("POST", `/rooms/${enc(code)}/join`, body),
  room: (code: string) => request<RoomResponse>("GET", `/rooms/${enc(code)}`),
  updateSettings: (code: string, body: UpdateSettingsBody) =>
    request<RoomResponse>("PATCH", `/rooms/${enc(code)}/settings`, body),
  addToPool: (code: string, body: AddToPoolBody) => request<RoomResponse>("POST", `/rooms/${enc(code)}/pool`, body),
  removeFromPool: (code: string, tmdbId: number) =>
    request<RoomResponse>("DELETE", `/rooms/${enc(code)}/pool/${tmdbId}`),
  start: (code: string) => request<RoomResponse>("POST", `/rooms/${enc(code)}/start`),
  swipe: (code: string, body: SwipeBody) => request<RoomResponse>("POST", `/rooms/${enc(code)}/swipes`, body),
  ballot: (code: string, body: BallotBody) => request<RoomResponse>("POST", `/rooms/${enc(code)}/ballot`, body),
  advance: (code: string) => request<RoomResponse>("POST", `/rooms/${enc(code)}/advance`),
  leave: (code: string) => request<{ ok: true }>("POST", `/rooms/${enc(code)}/leave`),
  kick: (code: string, userId: string) =>
    request<RoomResponse>("DELETE", `/rooms/${enc(code)}/members/${enc(userId)}`),
  rematch: (code: string, body: RematchBody) => request<RoomResponse>("POST", `/rooms/${enc(code)}/rematch`, body),
  suggestions: (code: string, q: Partial<SuggestionsQuery>) =>
    request<MovieListResponse>("GET", `/rooms/${enc(code)}/suggestions`, undefined, q),
  wsTicket: (code: string) => request<WsTicketResponse>("POST", `/rooms/${enc(code)}/ws-ticket`),

  search: (q: string, page = 1) => request<MovieListResponse>("GET", "/movies/search", undefined, { q, page }),
  trending: (page = 1) => request<MovieListResponse>("GET", "/movies/trending", undefined, { page }),
  movie: (tmdbId: number, region?: string) =>
    request<MovieDetailsResponse>("GET", `/movies/${tmdbId}`, undefined, { region }),
  genres: () => request<GenresResponse>("GET", "/meta/genres"),
  providers: (region?: string) => request<ProvidersResponse>("GET", "/meta/providers", undefined, { region }),

  history: () => request<HistoryResponse>("GET", "/me/history"),
  groupHistory: (groupId: string) => request<HistoryResponse>("GET", `/groups/${enc(groupId)}/history`),
  stats: () => request<StatsResponse>("GET", "/me/stats"),
  watched: () => request<WatchedResponse>("GET", "/me/watched"),
  markWatched: (tmdbId: number) => request<{ ok: true }>("PUT", `/me/watched/${tmdbId}`),
  unmarkWatched: (tmdbId: number) => request<{ ok: true }>("DELETE", `/me/watched/${tmdbId}`),
};
