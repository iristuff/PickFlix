import type { RoomState } from "@pickflix/shared";

/** Route chunks, shared by the router and the pages that warm them up. */
export const loadRoom = () => import("../pages/Room");

// Hand off the creation response in memory so refresh/back uses the normal join flow.
let justCreated: RoomState | undefined;

export function stageCreatedRoom(room: RoomState) {
  justCreated = room;
  setTimeout(() => clearCreatedRoom(room), 5000);
}

export function getCreatedRoom(code: string, userId: string | undefined) {
  if (justCreated?.code === code && justCreated.me.userId === userId) return justCreated;
}

export function clearCreatedRoom(room: RoomState) {
  if (justCreated === room) justCreated = undefined;
}

/** Fetch a chunk when the browser is idle, so the next screen never waits on the network. */
export function whenIdle(fn: () => void) {
  const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
  idle(() => fn());
}
