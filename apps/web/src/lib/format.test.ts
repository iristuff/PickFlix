import type { RoomState } from "@pickflix/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initials, listNames, memberName, plural, rating, relativeDay, runtime, toneFor } from "./format";

describe("runtime", () => {
  it("formats minutes as hours and padded minutes", () => {
    expect(runtime(142)).toBe("2h 22m");
    expect(runtime(60)).toBe("1h 00m");
    expect(runtime(45)).toBe("45m");
  });
  it("hides missing or zero runtimes", () => {
    expect(runtime(null)).toBeNull();
    expect(runtime(undefined)).toBeNull();
    expect(runtime(0)).toBeNull();
  });
});

describe("rating", () => {
  it("keeps one decimal and shows a dash for unrated films", () => {
    expect(rating(7.456)).toBe("7.5");
    expect(rating(0)).toBe("–");
  });
});

describe("listNames", () => {
  it("joins names the way people say them", () => {
    expect(listNames([])).toBe("");
    expect(listNames(["Maya"])).toBe("Maya");
    expect(listNames(["Maya", "Sam"])).toBe("Maya & Sam");
    expect(listNames(["Maya", "Sam", "Jo"])).toBe("Maya, Sam & Jo");
  });
  it("counts the rest past the limit", () => {
    expect(listNames(["A", "B", "C", "D", "E"])).toBe("A, B, C & 2 more");
    expect(listNames(["A", "B", "C"], 2)).toBe("A, B & 1 more");
  });
});

describe("initials", () => {
  it("takes up to two initials, uppercased", () => {
    expect(initials("maya lopez")).toBe("ML");
    expect(initials("  Sam ")).toBe("S");
    expect(initials("Ana Maria Ruiz")).toBe("AM");
  });
  it("falls back to a question mark", () => {
    expect(initials("   ")).toBe("?");
  });
});

describe("toneFor", () => {
  it("is stable for an id and always a known tone", () => {
    const ids = ["u1", "u2", "abc", "a-much-longer-user-id-0001", ""];
    for (const id of ids) {
      expect(toneFor(id)).toBe(toneFor(id));
      expect(["brass", "rose", "paper", "plum"]).toContain(toneFor(id));
    }
  });
});

describe("plural", () => {
  it("picks the singular only for exactly one", () => {
    expect(plural(1, "movie")).toBe("1 movie");
    expect(plural(0, "movie")).toBe("0 movies");
    expect(plural(3, "person", "people")).toBe("3 people");
  });
});

describe("memberName", () => {
  const room = {
    me: { userId: "me" },
    members: [{ userId: "u2", name: "Sam" }],
  } as unknown as RoomState;
  it("names you, members, and people who left", () => {
    expect(memberName(room, "me")).toBe("you");
    expect(memberName(room, "u2")).toBe("Sam");
    expect(memberName(room, "gone")).toBe("someone who left");
  });
});

describe("relativeDay", () => {
  afterEach(() => vi.useRealTimers());
  it("says today, yesterday, then dates", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-23T18:00:00"));
    expect(relativeDay("2026-12-23T09:00:00")).toBe("Today");
    expect(relativeDay("2026-12-22T09:00:00")).toBe("Yesterday");
    expect(relativeDay("2026-12-19T09:00:00")).toBe(new Date("2026-12-19T09:00:00").toLocaleDateString(undefined, { weekday: "long" }));
    expect(relativeDay("2026-11-01T09:00:00")).toBe(
      new Date("2026-11-01T09:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    );
  });
});
