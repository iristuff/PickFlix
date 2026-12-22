import type { AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import { sql } from "drizzle-orm";
import WebSocket from "ws";
import type { Genre, Movie, Provider, RoomState, ServerEvent } from "@pickflix/shared";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { loadEnv } from "../src/env.js";
import type { Mailer } from "../src/mailer.js";
import type { DiscoverParams, MovieRecord, MoviePage, MovieSource } from "../src/tmdb/client.js";

export const MOVIES: Record<number, Movie> = Object.fromEntries(
  [
    [1, "Alpha", 7.1, ["Drama"]],
    [2, "Bravo", 8.2, ["Comedy"]],
    [3, "Charlie", 6.5, ["Horror"]],
    [4, "Delta", 7.7, ["Drama", "Romance"]],
    [5, "Echo", 5.9, ["Action"]],
  ].map(([id, title, rating, genres]) => [
    id,
    {
      tmdbId: id as number,
      title: title as string,
      year: 2020,
      posterPath: null,
      backdropPath: null,
      overview: "",
      rating: rating as number,
      voteCount: 100,
      runtime: 100,
      genres: genres as string[],
    },
  ]),
);

const NETFLIX: Provider = { id: 8, name: "Netflix", logoPath: null };

export class FakeTmdb implements MovieSource {
  discoverCalls: DiscoverParams[] = [];
  page = (movies: Movie[]): MoviePage => ({ movies, page: 1, totalPages: 1 });
  async search(q: string) {
    return this.page(Object.values(MOVIES).filter((m) => m.title.toLowerCase().includes(q.toLowerCase())));
  }
  async trending() {
    return this.page(Object.values(MOVIES));
  }
  async discover(p: DiscoverParams) {
    this.discoverCalls.push(p);
    return this.page(Object.values(MOVIES));
  }
  async similar(id: number) {
    return this.page(Object.values(MOVIES).filter((m) => m.tmdbId !== id));
  }
  async record(id: number): Promise<MovieRecord> {
    const m = MOVIES[id];
    if (!m) throw new Error("unknown movie");
    return {
      details: { ...m, tagline: null, trailer: { key: "abc", name: "Trailer" }, director: "Someone", cast: [] },
      providersByRegion: {
        US: { region: "US", link: null, flatrate: id % 2 ? [NETFLIX] : [], free: [], rent: [], buy: [] },
      },
    };
  }
  async genres(): Promise<Genre[]> {
    return [{ id: 18, name: "Drama" }];
  }
  async providers(): Promise<Provider[]> {
    return [NETFLIX];
  }
}

export class CapturingMailer implements Mailer {
  readonly delivers = false;
  links: { to: string; link: string }[] = [];
  async sendMagicLink(to: string, link: string) {
    this.links.push({ to, link });
  }
}

export async function startTestServer() {
  const env = loadEnv({ ...process.env, NODE_ENV: "test", TMDB_API_KEY: "test", APP_URL: "http://app.test" });
  await runMigrations(env.DATABASE_URL);
  const { db, close } = createDb(env.DATABASE_URL);
  const tmdb = new FakeTmdb();
  const mailer = new CapturingMailer();
  const { app, injectWebSocket, rooms, hub } = createApp({ env, db, tmdb, mailer }, { hubDebounceMs: 5 });
  const server = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" });
  injectWebSocket(server);
  await new Promise<void>((r) => server.once("listening", () => r()));
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;

  return {
    base,
    db,
    tmdb,
    mailer,
    rooms,
    hub,
    async reset() {
      await db.execute(
        sql`truncate users, auth_sessions, magic_links, movies, rooms, room_members, pool_entries, swipes, ballots, watched cascade`,
      );
    },
    async stop() {
      rooms.shutdown();
      hub.closeAll();
      await new Promise((r) => server.close(r));
      await close();
    },
  };
}

/** A browser-ish client with its own cookie jar. */
export class Client {
  cookie = "";
  constructor(private base: string) {}

  async req<T = any>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T; headers: Headers }> {
    const res = await fetch(this.base + "/api" + path, {
      method,
      redirect: "manual",
      headers: {
        ...(body !== undefined && { "content-type": "application/json" }),
        ...(this.cookie && { cookie: this.cookie }),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    // Browsers apply Set-Cookie headers in order; the last one wins.
    const set = res.headers.getSetCookie().filter((c) => c.startsWith("pf_session=")).at(-1);
    if (set) this.cookie = set.split(";")[0]!.endsWith("=") ? "" : set.split(";")[0]!;
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null, headers: res.headers };
  }
  get = (p: string) => this.req("GET", p);
  post = (p: string, b: unknown = {}) => this.req("POST", p, b);
  patch = (p: string, b: unknown) => this.req("PATCH", p, b);
  del = (p: string) => this.req("DELETE", p);
  put = (p: string) => this.req("PUT", p);

  static async guest(base: string, name: string) {
    const c = new Client(base);
    const r = await c.post("/auth/guest", { name });
    if (r.status !== 200) throw new Error(JSON.stringify(r.data));
    return c;
  }

  async room(code: string): Promise<RoomState> {
    return (await this.get(`/rooms/${code}`)).data.room;
  }

  /** Opens the room socket (cookie or ticket) and collects events. */
  async connect(code: string, via: "cookie" | "ticket" = "cookie") {
    const events: ServerEvent[] = [];
    let url = `${this.base.replace("http", "ws")}/api/rooms/${code}/ws`;
    if (via === "ticket") url += `?ticket=${(await this.post(`/rooms/${code}/ws-ticket`)).data.ticket}`;
    const ws = new WebSocket(url, { headers: via === "cookie" && this.cookie ? { cookie: this.cookie } : {} });
    const closed = new Promise<{ code: number }>((r) => ws.on("close", (code) => r({ code })));
    ws.on("message", (d) => events.push(JSON.parse(String(d))));
    await new Promise<void>((resolve) => {
      ws.once("open", () => resolve());
      ws.once("close", () => resolve());
    });
    const waitFor = async <E extends ServerEvent>(pred: (e: ServerEvent) => e is E, ms = 2000): Promise<E> => {
      const start = Date.now();
      for (;;) {
        const hit = events.find(pred);
        if (hit) return hit;
        if (Date.now() - start > ms) throw new Error(`timed out; got ${JSON.stringify(events.map((e) => e.type))}`);
        await new Promise((r) => setTimeout(r, 10));
      }
    };
    return { ws, events, closed, waitFor };
  }
}

export const isState =
  (pred: (r: RoomState) => boolean = () => true) =>
  (e: ServerEvent): e is Extract<ServerEvent, { type: "state" }> =>
    e.type === "state" && pred(e.room);
