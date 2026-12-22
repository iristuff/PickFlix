# PickFlix rebuild: handoff

For the next session or teammate picking this up. Last updated 2026-12-22.

## Where things are

- **Branch `rebuild`** (`main` still has the old Express/Mongo app). Both the TypeScript rebuild and the **Cinema Red Marquee** redesign (commit `a226a6e`, 2026-12-22, which replaced The Screening Room) are committed locally. Nothing has been pushed or deployed.
- The old app was Express + MongoDB + vanilla JS + Firebase Auth, deployed on Render. Its Render URL is dead, and its MongoDB Atlas cluster no longer resolves in DNS (`iristuff.4rkcrhf.mongodb.net`; probably deleted for inactivity). There is no data to migrate.

| Piece | Status |
|---|---|
| `packages/shared` | ✅ Done. Contract types and Zod schemas, `countBorda`/`countRunoff`/`shortlistFromSwipes`, `funRoomName`/`rematchName`. 14 unit tests. |
| `apps/server` | ✅ Done. Every endpoint in `docs/API.md`, WebSockets with presence, reactions and tickets, phase timers, magic links with guest→account merge, history and stats. 16 integration tests (real HTTP + WS against `pickflix_test`). Production build verified. Smoke-tested against real TMDB. |
| `apps/web` | ✅ Redesigned as **Cinema Red Marquee**: home, the theatre curtain on Start a room, the live room through every phase, profile and crew pages. Verified in a two-browser run (desktop and phone) against the local API and real TMDB data. Design and verification notes: [`apps/web/HANDOFF.md`](../apps/web/HANDOFF.md). |
| Deploy | 📝 Config written (`render.yaml`, README "Deploy"), never deployed. |

## Decisions the user made (don't relitigate)

- **TypeScript end to end.** Hono + Postgres/Drizzle + React/Vite. Realtime over WebSockets.
- **Guest-first auth.** Join with only a name. An optional email magic link keeps history across devices. Firebase is gone.
- **Features:**
  - where-to-stream (JustWatch via TMDB) and trailers;
  - an optional swipe round, ranked-points *or* instant-runoff voting, timers and live presence;
  - smart suggestions (trending, "for this room", discover by genre, runtime and members' services);
  - history, stats, a watched list and rematch.
- **Design: Cinema Red Marquee** (user picked "cinema red" on 2026-12-22, after rejecting the Screening Room palette as too muted and brown; system: [`apps/web/DESIGN.md`](../apps/web/DESIGN.md)):
  - a red ribbed wall, a classic white letterboard sign with black condensed caps and warm bulbs on all four sides, and bulb amber as the only accent. The home page is calm: sign, one form, three steps. The winner reveal shows the title on a lit letterboard sign;
  - **theatre curtain on Start a room** (user request): red velvet sweeps closed with a "Setting up your room…" sign while the room is created, then gathers open on the lobby. It is skipped entirely with reduced motion (`components/Curtain.tsx`);
  - self-hosted Archivo (variable weight and width), with condensed widths for headings and sign letters;
  - **logo: "Popcorn poll"**, a popcorn bucket whose stripes are vote bars (`PopcornMark` in `Shell.tsx`, `public/favicon.svg`);
  - **website first**: desktop layouts as good as phone ones, never a phone column on desktop;
  - **"movie session", not "movie night"**: no nighttime copy.
- **Room names are host-personalised and fun** ("Maya's Popcorn Summit"). The host can reroll or edit them; a rematch becomes "…, Round 2".
- **Hosting must be free:** Vercel (web) + Render free (API, sleeps when idle) + Neon free (Postgres). Vercel can't proxy WebSockets, so the web app gets a single-use ticket over `/api` (same-site cookie) and connects straight to Render. See API.md → Realtime → Connecting.

## How the server works (orientation)

- `src/rooms/service.ts` holds all room rules. Every mutation goes through `mutate()`: an in-process per-room mutex, a transaction with `SELECT … FOR UPDATE`, then hub notify and timer re-arm. Phase changes: `enterVoting`, `finishSwiping`, `finishVoting`. `checkProgress` auto-advances when everyone is done.
- `src/rooms/hub.ts` tracks WebSocket connections and sends a debounced, personalised full snapshot per viewer. Clients never patch state; they render snapshots.
- Timers are in-process `setTimeout`s, restored from `rooms.phase_ends_at` on boot. **This is single-instance only.** Fine on Render free; scaling to more than one instance would need a shared lock and pub/sub (e.g. Postgres `LISTEN/NOTIFY`).
- TMDB results are cached in memory. Pooled and watched movies are stored in `movies` (jsonb) with providers for every region.
- The schema is in `src/db/schema.ts`. Change it, then run `npm run db:generate -w @pickflix/server` and commit the SQL in `apps/server/drizzle/`. Migrations run automatically on boot.

## Next steps

1. **Design leftovers** (from the 2026-12-22 finish review): the floating reaction button still overlaps content on screens without a bottom bar (swipe, reveal); give it a slot in the room header. The letterboard could carry further into room headings and rank badges. Design options and earlier rounds are on the user's design canvas: https://claude.ai/artifact/Najifj8yVQMU7LQj347XX9.
2. Web gaps: no web unit tests yet; main bundle ~623 kB (~198 kB gzipped), so code-split the room phases; ballot reordering on touch uses ↑/↓ buttons.
3. Deploy: Neon → Render (Blueprint) → Vercel (root `apps/web`, `VITE_WS_ORIGIN`, real Render host in `apps/web/vercel.json`). **`apps/web/vercel.json` has a placeholder Render host (`pickflix-api.onrender.com`): replace it with the real one.** Then test magic links with `RESEND_API_KEY` set.
4. Do not merge `rebuild` into `main` or push unless the user asks.

## Loose ends / notes

- The root `.env` is the user's old file. It still holds `PORT=3000`, `MONGODB_URI`, `JWT_SECRET` and a **Firebase service-account private key**, none of which the new app uses. Recommend the user delete those lines and revoke that key in the Firebase console. The dev server ignores `PORT` (it uses `API_PORT`, default 8787). Add `DATABASE_URL` if not using the local default.
- `npm audit`: one moderate advisory remains, in drizzle-kit's bundled esbuild (dev-only CLI, never runs esbuild's dev server). Zod 4 and vitest 4 were chosen to clear the high and critical advisories.
- Magic-link email needs `RESEND_API_KEY` (free tier) plus a verified sender for real addresses. Without it, links are logged, and returned as `devLink` in development.
- `.impeccable/` is gitignored and holds local design previews, review captures and the home page's direction brief. The tracked web handoff and `apps/web/DESIGN.md` are the source for the implemented design. The old `.impeccable/screening-smoke.mjs` targets the retired Screening Room (Roboto fonts, "Join room" button) and will fail against the current UI; rewrite it before reusing it.
