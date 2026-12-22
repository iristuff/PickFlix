# 🍿 PickFlix

Pick a movie together, fast and fairly. One person opens a room, friends join with a code, everyone throws movies into the pool, an optional swipe round trims it down, then everyone ranks their favourites. The winner gets a big reveal, with the trailer and where to stream it.

## Stack

| | |
|---|---|
| Language | TypeScript everywhere (npm workspaces) |
| `packages/shared` | API/realtime contract (Zod + types), vote counting (ranked points and instant runoff), room-name generator |
| `apps/server` | Hono on Node, WebSockets (`@hono/node-ws`), Postgres via Drizzle ORM, TMDB client with caching |
| `apps/web` | React 19 + Vite + TanStack Query ([Cinema Red Marquee](apps/web/DESIGN.md)) |
| Hosting (free tiers) | Vercel (web), Render (API), Neon (Postgres) |

Docs: [product brief](docs/PRODUCT.md) · [API + realtime protocol](docs/API.md) · [handoff / status](docs/HANDOFF.md)

## Run it locally

Needs Node 22+ and Postgres (`brew install postgresql@18 && brew services start postgresql@18`).

```bash
createdb pickflix && createdb pickflix_test
cp .env.example .env      # then set TMDB_API_KEY
npm install
npm run dev               # API on :8787 (runs migrations on boot) + web on :5173
```

Open http://localhost:5173. Use a second browser profile to play as a second person. Magic-link sign-in emails are printed to the API console in development.

```bash
npm test                  # vote counting + API/WebSocket integration tests (uses pickflix_test)
npm run typecheck
```

## Deploy (free)

1. **Database: Neon.** Create a project at neon.tech and copy the pooled connection string (`…?sslmode=require`).
2. **API: Render.** New → Blueprint → this repo. `render.yaml` defines `pickflix-api` on the free plan. Set `DATABASE_URL`, `TMDB_API_KEY` and `APP_URL` (your Vercel URL). Migrations run on every boot. Free instances sleep after 15 min idle, so the first request takes about 50 s to wake (the web app shows a loading state).
3. **Web: Vercel.** Import the repo with Root Directory `apps/web`. Set `VITE_WS_ORIGIN=wss://<your-render-app>.onrender.com`. Put your Render hostname in `apps/web/vercel.json` (the `/api` rewrite), so API calls go through Vercel and cookies stay same-site.

Movie data comes from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability comes from JustWatch via TMDB.
