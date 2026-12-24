import { Hono } from "hono";
import { and, eq, gt, isNull } from "drizzle-orm";
import { EmailSignInBody, GuestSignInBody, UpdateMeBody, type EmailSignInResponse, type MeResponse } from "@pickflix/shared";
import { clientIp, endSession, requireUser, revokeSession, startSession, toMe } from "../auth.js";
import type { AppEnv, Deps } from "../context.js";
import { schema } from "../db/client.js";
import { mergeUsers } from "../history.js";
import { body } from "../lib/http.js";
import { RateLimiter, randomToken, sha256 } from "../lib/util.js";

const MAGIC_LINK_TTL_MS = 20 * 60_000;

export function authRoutes(deps: Deps) {
  const { db, env, mailer } = deps;
  // Tests create many guests from one IP.
  const guestLimit = new RateLimiter(env.NODE_ENV === "test" ? 10_000 : 30, 10 * 60_000);
  const emailIpLimit = new RateLimiter(5, 15 * 60_000);
  const emailAddrLimit = new RateLimiter(3, 15 * 60_000);
  const r = new Hono<AppEnv>();
  // Without a mailer, production can't deliver magic links (dev shows them as devLink instead).
  const emailSignIn = mailer.delivers || env.NODE_ENV !== "production";
  const meResponse = (u: Parameters<typeof toMe>[0]): MeResponse => ({ user: toMe(u), emailSignIn });

  r.get("/me", (c) => c.json<MeResponse>(meResponse(requireUser(c))));

  r.post("/auth/guest", async (c) => {
    guestLimit.check(clientIp(c, env.TRUST_PROXY));
    const { name } = await body(c, GuestSignInBody);
    const current = c.get("user");
    if (current) {
      // Already signed in on this browser: just rename.
      const [u] = await db.update(schema.users).set({ name }).where(eq(schema.users.id, current.id)).returning();
      return c.json<MeResponse>(meResponse(u!));
    }
    const [user] = await db.insert(schema.users).values({ name }).returning();
    await startSession(c, deps, user!.id);
    return c.json<MeResponse>(meResponse(user!));
  });

  r.patch("/me", async (c) => {
    const me = requireUser(c);
    const patch = await body(c, UpdateMeBody);
    if (Object.keys(patch).length === 0) return c.json<MeResponse>(meResponse(me));
    const services = patch.services ? [...new Set(patch.services)] : undefined;
    const [u] = await db
      .update(schema.users)
      .set({ ...patch, ...(services && { services }) })
      .where(eq(schema.users.id, me.id))
      .returning();
    return c.json<MeResponse>(meResponse(u!));
  });

  r.post("/auth/email", async (c) => {
    emailIpLimit.check(clientIp(c, env.TRUST_PROXY), "Too many sign-in emails. Try again in a few minutes.");
    const { email } = await body(c, EmailSignInBody);
    emailAddrLimit.check(email, "We just sent a link to that address. Check your inbox (and spam).");
    const token = randomToken();
    await db.insert(schema.magicLinks).values({
      tokenHash: sha256(token),
      email,
      requestedBy: c.get("user")?.id ?? null,
      expiresAt: new Date(Date.now() + MAGIC_LINK_TTL_MS),
    });
    const link = `${env.APP_URL.replace(/\/$/, "")}/api/auth/verify?token=${encodeURIComponent(token)}`;
    await mailer.sendMagicLink(email, link);
    const res: EmailSignInResponse = { ok: true };
    if (!mailer.delivers && env.NODE_ENV !== "production") res.devLink = link;
    return c.json(res);
  });

  r.get("/auth/verify", async (c) => {
    const home = env.APP_URL.replace(/\/$/, "");
    const token = c.req.query("token") ?? "";
    const result = await db.transaction(async (tx) => {
      const [link] = await tx
        .update(schema.magicLinks)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(schema.magicLinks.tokenHash, sha256(token)),
            isNull(schema.magicLinks.usedAt),
            gt(schema.magicLinks.expiresAt, new Date()),
          ),
        )
        .returning();
      if (!link) {
        const [stale] = await tx.select().from(schema.magicLinks).where(eq(schema.magicLinks.tokenHash, sha256(token)));
        return { error: stale ? "expired" : "invalid" } as const;
      }

      const [account] = await tx.select().from(schema.users).where(eq(schema.users.email, link.email));
      // The guest to upgrade: whoever is signed in here, else whoever asked for the link.
      let guest: typeof account | null = c.get("user");
      if (!guest && link.requestedBy) {
        [guest] = await tx.select().from(schema.users).where(eq(schema.users.id, link.requestedBy));
      }
      if (guest?.email) guest = null; // already an account; never merge accounts

      if (account) {
        if (guest && guest.id !== account.id) await mergeUsers(tx, guest.id, account.id);
        return { userId: account.id };
      }
      if (guest) {
        await tx.update(schema.users).set({ email: link.email }).where(eq(schema.users.id, guest.id));
        return { userId: guest.id };
      }
      const name = link.email.split("@")[0]!.replace(/[<>]/g, "").slice(0, 24) || "Movie fan";
      const [user] = await tx.insert(schema.users).values({ name, email: link.email }).returning();
      return { userId: user!.id };
    });

    if ("error" in result) return c.redirect(`${home}/?authError=${result.error}`);
    if (c.get("user")?.id !== result.userId) {
      await revokeSession(c, deps);
      await startSession(c, deps, result.userId); // overwrites the cookie
    }
    return c.redirect(`${home}/?signedIn=1`);
  });

  r.post("/auth/logout", async (c) => {
    await endSession(c, deps);
    return c.json({ ok: true });
  });

  return r;
}
