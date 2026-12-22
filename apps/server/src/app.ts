import path from "node:path";
import { readFile } from "node:fs/promises";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { serveStatic } from "@hono/node-server/serve-static";
import { createNodeWebSocket } from "@hono/node-ws";
import type { ApiErrorBody } from "@pickflix/shared";
import { sessionMiddleware } from "./auth.js";
import type { AppEnv, Deps } from "./context.js";
import { errorResponse } from "./lib/http.js";
import { RoomHub } from "./rooms/hub.js";
import { RoomService } from "./rooms/service.js";
import { TicketStore } from "./rooms/tickets.js";
import { authRoutes } from "./routes/auth.js";
import { meRoutes } from "./routes/me.js";
import { movieRoutes } from "./routes/movies.js";
import { roomRoutes } from "./routes/rooms.js";

export function createApp(deps: Deps, opts: { hubDebounceMs?: number } = {}) {
  const app = new Hono<AppEnv>();
  const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });
  const hub = new RoomHub(opts.hubDebounceMs);
  const rooms = new RoomService(deps, hub);
  const tickets = new TicketStore();

  app.onError((err, c) => errorResponse(c, err));
  app.use("*", secureHeaders({ crossOriginResourcePolicy: false, crossOriginEmbedderPolicy: false }));

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.use("/api/*", sessionMiddleware(deps));
  app.use("/api/*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });
  app.route("/api", authRoutes(deps));
  app.route("/api", meRoutes(deps));
  app.route("/api", movieRoutes(deps));
  app.route("/api/rooms", roomRoutes(rooms, tickets, upgradeWebSocket));
  app.all("/api/*", (c) =>
    c.json<ApiErrorBody>({ error: { code: "not_found", message: "No such endpoint." } }, 404),
  );

  // Production: serve the built web app with SPA fallback (when not on Vercel).
  if (deps.env.WEB_DIST) {
    const root = path.resolve(deps.env.WEB_DIST);
    app.use("/assets/*", async (c, next) => {
      await next();
      c.header("Cache-Control", "public, max-age=31536000, immutable");
    });
    app.use("*", serveStatic({ root }));
    let indexHtml: string | null = null;
    app.get("*", async (c) => c.html((indexHtml ??= await readFile(path.join(root, "index.html"), "utf8"))));
  }

  return { app, injectWebSocket, rooms, hub };
}
