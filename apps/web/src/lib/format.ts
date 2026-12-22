import type { Movie, RoomState } from "@pickflix/shared";

export function runtime(min: number | null | undefined): string | null {
  if (!min) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h ${m.toString().padStart(2, "0")}m` : `${m}m`;
}

export function rating(r: number): string {
  return r ? r.toFixed(1) : "–";
}

export function movieMeta(m: Movie, opts: { genres?: number } = {}): string {
  const parts = [m.year?.toString(), runtime(m.runtime), m.rating ? `★ ${rating(m.rating)}` : null];
  if (opts.genres) parts.push(m.genres.slice(0, opts.genres).join(", ") || null);
  return parts.filter(Boolean).join(" · ");
}

export function memberName(room: RoomState, userId: string): string {
  if (userId === room.me.userId) return "you";
  return room.members.find((m) => m.userId === userId)?.name ?? "someone who left";
}

export function listNames(names: string[], max = 3): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length <= max) return `${names.slice(0, -1).join(", ")} & ${names.at(-1)}`;
  return `${names.slice(0, max).join(", ")} & ${names.length - max} more`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** Stable candy colour per person, so Sam is always mint. */
const CANDY = ["butter", "mint", "bubblegum", "soda", "cherry", "orange"] as const;
export type Candy = (typeof CANDY)[number];
export function candyFor(id: string): Candy {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return CANDY[Math.abs(h) % CANDY.length]!;
}

export function relativeDay(iso: string): string {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: days > 300 ? "numeric" : undefined });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
