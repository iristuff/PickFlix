import { WS_CLOSE } from "@pickflix/shared";
import { describe, expect, it } from "vitest";
import { closeStatus, reconnectDelay, wsUrl } from "./useRoomSocket";

describe("reconnectDelay", () => {
  it("doubles from 0.6 s and caps at 15 s", () => {
    const none = () => 0;
    expect([0, 1, 2, 3, 4, 5, 10].map((n) => reconnectDelay(n, none))).toEqual([600, 1200, 2400, 4800, 9600, 15000, 15000]);
  });
  it("adds under 0.4 s of jitter", () => {
    expect(reconnectDelay(0, () => 0.999)).toBeCloseTo(999.6);
  });
});

describe("closeStatus", () => {
  it("maps the server's close codes to page states", () => {
    expect(closeStatus(WS_CLOSE.UNAUTHENTICATED)).toBe("unauthenticated");
    expect(closeStatus(WS_CLOSE.NOT_MEMBER)).toBe("not-member");
    expect(closeStatus(WS_CLOSE.NOT_FOUND)).toBe("not-found");
    expect(closeStatus(WS_CLOSE.KICKED)).toBe("kicked");
  });
  it("retries everything else", () => {
    for (const code of [1000, 1001, 1006, 1011, 4000]) expect(closeStatus(code)).toBeNull();
  });
});

describe("wsUrl", () => {
  const page = { protocol: "https:", host: "pickflix.example" };
  it("uses the configured origin and drops a trailing slash", () => {
    expect(wsUrl("K7QX2M", "t1", "wss://api.example/ ", page)).toBe("wss://api.example/api/rooms/K7QX2M/ws?ticket=t1");
  });
  it("falls back to the page origin with the matching scheme", () => {
    expect(wsUrl("K7QX2M", "t1", "", page)).toBe("wss://pickflix.example/api/rooms/K7QX2M/ws?ticket=t1");
    expect(wsUrl("K7QX2M", "t1", undefined, { protocol: "http:", host: "localhost:5173" })).toBe(
      "ws://localhost:5173/api/rooms/K7QX2M/ws?ticket=t1",
    );
  });
  it("encodes the ticket", () => {
    expect(wsUrl("K7QX2M", "a+b/c=", "wss://x", page)).toBe("wss://x/api/rooms/K7QX2M/ws?ticket=a%2Bb%2Fc%3D");
  });
});
