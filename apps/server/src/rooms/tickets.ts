import { randomToken } from "../lib/util.js";

/** Single-use, short-lived tickets for opening a room socket cross-origin. */
export class TicketStore {
  private tickets = new Map<string, { userId: string; code: string; expires: number }>();
  constructor(private ttlMs = 60_000) {}

  issue(userId: string, code: string): string {
    const now = Date.now();
    if (this.tickets.size > 5_000) for (const [k, v] of this.tickets) if (v.expires <= now) this.tickets.delete(k);
    const ticket = randomToken();
    this.tickets.set(ticket, { userId, code: code.toUpperCase(), expires: now + this.ttlMs });
    return ticket;
  }

  /** Returns the userId if the ticket is valid for this room; always consumes it. */
  redeem(ticket: string, code: string): string | null {
    const t = this.tickets.get(ticket);
    this.tickets.delete(ticket);
    if (!t || t.expires <= Date.now() || t.code !== code.toUpperCase()) return null;
    return t.userId;
  }
}
