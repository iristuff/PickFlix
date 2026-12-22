# PickFlix web: handoff

React 19 + Vite + TypeScript (strict) + React Router 7 + TanStack Query 5 + Motion. Plain CSS with design tokens (no CSS framework). Fonts are self-hosted via Fontsource (Roboto Variable, Roboto Condensed Variable). Icons: lucide-react and the local film-strip wordmark. All API/domain types come from `@pickflix/shared`.

## Run

```sh
# from the repo root
npm install
API_PORT=8787 npm run dev -w @pickflix/server # API (needs its own env)
npm run dev -w @pickflix/web                # http://localhost:5173, proxies /api (+ ws) to :8787
npm run typecheck -w @pickflix/web
npm run build -w @pickflix/web              # -> apps/web/dist
```

## Deploy (Vercel web + Render API)

- `vercel.json` rewrites `/api/(.*)` to `https://pickflix-api.onrender.com/api/$1`. **That host is a placeholder.** Change it to the real Render URL. The second rewrite is the SPA fallback to `/index.html`.
- Vercel project settings: root directory `apps/web`, build command `npm run build`, output `dist`. Vercel installs from the monorepo root because of npm workspaces. If it doesn't, set the install command to `cd ../.. && npm install`.
- Env: `VITE_WS_ORIGIN=wss://<render-host>` (see `.env.example`). Vercel can't proxy WebSockets, so the socket goes straight to Render using a single-use ticket from `POST /api/rooms/:code/ws-ticket`. When the variable is empty, the client uses the page origin (the Vite proxy in dev).
- Render's free tier sleeps. `src/lib/wake.ts` tracks in-flight requests. If any request is still pending after 3.5 s, a "Waking up the projector…" pill shows. Query retries back off exponentially, and 502/503/504 answers become a friendly "still warming up" message.

## Routes

| Route | File | Notes |
|---|---|---|
| `/` | `pages/Home.tsx` | Name, start a room, join by code, recent winners, how it works. Handles `?signedIn=1` and `?authError=`. |
| `/r/:code` | `pages/Room.tsx` | `JoinGate` (preview, name, join; existing members rejoin silently; 409 name taken; 410 room already started) → `LiveRoom` (socket-driven). |
| `/me` | `pages/Me.tsx` | Profile (name, region), streaming services grid, magic-link upgrade (shows `devLink` in dev), sign out, stats, history with a crew filter, watched list. |
| `/me/groups/:groupId` | `pages/Group.tsx` | A rematch chain's history. |

## Room phases (`src/room/`)

