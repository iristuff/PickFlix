import { describe, expect, it } from "vitest";
import { countBorda, countRunoff, shortlistFromSwipes, validateBallot } from "./voting.js";

const A = 1, B = 2, C = 3, D = 4;

describe("validateBallot", () => {
  it("accepts a valid ranking", () => {
    expect(validateBallot([A, B], [A, B, C], 3)).toBeNull();
  });
  it("rejects empty, duplicate, too long, unknown", () => {
    expect(validateBallot([], [A], 3)).toMatch(/at least one/);
    expect(validateBallot([A, A], [A, B], 3)).toMatch(/once/);
    expect(validateBallot([A, B, C], [A, B, C], 2)).toMatch(/up to 2/);
    expect(validateBallot([A, B], [A], 3)).toMatch(/up to 1 movie\./);
    expect(validateBallot([D], [A, B], 3)).toMatch(/ballot/);
  });
});

describe("countBorda", () => {
  it("scores 3/2/1 and includes unranked candidates", () => {
    const r = countBorda([[A, B, C], [B, A, C], [A, C, B]], [A, B, C, D], 3);
    expect(r.winner).toBe(A);
    expect(r.standings.map((s) => [s.tmdbId, s.points])).toEqual([[A, 8], [B, 6], [C, 4], [D, 0]]);
    expect(r.standings[0]!.rankCounts).toEqual([2, 1, 0]);
    expect(r.tieBreak).toBeNull();
  });

  it("breaks a points tie by first choices", () => {
    // A: 3+3+1 = 7 (2 firsts) ; B: 2+2+3 = 7 (1 first) → A
    const r = countBorda([[A, B, C], [A, B, C], [B, C, A]], [A, B, C], 3);
    expect(r.standings.map((s) => [s.tmdbId, s.points])).toEqual([[A, 7], [B, 7], [C, 4]]);
    expect(r.tieBreak).toBe("first-choices");
  });

  it("falls back to TMDB rating, then lowest id", () => {
    expect(countBorda([[A], [B]], [A, B], 3, { [A]: 6.1, [B]: 7.9 })).toMatchObject({ winner: B, tieBreak: "tmdb-rating" });
    expect(countBorda([[B], [A]], [A, B], 3)).toMatchObject({ winner: A, tieBreak: "coin-flip" });
  });

  it("handles a single candidate", () => {
    expect(countBorda([], [C], 3)).toMatchObject({ winner: C, tieBreak: null });
  });
});

describe("countRunoff", () => {
  it("elects a first-round majority", () => {
    const r = countRunoff([[A], [A], [B]], [A, B], 3);
    expect(r.winner).toBe(A);
    expect(r.rounds).toHaveLength(1);
  });

  it("redistributes eliminated votes (differs from Borda)", () => {
    // first choices: A 2, B 2, C 1 → C out, its ballot goes to B → B 3/5.
    const ballots = [[A, C], [A, C], [B, A], [B, A], [C, B]];
    const r = countRunoff(ballots, [A, B, C], 3);
    expect(r.winner).toBe(B);
    expect(r.rounds![0]!.eliminated).toBe(C);
    expect(r.standings.map((s) => s.tmdbId)).toEqual([B, A, C]);
  });

  it("counts exhausted ballots and still finishes", () => {
    const r = countRunoff([[A], [B], [C, A]], [A, B, C], 3, { [B]: 9 });
    expect(r.winner).toBeDefined();
    expect(r.rounds!.at(-1)!.eliminated).toBeNull();
  });

  it("records a tie-break in the final head-to-head", () => {
    const r = countRunoff([[A, B], [B, A]], [A, B], 3, { [A]: 5, [B]: 8 });
    expect(r.winner).toBe(B);
    expect(r.tieBreak).toBe("tmdb-rating");
  });
});

describe("shortlistFromSwipes", () => {
  it("keeps the most-liked, drops unliked, respects size", () => {
    const swipes = [
      { tmdbId: A, liked: true }, { tmdbId: A, liked: true },
      { tmdbId: B, liked: true }, { tmdbId: B, liked: false },
      { tmdbId: C, liked: false }, { tmdbId: C, liked: false },
      { tmdbId: D, liked: true }, { tmdbId: D, liked: true },
    ];
    const { shortlist, tally } = shortlistFromSwipes([A, B, C, D], swipes, 2, { [D]: 9 });
    expect(shortlist).toEqual([D, A]);
    expect(tally.find((t) => t.tmdbId === C)).toEqual({ tmdbId: C, likes: 0, swipes: 2 });
  });

  it("always yields at least two when possible", () => {
    const { shortlist } = shortlistFromSwipes([A, B, C], [{ tmdbId: B, liked: true }], 6);
    expect(shortlist).toHaveLength(2);
    expect(shortlist[0]).toBe(B);
  });
});

import { funRoomName, rematchName } from "./names.js";
describe("room names", () => {
  it("personalises with the host's first name", () => {
    const n = funRoomName("Maya Lee", new Date(2026, 11, 18, 20), () => 0);
    expect(n).toBe("Maya's Friday Showdown");
  });
  it("numbers rematches", () => {
    expect(rematchName("Rae's Popcorn Summit")).toBe("Rae's Popcorn Summit, Round 2");
    expect(rematchName("Rae's Popcorn Summit, Round 2")).toBe("Rae's Popcorn Summit, Round 3");
  });
});
