import type { Env } from "./env.js";
import type { Db } from "./db/client.js";
import type { schema } from "./db/client.js";
import type { MovieSource } from "./tmdb/client.js";
import type { Mailer } from "./mailer.js";

export type UserRow = typeof schema.users.$inferSelect;

export interface Deps {
  env: Env;
  db: Db;
  tmdb: MovieSource;
  mailer: Mailer;
}

export interface AppEnv {
  Variables: {
    user: UserRow | null;
  };
}
