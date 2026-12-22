import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().default(8787),
  DATABASE_URL: z.string().default("postgres://localhost:5432/pickflix"),
  /** TMDB v3 API key (32 hex chars) or v4 read access token. */
  TMDB_API_KEY: z.string().min(1, "TMDB_API_KEY is required"),
  /** Public origin of the web app; used to build magic links. */
  APP_URL: z.string().url().default("http://localhost:5173"),
  /** Resend (https://resend.com) key for magic-link email. Without it, links are logged. */
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default("PickFlix <onboarding@resend.dev>"),
  /** Directory of the built web app to serve (production). */
  WEB_DIST: z.string().optional(),
  /** Set when running behind a proxy that sets X-Forwarded-For (for rate limits). */
  TRUST_PROXY: z.coerce.boolean().default(false),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment:\n${lines.join("\n")}`);
  }
  return parsed.data;
}
