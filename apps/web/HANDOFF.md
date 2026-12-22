# PickFlix web: handoff

React 19 + Vite + TypeScript (strict) + React Router 7 + TanStack Query 5 + Motion. Plain CSS with design tokens (no CSS framework). Fonts are self-hosted via Fontsource (Bowlby One, Rubik Variable). Icons: lucide-react. All API/domain types come from `@pickflix/shared`.

## Run

```sh
# from the repo root
npm install
PORT=8787 npm run dev -w @pickflix/server   # API (needs its own env)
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
- `Header.tsx`: the sign with the code, the room name (host: 🎲 reroll via `funRoomName(hostName)` + inline edit, any phase), invite (Web Share on touch, else copy), crew with presence, host kick, member leave.
- `Lobby.tsx`: poster-grid pool with "X's pick" stickers, streaming chips, "seen by", remove. Desktop: pool + right rail (`AddMovies`, `Settings`). Below 1100 px: Pool / Add / Settings tabs. A fixed action bar holds start.
- `AddMovies.tsx`: Search (debounced), Like these (`for-room`), Trending, Filters (genres, max runtime, any/all members' services).
- `Settings.tsx`: host house rules (method, ranks, swipe round + shortlist, timers, picks per person, hide watched, region) and a read-only summary for members.
- `Swipe.tsx`: draggable card (Motion), Nope/Yep buttons, ←/→ keys, crew progress, host "Skip to voting".
- `Vote.tsx`: tap posters to rank, reorder by drag (Motion `Reorder`) or the ↑/↓ buttons, resubmit until close, timer, who voted, host "Close voting now".
- `Reveal.tsx`: full-bleed backdrop, poster, the sign spells the title tile by tile, popcorn/ticket confetti, providers + JustWatch, trailer, watched toggle, share. Then standings with tie-break text, how it won (points explainer, or a runoff round stepper), the swipe tally, and rematch (host, with carry-over toggle) or a link to the next room.
- `MovieSheet.tsx`: native `<dialog>` with backdrop, click-to-play trailer (youtube-nocookie), tagline, director, overview, add/remove, where to watch (stream/free/rent/buy) + JustWatch link, cast.
- `bits.tsx`: countdown, crew progress, reactions (floating bursts + dock).

Socket: `lib/useRoomSocket.ts`. Gets a ticket on every (re)connect, uses exponential backoff with jitter (max 15 s), pings every 25 s, and reconnects immediately on `online`/`visibilitychange`. Close codes 4001/4003/4004/4009 map to statuses that the page handles: re-auth, back to the gate, "room is gone", "you got bounced". The `rematch` event navigates to the new code. The page scrolls to the top on every phase change.

## Design system: "Snack Bar"

A cinema concession stand: licorice ground, popcorn-stripe sign frames, butter-lit panels, candy-coloured sticker chips. It's a "movie session", not a night out, so no "tonight"/"night" copy.

Tokens (`styles/base.css`):

| Token | Value | Use |
|---|---|---|
| `--ink` / `--ink-2` / `--ink-3` | #1C1013 / #251518 / #321F23 | ground / panels / raised rows |
| `--line`, `--line-soft` | #43302F, #3A2A2E | borders, dashed "ticket tear" dividers |
| `--cream` | #FFF7EC | text, tiles, chips |
| `--muted`, `--faint` | #D7C3B8, #A8938C | secondary text (≥4.5:1 on ink) |
| `--cherry` / `--cherry-press` / `--cherry-deep` | #FF3B4E / #F02D45 / #A3122A | stripes / primary button / its lip |
| `--butter` (+ `--butter-deep` #C9A21B) | #FFD84D | sign panel, focus ring, selection, counts |
| `--bubblegum` | #FF8FC7 | room names, "seen by" |
| `--soda` | #3FA9F5 | reroll sticker, 3rd place |
| `--mint` | #4BE3A6 | done/voted/yes, 2nd place |
| `--orange` | #FF9A3C | extra member colour |

- **Type:** `--display` Bowlby One (headings, tiles, primary buttons), `--ui` Rubik Variable (everything else). Numbers use tabular figures.
- **Signature:** `components/Marquee.tsx`, the sign with chasing bulbs (CSS `steps()` animation) and changeable-letter tiles. Words never break mid-word. The `spell` prop flips the tiles in one by one for the reveal.
- **Depth:** stickers and buttons sit on a hard bottom lip (`0 4px 0`), which is part of the sticker world. Floating layers use `--lift`.
- **Colour per person:** `candyFor(userId)` in `lib/format.ts`, so the same person keeps the same colour everywhere.
- **Motion:** spring pops on stickers and pool cards; tiles and confetti on the reveal. Everything respects `prefers-reduced-motion`: no tile flips or confetti, swipe drag off (buttons and keys still work), CSS animations neutralised.
- **Breakpoints:** 560 (small phones), 760, 900 (two-column room header), 1100 (desktop rails, tabs off), 1300/1600 (wide/TV).

## Verified against the live server

A Playwright-core script (kept outside the repo, in the agent scratchpad). It drives two contexts: Maya on 1440×900 desktop and Sam on a 390×844 phone. Steps: guest sign-in → create → join via link → search + trending + suggestions adds → name reroll seen by both → reaction burst → movie sheet → swipe round with shortlist → ranked ballots (keyboard and tap) → reveal → watched → rematch (the phone follows automatically to "…, Round 2" with carried-over picks) → `/me` → group page. Separate probes covered refresh-to-rejoin, host kick ("You got bounced" screen), late join after start (410 screen), an unknown code (404 screen), and the reveal at 390 / 1440 / 1920 widths, plus the lobby at 1024.

## Known gaps / ideas

- Main JS chunk is ~620 kB raw / ~200 kB gzip (React, Router, Query, Motion). `/me` and the group page are lazy. Next step: lazy-load the room phases or split Motion into its own chunk.
- `impeccable detect` flags two advisories, both deliberate: springy `--ease-pop` (the sticker world) and the bulb strip's dot background (it's light bulbs, not a grid).

- No unit tests in web yet (the `test` script is wired to vitest).
- Ballot reordering by drag uses pointer events. On touch, use the ↑/↓ buttons; the drag handle is hidden.
- The region list in settings and profile is a short hard-coded list (plus the current value). A `/meta/regions` endpoint would fix that.
- The "seen by" marker depends on `PoolEntry.watchedBy`. Marking watched elsewhere doesn't push a room update until the next room event.
- The skill's finish review and DESIGN.md weren't produced. This file stands in for the design notes.
