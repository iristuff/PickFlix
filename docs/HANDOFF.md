# PickFlix rebuild: handoff

For the next session or teammate picking this up. Last updated 2026-12-23.

## Where things are

- **`main`** holds the rebuild (GitHub `iristuff/PickFlix`, public). It was built on branch `rebuild`, fast-forwarded into `main` on 2026-12-24, and `rebuild` was then deleted locally and on GitHub. Since 2026-12-24 Vercel (production branch) and Render (Blueprint `pickflix` → `pickflix-api`) both build `main`.
- The old app was Express + MongoDB + vanilla JS + Firebase Auth, deployed on Render. Its Render URL is dead, and its MongoDB Atlas cluster no longer resolves in DNS (`iristuff.4rkcrhf.mongodb.net`; probably deleted for inactivity). There is no data to migrate.

| Piece | Status |
|---|---|
| `packages/shared` | ✅ Done. Contract types and Zod schemas, `countBorda`/`countRunoff`/`shortlistFromSwipes`, `funRoomName`/`rematchName`. 14 unit tests. |
| `apps/server` | ✅ Done. Every endpoint in `docs/API.md`, WebSockets with presence, reactions and tickets, phase timers, magic links with guest→account merge, history and stats. 16 integration tests (real HTTP + WS against `pickflix_test`). Production build verified. Smoke-tested against real TMDB. |
| `apps/web` | ✅ Redesigned as **Cinema Red Marquee**: home, the theatre curtain on Start a room, the live room through every phase, profile and crew pages. 2026-12-23 finish pass: reaction button moved into the room header, letterboard rank badges, grip drag on touch ballots, room code-split, 21 unit tests. Design and verification notes: [`apps/web/HANDOFF.md`](../apps/web/HANDOFF.md). |
| Deploy | ✅ Live since 2026-12-24 (all free tiers). Site: https://pickflix-theta.vercel.app (Vercel Hobby, project `pickflix`, production branch `main`, root `apps/web`). API: https://pickflix-api-8cf6.onrender.com (Render Free, Blueprint `pickflix`, branch `main`). Database: Neon project `sweet-brook-79020166`, branch `production`. Verified end to end: guest sign-in, live pool updates over WebSockets, voting and the reveal. |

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

1. Magic-link email is off in production (no `RESEND_API_KEY`; the user chose to stay $0, and Resend's free plan only mails your own address without a paid domain). `/me` responses carry `emailSignIn`, and the profile page hides the email upgrade when it's false. Setting `RESEND_API_KEY` (plus a verified domain for `MAIL_FROM`) turns it back on with no code change.
2. `main` is the only branch. Vercel and Render deploy it, so a push to `main` goes live; ask before pushing to `main`.
3. Optional polish: component tests for the room phases (needs jsdom + Testing Library); a `/meta/regions` endpoint; the main chunk is still ~460 kB raw (~143 kB gzip), mostly React, Router, Query and Zod.

### Done 2026-12-23 (from the 2026-12-22 finish review)

- The reaction button no longer floats over content. In the lobby it keeps its slot in the action bar; in swipe and vote it sits at the end of the room header's actions; on the reveal it sits by the room name. Its tray drops down under it and closes on Escape or an outside tap (`ReactionDock inline` in `room/bits.tsx`).
- Rank badges and the reveal's standing positions are small letterboard tiles in a black frame; only 1st is amber (DESIGN.md's One Bulb Rule).
- Ballot rows can be dragged on touch by the grip (Motion `useDragControls`); the rest of the row still scrolls the page. Small phones get tighter ballot rows (no poster under 420 px, titles wrap to two lines).
- The room page and Motion load as their own chunk (prefetched while Home is idle); Swipe, Vote and Reveal load on demand (prefetched in the lobby). Main chunk 623 → 460 kB raw, 198 → 143 kB gzip.
- First web unit tests (Vitest, 21): `lib/format`, `lib/wake`, and the socket's backoff, close-code mapping and URL (pulled out of `useRoomSocket` as pure functions).

## Loose ends / notes

- **Local dev uses a Neon `dev` branch** (`neon checkout dev`; root `.env` holds its `DATABASE_URL`). It expires 2026-12-31 by the `neon.ts` policy; recreate with `neon checkout dev --create` and `npm run db:migrate`. Never point local dev at `production`. Server tests still use local `pickflix_test`.
- The old Vercel project `pick-flix` (the May 2026 app at `pick-flix-three.vercel.app`) was deleted on 2026-12-24 at the user's request; it had been building failing previews on every push. The only Vercel project is `pickflix`.
- The old Render service "PickFlix" (`pickflix.onrender.com`, the Express app on `main`) was deleted on 2026-12-24 at the user's request. The only Render service is `pickflix-api`.
- Pushing to `main` redeploys both Render and Vercel. During a Render deploy, open sockets stay on the old instance for a moment and can miss one update (single-instance hub).

- The root `.env` holds only `TMDB_API_KEY` and the Neon `dev` branch variables (the old Mongo, JWT and Firebase lines were removed on 2026-12-24). The dev server uses `API_PORT` (default 8787). Both old Firebase service-account keys (project `pick-flix`, `firebase-adminsdk-fbsvc`) were revoked on 2026-12-24, and the `pick-flix` Firebase project itself was deleted the same day (restorable from the Google Cloud console until about 2027-01-23). The newer `pickflix-9ac06` project (no keys; it had Firestore enabled) was deleted the same day too, with the same 30-day restore window. No PickFlix Firebase projects remain.
- `npm audit`: one moderate advisory remains, in drizzle-kit's bundled esbuild (dev-only CLI, never runs esbuild's dev server). Zod 4 and vitest 4 were chosen to clear the high and critical advisories.
- Magic-link email needs `RESEND_API_KEY` (free tier) plus a verified sender for real addresses. Without it, links are logged, and returned as `devLink` in development.
- `.impeccable/` is gitignored and holds local design previews, review captures and the home page's direction brief. The tracked web handoff and `apps/web/DESIGN.md` are the source for the implemented design. The old `.impeccable/screening-smoke.mjs` targets the retired Screening Room (Roboto fonts, "Join room" button) and will fail against the current UI; rewrite it before reusing it.
