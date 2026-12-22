import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Movie, RoomResults, RoomSettings, WatchProviders } from "@pickflix/shared";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email"),
    region: text("region").notNull().default("US"),
    services: integer("services").array().notNull().default(sql`'{}'::integer[]`),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

/** Opaque session tokens; only the SHA-256 hash is stored. */
export const authSessions = pgTable(
  "auth_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    expiresAt: ts("expires_at").notNull(),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId)],
);

export const magicLinks = pgTable("magic_links", {
  tokenHash: text("token_hash").primaryKey(),
  email: text("email").notNull(),
  /** The guest who asked for the link (their data merges on verify). */
  requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
});

/** Local copy of TMDB data for movies that were pooled or watched. */
export const movies = pgTable("movies", {
  tmdbId: integer("tmdb_id").primaryKey(),
  data: jsonb("data").$type<Movie>().notNull(),
  /** Watch providers keyed by region. */
  providers: jsonb("providers").$type<Record<string, WatchProviders>>().notNull().default({}),
  fetchedAt: ts("fetched_at").notNull().defaultNow(),
});

export const roomStatus = pgEnum("room_status", ["lobby", "swiping", "voting", "done"]);

export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    groupId: uuid("group_id").notNull(),
    hostId: uuid("host_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: roomStatus("status").notNull().default("lobby"),
    settings: jsonb("settings").$type<RoomSettings>().notNull(),
    /** Ballot candidates (set when voting starts). */
    candidates: integer("candidates").array(),
    phaseEndsAt: ts("phase_ends_at"),
    results: jsonb("results").$type<RoomResults>(),
    nextRoomCode: text("next_room_code"),
    createdAt: ts("created_at").notNull().defaultNow(),
    finishedAt: ts("finished_at"),
  },
  (t) => [
    uniqueIndex("rooms_code_unique").on(t.code),
    index("rooms_group_idx").on(t.groupId),
    index("rooms_timer_idx").on(t.phaseEndsAt),
  ],
);

export const roomMembers = pgTable(
  "room_members",
  {
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    joinedAt: ts("joined_at").notNull().defaultNow(),
    /** Kicked members keep a row so they can't rejoin. */
    kickedAt: ts("kicked_at"),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.userId] }),
    uniqueIndex("room_members_name_unique")
      .on(t.roomId, sql`lower(${t.name})`)
      .where(sql`${t.kickedAt} is null`),
    index("room_members_user_idx").on(t.userId),
  ],
);

export const poolEntries = pgTable(
  "pool_entries",
  {
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    tmdbId: integer("tmdb_id")
      .notNull()
      .references(() => movies.tmdbId),
    addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
    addedAt: ts("added_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.tmdbId] })],
);

export const swipes = pgTable(
  "swipes",
  {
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tmdbId: integer("tmdb_id").notNull(),
    liked: boolean("liked").notNull(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.userId, t.tmdbId] })],
);

export const ballots = pgTable(
  "ballots",
  {
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rankings: integer("rankings").array().notNull(),
    submittedAt: ts("submitted_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.userId] })],
);

export const watched = pgTable(
  "watched",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tmdbId: integer("tmdb_id")
      .notNull()
      .references(() => movies.tmdbId),
    watchedAt: ts("watched_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tmdbId] })],
);
