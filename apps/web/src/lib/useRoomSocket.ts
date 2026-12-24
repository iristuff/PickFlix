import { useCallback, useEffect, useRef, useState } from "react";
import { WS_CLOSE, type ClientEvent, type RoomState, type ServerEvent } from "@pickflix/shared";
import { api, ApiError } from "./api";

export type SocketStatus =
  | "connecting"
  | "open"
  | "reconnecting"
  | "unauthenticated"
  | "not-member"
  | "not-found"
  | "kicked";

export interface Reaction {
  id: number;
  userId: string;
  name: string;
  emoji: string;
}

interface Options {
  code: string;
  enabled: boolean;
  onRematch: (code: string) => void;
  initialRoom?: RoomState;
}

/** The socket URL: `VITE_WS_ORIGIN` in production (Render), else the page origin (Vite proxy in dev). */
export function wsUrl(
  code: string,
  ticket: string,
  envOrigin: string | undefined = import.meta.env.VITE_WS_ORIGIN as string | undefined,
  page: Pick<Location, "protocol" | "host"> = location,
): string {
  const env = envOrigin?.trim().replace(/\/$/, "");
  const origin = env || `${page.protocol === "https:" ? "wss:" : "ws:"}//${page.host}`;
  return `${origin}/api/rooms/${encodeURIComponent(code)}/ws?ticket=${encodeURIComponent(ticket)}`;
}

/** Exponential backoff from 0.6 s, capped at 15 s, plus up to 0.4 s of jitter. */
export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  return Math.min(15000, 600 * 2 ** attempt) + random() * 400;
}

/** Close codes the page has to act on; anything else is a blip worth retrying (null). */
export function closeStatus(code: number): SocketStatus | null {
  switch (code) {
    case WS_CLOSE.UNAUTHENTICATED:
      return "unauthenticated";
    case WS_CLOSE.NOT_MEMBER:
      return "not-member";
    case WS_CLOSE.NOT_FOUND:
      return "not-found";
    case WS_CLOSE.KICKED:
      return "kicked";
    default:
      return null;
  }
}

/**
 * Live room connection. The server pushes a full `state` snapshot on connect
 * and after every change; we render it as-is. Gets a fresh ticket before
 * every (re)connect and backs off exponentially on unexpected closes.
 */
export function useRoomSocket({ code, enabled, onRematch, initialRoom }: Options) {
  const [room, setRoom] = useState<RoomState | null>(initialRoom ?? null);
  const [status, setStatus] = useState<SocketStatus>("connecting");
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const onRematchRef = useRef(onRematch);
  onRematchRef.current = onRematch;

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let reactionId = 0;

    const scheduleRetry = () => {
      if (disposed) return;
      setStatus("reconnecting");
      const delay = reconnectDelay(attempt);
      attempt++;
      retryTimer = setTimeout(connect, delay);
    };

    async function connect() {
      if (disposed) return;
      let ticket: string;
      try {
        ticket = (await api.wsTicket(code)).ticket;
      } catch (err) {
        if (disposed) return;
        if (err instanceof ApiError) {
          if (err.status === 401) return setStatus("unauthenticated");
          if (err.status === 403) return setStatus("not-member");
          if (err.status === 404) return setStatus("not-found");
        }
        return scheduleRetry();
      }
      if (disposed) return;
      const ws = new WebSocket(wsUrl(code, ticket));
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setStatus("open");
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" } satisfies ClientEvent));
        }, 25000);
      };
      ws.onmessage = (ev) => {
        let msg: ServerEvent;
        try {
          msg = JSON.parse(String(ev.data)) as ServerEvent;
        } catch {
          return;
        }
        switch (msg.type) {
          case "state":
            setRoom(msg.room);
            break;
          case "reaction": {
            const r: Reaction = { id: ++reactionId, userId: msg.userId, name: msg.name, emoji: msg.emoji };
            setReactions((list) => [...list.slice(-24), r]);
            setTimeout(() => setReactions((list) => list.filter((x) => x.id !== r.id)), 3200);
            break;
          }
          case "rematch":
            onRematchRef.current(msg.code);
            break;
          case "kicked":
            setStatus("kicked");
            break;
          default:
            break;
        }
      };
      ws.onclose = (ev) => {
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = null;
        if (wsRef.current === ws) wsRef.current = null;
        if (disposed) return;
        const next = closeStatus(ev.code);
        if (next) return setStatus(next);
        return scheduleRetry();
      };
    }

    setStatus("connecting");
    void connect();

    // Come back fast when the tab wakes up or the network returns.
    const kick = () => {
      if (disposed || wsRef.current || document.visibilityState !== "visible") return;
      if (retryTimer) clearTimeout(retryTimer);
      attempt = 0;
      void connect();
    };
    window.addEventListener("online", kick);
    document.addEventListener("visibilitychange", kick);

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (pingTimer) clearInterval(pingTimer);
      window.removeEventListener("online", kick);
      document.removeEventListener("visibilitychange", kick);
      wsRef.current?.close(1000);
      wsRef.current = null;
    };
  }, [code, enabled]);

  const send = useCallback((event: ClientEvent) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event));
  }, []);

  /** Apply a snapshot from an HTTP response when the socket can't deliver one. */
  const applySnapshot = useCallback((next: RoomState) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) setRoom(next);
  }, []);

  return { room, status, reactions, send, applySnapshot, setRoom };
}
