import type { RoomState, ServerEvent } from "@pickflix/shared";

export interface Connection {
  userId: string;
  send(event: ServerEvent): void;
  close(code: number, reason: string): void;
}

type Renderer = (roomId: string, viewerIds: string[], online: Set<string>) => Promise<Map<string, RoomState>>;

/**
 * Tracks live WebSocket connections per room and pushes personalised
 * snapshots. Change notifications are coalesced per room so a burst of
 * swipes produces one broadcast, not dozens.
 */
export class RoomHub {
  private rooms = new Map<string, Set<Connection>>();
  private pending = new Map<string, NodeJS.Timeout>();
  private render: Renderer | null = null;

  constructor(private debounceMs = 40) {}

  setRenderer(r: Renderer) {
    this.render = r;
  }

  add(roomId: string, conn: Connection) {
    let set = this.rooms.get(roomId);
    if (!set) this.rooms.set(roomId, (set = new Set()));
    const wasOnline = this.isOnline(roomId, conn.userId);
    set.add(conn);
    // Newcomer always needs a snapshot; others only care if presence changed.
    if (wasOnline) void this.flushTo(roomId, [conn]);
    else this.notify(roomId);
  }

  remove(roomId: string, conn: Connection) {
    const set = this.rooms.get(roomId);
    if (!set?.delete(conn)) return;
    if (set.size === 0) this.rooms.delete(roomId);
    if (!this.isOnline(roomId, conn.userId)) this.notify(roomId);
  }

  online(roomId: string): Set<string> {
    return new Set([...(this.rooms.get(roomId) ?? [])].map((c) => c.userId));
  }

  private isOnline(roomId: string, userId: string) {
    for (const c of this.rooms.get(roomId) ?? []) if (c.userId === userId) return true;
    return false;
  }

  /** Schedule a fresh snapshot for everyone in the room. */
  notify(roomId: string) {
    if (!this.rooms.has(roomId) || this.pending.has(roomId)) return;
    this.pending.set(
      roomId,
      setTimeout(() => {
        this.pending.delete(roomId);
        void this.flushTo(roomId, [...(this.rooms.get(roomId) ?? [])]);
      }, this.debounceMs),
    );
  }

  private async flushTo(roomId: string, conns: Connection[]) {
    if (!this.render || conns.length === 0) return;
    try {
      const viewers = [...new Set(conns.map((c) => c.userId))];
      const states = await this.render(roomId, viewers, this.online(roomId));
      for (const c of conns) {
        const room = states.get(c.userId);
        if (room) c.send({ type: "state", room });
      }
    } catch (err) {
      console.error("hub render failed", err);
    }
  }

  broadcast(roomId: string, event: ServerEvent) {
    for (const c of this.rooms.get(roomId) ?? []) c.send(event);
  }

  sendTo(roomId: string, userId: string, event: ServerEvent) {
    for (const c of this.rooms.get(roomId) ?? []) if (c.userId === userId) c.send(event);
  }

  disconnect(roomId: string, userId: string, code: number, reason: string) {
    for (const c of [...(this.rooms.get(roomId) ?? [])]) {
      if (c.userId === userId) {
        c.close(code, reason);
        this.remove(roomId, c);
      }
    }
  }

  /** Waits for pending broadcasts (tests / shutdown). */
  async settle() {
    while (this.pending.size) await new Promise((r) => setTimeout(r, this.debounceMs));
  }

  closeAll() {
    for (const t of this.pending.values()) clearTimeout(t);
    this.pending.clear();
    for (const set of this.rooms.values()) for (const c of set) c.close(1001, "Server shutting down");
    this.rooms.clear();
  }
}