- `context.tsx`: `RoomProvider` with `act()` for mutations (toasts errors, applies the HTTP snapshot only when the socket is down) and `openMovie()`.
- `Header.tsx`: ticket-style room code, room name (host: reroll via `funRoomName(hostName)` + inline edit, any phase), invite (Web Share on touch, else copy), crew with presence, host kick, member leave.
- `Lobby.tsx`: poster-grid pool with “Your pick” / “Added by …” below the art, streaming chips, “seen by”, and remove. Desktop: pool + right rail (`AddMovies`, `Settings`). Below 1100 px: Pool / Add / Settings tabs. A fixed action bar holds start.
- `AddMovies.tsx`: Search (debounced), Like these (`for-room`), Trending, Filters (genres, max runtime, any/all members' services).
- `Settings.tsx`: host house rules (method, ranks, swipe round + shortlist, timers, picks per person, hide watched, region) and a read-only summary for members.
- `Swipe.tsx`: draggable card (Motion), Nope/Yep buttons, ←/→ keys, crew progress, host "Skip to voting".
- `Vote.tsx`: tap posters to rank, reorder by drag (Motion `Reorder`) or the ↑/↓ buttons, resubmit until close, timer, who voted, host "Close voting now".
- `Reveal.tsx`: film backdrop with a one-shot projector fade, poster, winner title, providers + JustWatch, “Where to watch & trailer”, watched toggle, and share. Then standings with tie-break text, how it won (points explainer, or a runoff round stepper), the swipe tally, and rematch (host, with carry-over toggle) or a link to the next room.
- `MovieSheet.tsx`: native `<dialog>` with backdrop, click-to-play trailer (youtube-nocookie), tagline, director, overview, add/remove, where to watch (stream/free/rent/buy) + JustWatch link, cast.
- `bits.tsx`: countdown, crew progress, reactions (floating bursts + dock).

Socket: `lib/useRoomSocket.ts`. Gets a ticket on every (re)connect, uses exponential backoff with jitter (max 15 s), pings every 25 s, and reconnects immediately on `online`/`visibilitychange`. Close codes 4001/4003/4004/4009 map to statuses that the page handles: re-auth, back to the gate, "room is gone", "you got bounced". The `rematch` event navigates to the new code. The page scrolls to the top on every phase change.

## Design system: The Screening Room

The user picked version 01: a warmly lit cinema entrance with charcoal, burgundy, cream and muted brass. See [`DESIGN.md`](DESIGN.md) for color roles and component rules. Keep using “movie session” in the copy.

Tokens (`styles/base.css`):

Charcoal `#19171B`, burgundy `#36232A`, cream `#F5E9D3`, brass `#D8AC69`. Warm, muted avatar tints are decorative, not indicators of state.

- **Type:** Roboto for subtitle-like forms, metadata and controls; Roboto Condensed for headings and marquee lettering.
- **Signature:** `Marquee.tsx` renders the Home letterboard or a smaller, unlit ticket. `Reveal.tsx` uses live film artwork and text.
- **Motion:** chasing bulbs on Home with a Pause lights control; the chase also stops offscreen or in a hidden tab. The reveal has a single backdrop fade, no confetti. Reduced motion keeps the bulbs steady and skips the fade and swipe dragging; buttons and keyboard input remain available.
- **Breakpoints:** 560 (small phones), 760 (two-column Home), 900 (room header and reveal columns), 1100 (desktop lobby/ballot rails), 1300+ (wide layouts).

## Logo: still open

The film-strip logo is a placeholder, not part of the approved direction. The user rejected it and the Ticket, Projector, and Caption sketches. None of the sketches changed the app. When a new mark is approved, update both `Wordmark` in `src/components/Shell.tsx` (shared header/footer) and `public/favicon.svg`; check that the mark reads in the app header and at favicon size.

## Verified against the live server

- **Screening Room (2026-12-22):** Checked with the local API, real TMDB artwork, and two Chrome sessions at 1440×900 and 390×844. Covered guest room creation, joining by code, search and live pool updates, swiping, populated and submitted ballots, reveal, the details sheet, watched history, refresh/rejoin, rematch, and the mobile crew page. Also checked the Home layout at 320px, both local fonts, and reduced motion on the reveal.
- **Marquee follow-up:** Chrome confirmed that both light rows move, keyboard Pause/Resume works, offscreen animation pauses, and reduced motion leaves the bulbs steady. The Join room button remains on screen at 320×720. The final web production build passed.
- **Original rebuild baseline:** Also covered trending and suggestions, name rerolls, reactions, kicking, late/unknown room codes, and wider TV layouts. Those are historical checks, not a claim that every case was repeated in the redesign.

## Known gaps / ideas

- Main JS chunk is ~620 kB raw / ~197 kB gzip (React, Router, Query, Motion). `/me` and the group page are lazy. Next step: lazy-load the room phases or split Motion into its own chunk.
- No unit tests in web yet (the `test` script is wired to vitest).
- Ballot reordering by drag uses pointer events. On touch, use the ↑/↓ buttons; the drag handle is hidden.
- The region list in settings and profile is a short hard-coded list (plus the current value). A `/meta/regions` endpoint would fix that.
- The "seen by" marker depends on `PoolEntry.watchedBy`. Marking watched elsewhere doesn't push a room update until the next room event.
