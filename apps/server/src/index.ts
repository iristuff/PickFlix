import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createDb } from "./db/client.js";
import { runMigrations } from "./db/migrate.js";
import { loadEnv } from "./env.js";
import { ConsoleMailer, ResendMailer } from "./mailer.js";
import { TmdbClient } from "./tmdb/client.js";

const env = loadEnv();
await runMigrations(env.DATABASE_URL);

const { db, close } = createDb(env.DATABASE_URL);
const mailer = env.RESEND_API_KEY ? new ResendMailer(env.RESEND_API_KEY, env.MAIL_FROM) : new ConsoleMailer();
const { app, injectWebSocket, rooms, hub } = createApp({ env, db, tmdb: new TmdbClient(env.TMDB_API_KEY), mailer });

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, (info) => {
  console.log(`🍿 PickFlix API on http://localhost:${info.port}`);
});
injectWebSocket(server);
await rooms.restoreTimers();

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} received, shutting down…`);
  rooms.shutdown();
  hub.closeAll();
  server.close();
  await close();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
