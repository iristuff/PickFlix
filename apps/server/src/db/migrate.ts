import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "./client.js";

/** apps/server/drizzle, found from src/db/*.ts, dist/*.js or dist/db/*.js. */
const here = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR =
  ["../../drizzle", "../drizzle"].map((p) => path.resolve(here, p)).find((p) => existsSync(path.join(p, "meta"))) ??
  path.resolve(here, "../../drizzle");

export async function runMigrations(url: string) {
  const { db, close } = createDb(url);
  try {
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  } finally {
    await close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const url = process.env.DATABASE_URL ?? "postgres://localhost:5432/pickflix";
  runMigrations(url)
    .then(() => console.log("Migrations applied."))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
