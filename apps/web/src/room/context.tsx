import type { ClientEvent, RoomResponse, RoomState } from "@pickflix/shared";
import { createContext, useCallback, useContext, useState } from "react";
import { errorMessage } from "../lib/api";
import { toast } from "../components/Toasts";

interface RoomCtx {
  room: RoomState;
  code: string;
  isHost: boolean;
  send: (e: ClientEvent) => void;
  /** Run a room mutation; applies the snapshot if the socket is down, toasts errors. Resolves true on success. */
  act: (fn: () => Promise<RoomResponse | { ok: true }>, success?: string) => Promise<boolean>;
  pending: boolean;
  openMovie: (tmdbId: number) => void;
}

const Ctx = createContext<RoomCtx | null>(null);

export function useRoom(): RoomCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRoom outside RoomProvider");
  return v;
}

export function RoomProvider({
  room,
  send,
  applySnapshot,
  openMovie,
  children,
}: {
  room: RoomState;
  send: (e: ClientEvent) => void;
  applySnapshot: (r: RoomState) => void;
  openMovie: (tmdbId: number) => void;
  children: React.ReactNode;
}) {
  const [pendingCount, setPending] = useState(0);
  const act = useCallback<RoomCtx["act"]>(
    async (fn, success) => {
      setPending((n) => n + 1);
      try {
        const res = await fn();
        if ("room" in res) applySnapshot(res.room);
        if (success) toast(success);
        return true;
      } catch (err) {
        toast(errorMessage(err), "error");
        return false;
      } finally {
        setPending((n) => n - 1);
      }
    },
    [applySnapshot],
  );
  return (
    <Ctx.Provider
      value={{ room, code: room.code, isHost: room.me.isHost, send, act, pending: pendingCount > 0, openMovie }}
    >
      {children}
    </Ctx.Provider>
  );
}
