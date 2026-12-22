import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { and, eq, gt } from "drizzle-orm";
import type { Me } from "@pickflix/shared";
import type { AppEnv, Deps, UserRow } from "./context.js";
import type { Db } from "./db/client.js";
import { schema } from "./db/client.js";
import { ApiError } from "./lib/http.js";
import { randomToken, sha256 } from "./lib/util.js";

export const SESSION_COOKIE = "pf_session";
const SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000;

export function toMe(u: UserRow): Me {
  return { id: u.id, name: u.name, email: u.email, isGuest: !u.email, region: u.region, services: u.services };
}

export async function userFromToken(db: Db, token: string | undefined): Promise<UserRow | null> {
  if (!token) return null;
  const [row] = await db
    .select({ user: schema.users })
    .from(schema.authSessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.authSessions.userId))
    .where(and(eq(schema.authSessions.tokenHash, sha256(token)), gt(schema.authSessions.expiresAt, new Date())))
    .limit(1);
  return row?.user ?? null;
}

export async function startSession(c: Context, deps: Deps, userId: string) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await deps.db.insert(schema.authSessions).values({ tokenHash: sha256(token), userId, expiresAt });
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: deps.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

/** Deletes the current session row (if any); the cookie is left to the caller. */
export async function revokeSession(c: Context, deps: Deps) {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await deps.db.delete(schema.authSessions).where(eq(schema.authSessions.tokenHash, sha256(token)));
}

export async function endSession(c: Context, deps: Deps) {
  await revokeSession(c, deps);
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}

/** Loads the signed-in user (or null) into c.var.user. */
export function sessionMiddleware(deps: Deps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set("user", await userFromToken(deps.db, getCookie(c, SESSION_COOKIE)));
    await next();
  };
}

export function requireUser(c: Context<AppEnv>): UserRow {
  const user = c.get("user");
  if (!user) throw new ApiError("unauthenticated", "Pick a name to get started.");
  return user;
}

export function clientIp(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    const fwd = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
    if (fwd) return fwd;
  }
  // @hono/node-server exposes the socket via c.env.incoming
  const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
  return incoming?.socket?.remoteAddress ?? "unknown";
}
