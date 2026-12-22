# PickFlix API

Source of truth for every type: `packages/shared/src` (`domain.ts`, `api.ts`, `events.ts`). Import from `@pickflix/shared`.

- Base path `/api`. JSON in and out. In dev, the server runs on `http://localhost:8787` and Vite proxies `/api` (including WebSocket upgrades) to it.
- **Auth** is an httpOnly cookie `pf_session`. Always `fetch(..., { credentials: "include" })`. No tokens in JS.
- **Errors**: non-2xx responses carry `ApiErrorBody`: `{ error: { code, message, fields? } }`. `message` is written for end users and safe to show.
- All timestamps are ISO strings. Movie ids are TMDB numeric ids (`tmdbId`).

## Identity

Anyone can play as a guest: `POST /api/auth/guest {name}` creates a user and sets the cookie. A guest can later attach an email (magic link) to keep their history across devices. A request without a valid cookie gets `401 unauthenticated`.

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/api/me` | | `MeResponse` or 401 |
| POST | `/api/auth/guest` | `GuestSignInBody` | `MeResponse` (sets cookie) |
| PATCH | `/api/me` | `UpdateMeBody` (name, region, services) | `MeResponse` |
| POST | `/api/auth/email` | `EmailSignInBody` | `EmailSignInResponse`. Sends a magic link. In dev, `devLink` is returned so the UI can show it. |
| GET | `/api/auth/verify?token=` | | 302 to `/?signedIn=1`, or `/?authError=expired\|invalid` |
| POST | `/api/auth/logout` | | `{ok:true}` (clears cookie) |

If a magic link's email already belongs to an account, the browser switches to that account and the guest's rooms, watched list and services merge into it. Otherwise the email is attached to the current guest.

## Rooms

Lifecycle: `lobby → (swiping) → voting → done`. `swiping` only happens when `settings.swipeRound` is on and the pool is bigger than `settings.shortlistSize`.

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| POST | `/api/rooms` | any user | `CreateRoomBody` | `RoomResponse` (creator is host + member; `settings.name` defaults to a fun name built from the host's name) |
| GET | `/api/rooms/:code/preview` | anyone (no auth) | | `RoomPreviewResponse` |
| POST | `/api/rooms/:code/join` | any user | `JoinRoomBody` | `RoomResponse`. Idempotent for existing members in any phase. New members only during `lobby` (else 410 gone). 409 if the display name is taken in the room. |
| GET | `/api/rooms/:code` | member | | `RoomResponse` |
| PATCH | `/api/rooms/:code/settings` | host, lobby (`name` any time) | `UpdateSettingsBody` | `RoomResponse`. The reroll button calls `funRoomName(hostName)` from shared and PATCHes `{name}`. |
| POST | `/api/rooms/:code/ws-ticket` | member | | `WsTicketResponse` |
| POST | `/api/rooms/:code/pool` | member, lobby | `AddToPoolBody` | `RoomResponse`. The server fetches movie data itself. 409 if already in pool; 403 if over `maxPicksPerMember`. |
| DELETE | `/api/rooms/:code/pool/:tmdbId` | whoever added it, or the host; lobby | | `RoomResponse` |
| POST | `/api/rooms/:code/start` | host, lobby | | `RoomResponse`. Needs ≥ 2 movies in the pool. |
| POST | `/api/rooms/:code/swipes` | member, swiping | `SwipeBody` | `RoomResponse`. Re-swiping overwrites. Moves to voting automatically once everyone has swiped everything. |
| POST | `/api/rooms/:code/ballot` | member, voting | `BallotBody` | `RoomResponse`. Can be resubmitted to change the vote. Moves to done automatically once every member has voted. |
| POST | `/api/rooms/:code/advance` | host | | `RoomResponse`. Ends swiping or voting early. Ending voting needs ≥ 1 ballot. |
| POST | `/api/rooms/:code/leave` | member (not host) | | `{ok:true}` |
| DELETE | `/api/rooms/:code/members/:userId` | host | | `RoomResponse` (kick; the kicked socket gets a `kicked` event) |
| POST | `/api/rooms/:code/rematch` | host, done | `RematchBody` | `RoomResponse` for the **new** room. Every member is added. Sockets in the old room get `{type:"rematch", code}`. |
| GET | `/api/rooms/:code/suggestions` | member | `SuggestionsQuery` | `MovieListResponse`, minus movies already in the pool and (if `hideWatched`) movies any member has watched |

Timers: when `voteTimerSec`/`swipeTimerSec` is set, `room.phaseEndsAt` holds the deadline. The server advances the phase on its own when the deadline passes. If voting ends with zero ballots, the deadline is extended by the same length of time.

## Realtime

`GET /api/rooms/:code/ws` upgrades to a WebSocket (members only). See `events.ts`.

**Connecting.** In production the web app is on Vercel and the server is on Render. Vercel rewrites `/api/*` to Render, so HTTP calls are same-origin and the cookie works. Vercel can't proxy WebSockets, though, so:
1. `POST /api/rooms/:code/ws-ticket` (member, cookie) returns `WsTicketResponse` `{ticket}`. The ticket is single-use and valid for 60 s.
2. Open a WebSocket to `${WS_ORIGIN}/api/rooms/${code}/ws?ticket=${ticket}`, where `WS_ORIGIN` comes from `import.meta.env.VITE_WS_ORIGIN` (e.g. `wss://pickflix-api.onrender.com`). When it's unset (local dev through the Vite proxy), use the page's own origin with ws/wss.
3. Get a fresh ticket for every reconnect.

The cookie still works on its own when same-origin. Messages:

- On connect and after every change, the server sends `{type:"state", room}`. Render it as-is; don't patch it locally.
- `{type:"reaction", userId, name, emoji}`: an ephemeral emoji burst. Send one with `{type:"react", emoji}`, using one of `REACTION_EMOJIS`.
- `{type:"rematch", code}`: navigate to the new room.
- `{type:"kicked"}`: then close code 4009.
- Close codes: 4001 unauthenticated, 4003 not a member, 4004 no such room. Reconnect with backoff on any other close.

`room.members[].online` is live presence. Members' progress shows as `doneSwiping` / `hasVoted`.

## Movies

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/api/movies/search` | `q`, `page` | `MovieListResponse` |
| GET | `/api/movies/trending` | `page` | `MovieListResponse` |
| GET | `/api/movies/discover` | `DiscoverQuery` | `MovieListResponse` |
| GET | `/api/movies/:tmdbId` | `region` (defaults to the user's) | `MovieDetailsResponse` (trailer, cast, director, where to stream) |
| GET | `/api/movies/:tmdbId/similar` | `page` | `MovieListResponse` |
| GET | `/api/meta/genres` | | `GenresResponse` |
| GET | `/api/meta/providers` | `region` | `ProvidersResponse` (streaming services, most popular first) |

Images: `tmdbImage(path, size)`. Trailers: `youtubeEmbedUrl(key)`. Where-to-stream data comes from JustWatch via TMDB, and the UI **must** show a small "Streaming data by JustWatch" attribution wherever providers appear. TMDB attribution ("This product uses the TMDB API but is not endorsed or certified by TMDB.") goes in the footer/about.

## History & stats (current user)

| Method | Path | Returns |
|---|---|---|
| GET | `/api/me/history` | `HistoryResponse`: finished rooms, newest first |
| GET | `/api/groups/:groupId/history` | `HistoryResponse`: every finished room in a rematch chain (member of any of them) |
| GET | `/api/me/stats` | `StatsResponse` |
| GET | `/api/me/watched` | `WatchedResponse` |
| PUT | `/api/me/watched/:tmdbId` | `{ok:true}` |
| DELETE | `/api/me/watched/:tmdbId` | `{ok:true}` |
