# PickFlix web: handoff

React 19 + Vite + TypeScript (strict) + React Router 7 + TanStack Query 5 + Motion. Plain CSS with design tokens (no CSS framework). Fonts are self-hosted via Fontsource (Archivo Variable with the width axis, `@fontsource-variable/archivo/wdth.css`). Icons: lucide-react and the local Popcorn poll mark. All API/domain types come from `@pickflix/shared`.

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
- `Vote.tsx`: tap posters to rank, reorder by drag (Motion `Reorder`: the whole row on fine pointers, the grip on touch) or the ↑/↓ buttons, resubmit until close, timer, who voted, host "Close voting now". Rank badges are letterboard tiles; 1st is amber.
- `Reveal.tsx`: film backdrop with a one-shot projector fade, poster, winner title, providers + JustWatch, “Where to watch & trailer”, watched toggle, and share. Then standings with tie-break text, how it won (points explainer, or a runoff round stepper), the swipe tally, and rematch (host, with carry-over toggle) or a link to the next room.
- `MovieSheet.tsx`: native `<dialog>` with backdrop, click-to-play trailer (youtube-nocookie), tagline, director, overview, add/remove, where to watch (stream/free/rent/buy) + JustWatch link, cast.
- `bits.tsx`: countdown, crew progress, reactions (floating bursts + dock). The dock floats in the action bar's left slot only in the lobby; elsewhere it renders `inline` (room header actions in swipe/vote, beside the room name on the reveal) with a drop-down tray.

Socket: `lib/useRoomSocket.ts`. Gets a ticket on every (re)connect, uses exponential backoff with jitter (max 15 s), pings every 25 s, and reconnects immediately on `online`/`visibilitychange`. Close codes 4001/4003/4004/4009 map to statuses that the page handles: re-auth, back to the gate, "room is gone", "you got bounced". The `rematch` event navigates to the new code. The page scrolls to the top on every phase change.

## Design system: Cinema Red Marquee

The user picked "cinema red" on 2026-12-22, after a round of options and a reference photo of a classic cinema marquee. See [`DESIGN.md`](DESIGN.md) for color roles and component rules. Keep using “movie session” in the copy.

Tokens (`styles/base.css`): wall `#6E0F1A` with `#5C0B15` ribs (the body background is a ribbed stripe), panels `#4C0A13`, raised controls `#7C1A27`, letterboard `#F4F1EA`, near-black ink `#160C0E`, text `#FFF3EC`, bulb amber `#F4B740` (the only accent). Avatar tints (amber, pink, letterboard white, peach) are decorative, not indicators of state.

- **Type:** Archivo Variable for everything. Headings, sign letters and primary buttons use condensed widths (`--display-stretch`, 72–82%); primary buttons are uppercase.
- **Signature:** `Marquee.tsx`. `size="xl"` is the Home sign: a black frame with bulbs on all four sides (tiles of two bulbs fitted with `background-repeat: round`, so the bulbs always come out whole) around three letterboard rows. `md`/`sm` are small room-code signs with static bulb strips. `.marquee--reveal` in `Reveal.tsx` puts the winning title on a lit letterboard sign whose bulbs warm up once.
- **Inputs** are blank letterboard: light fields with dark text everywhere.
- **Motion:** Home bulbs alternate slowly (every other bulb glows, then its neighbour), with a Pause lights control; they also stop offscreen or in a hidden tab. The reveal backdrop fades in once and the sign's bulbs warm up once. **Start a room** sweeps a red velvet curtain closed while the room is created, then it gathers open on the lobby (`components/Curtain.tsx`, a tiny store with `curtain.close()` / `curtain.open()`, mounted once in `Shell`). Reduced motion keeps every bulb lit and steady and skips the reveal fade, the sign warm-up and the curtain.
- **Breakpoints:** 560 (small phones), 640 (name + Start on one row), 760 (three steps in a row), 900 (room header and reveal columns), 1100 (desktop lobby/ballot rails).

## Logo: Popcorn poll

A popcorn bucket whose stripes are vote bars: amber popcorn, letterboard-white bucket, wall-red bars. It's `PopcornMark` in `src/components/Shell.tsx` (header and footer) and `public/favicon.svg` (on a red rounded square). Rejected earlier: film strip, Ticket, Projector, Caption.

## Verified against the live server

- **Cinema Red Marquee (2026-12-22):** A Playwright run against the local API and real TMDB data with two browsers (1440×900, and 390×844 with reduced motion) covered: the home page and its empty-name error, the invite gate, the lobby with live pool updates and search, swiping, empty and filled ballots, the reveal on both sizes, the details sheet on a phone, the profile and the signed-in home. No page errors, no horizontal overflow; Archivo loads. Fixed in the same pass: the details sheet overflowed on phones (grid columns now `minmax(0, 1fr)`). The production build passes.

- **Screening Room (2026-12-22):** Checked with the local API, real TMDB artwork, and two Chrome sessions at 1440×900 and 390×844. Covered guest room creation, joining by code, search and live pool updates, swiping, populated and submitted ballots, reveal, the details sheet, watched history, refresh/rejoin, rematch, and the mobile crew page. Also checked the Home layout at 320px, both local fonts, and reduced motion on the reveal.
- **Marquee follow-up:** Chrome confirmed that both light rows move, keyboard Pause/Resume works, offscreen animation pauses, and reduced motion leaves the bulbs steady. The Join room button remains on screen at 320×720. The final web production build passed.
- **Finish pass (2026-12-23):** In Chrome at 342×741 and in a 1440×900 frame against the local API and real TMDB data: the vote screen with the reaction button in the header (tray opens, Escape closes), ranked ballot rows with letterboard badges, a touch-pointer drag on the grip moving 3rd to 1st, lock-in to the reveal with letterboard standings, no horizontal overflow, no console errors. Typecheck, 51 tests and the production build pass. Not re-checked: swipe at desktop width (same header component).
- **Original rebuild baseline:** Also covered trending and suggestions, name rerolls, reactions, kicking, late/unknown room codes, and wider TV layouts. Those are historical checks, not a claim that every case was repeated in the redesign.

## Known gaps / ideas

- Main JS chunk is ~460 kB raw / ~143 kB gzip (React, Router, Query, Zod via shared). The room page (with Motion) is its own chunk, prefetched while Home is idle; Swipe, Vote and Reveal are lazy and prefetched in the lobby; `/me` and the group page are lazy.
- Unit tests cover `lib/` (format, wake, socket helpers). No component tests yet (would need jsdom + Testing Library).
- The region list in settings and profile is a short hard-coded list (plus the current value). A `/meta/regions` endpoint would fix that.
- The "seen by" marker depends on `PoolEntry.watchedBy`. Marking watched elsewhere doesn't push a room update until the next room event.
