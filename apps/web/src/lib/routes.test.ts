import { DEFAULT_ROOM_SETTINGS, type RoomState } from "@pickflix/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearCreatedRoom, getCreatedRoom, stageCreatedRoom } from "./routes";

function createdRoom(code: string): RoomState {
  return {
    code,
    status: "lobby",
    hostId: "host",
    groupId: "group",
    settings: DEFAULT_ROOM_SETTINGS,
    createdAt: "2026-12-24T00:00:00Z",
    members: [],
    pool: [],
    candidates: [],
    phaseEndsAt: null,
    results: null,
    nextRoomCode: null,
    me: { userId: "host", isHost: true, swipes: {}, ballot: null },
  };
}

describe("created-room handoff", () => {
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("only seeds the matching room and viewer, then clears on commit", () => {
    vi.useFakeTimers();
    const room = createdRoom("K7QX2M");
    stageCreatedRoom(room);

    expect(getCreatedRoom(room.code, "other")).toBeUndefined();
    expect(getCreatedRoom("H5MT8D", "host")).toBeUndefined();
    expect(getCreatedRoom(room.code, "host")).toBe(room);
    clearCreatedRoom(room);
    expect(getCreatedRoom(room.code, "host")).toBeUndefined();
  });

  it("expires unused snapshots without clearing a newer handoff", () => {
    vi.useFakeTimers();
    const room = createdRoom("K7QX2M");
    const next = createdRoom("H5MT8D");
    stageCreatedRoom(room);
    vi.advanceTimersByTime(1000);
    stageCreatedRoom(next);
    vi.advanceTimersByTime(4000);
    expect(getCreatedRoom(next.code, "host")).toBe(next);
    vi.advanceTimersByTime(1000);
    expect(getCreatedRoom(next.code, "host")).toBeUndefined();
  });
});
