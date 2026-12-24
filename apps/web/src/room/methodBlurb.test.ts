import { describe, expect, it } from "vitest";
import { methodBlurb } from "./Settings";

describe("methodBlurb", () => {
  it("uses the room's rank count by default", () => {
    expect(methodBlurb({ votingMethod: "borda", maxRanks: 3 })).toBe("Rank your top 3. 1st = 3 pts, 2nd = 2 pts, 3rd = 1 pt. Most points wins.");
  });
  it("says top 2 on a two-movie ballot, with points still counted from the room setting", () => {
    expect(methodBlurb({ votingMethod: "borda", maxRanks: 3 }, 2)).toBe("Rank your top 2. 1st = 3 pts, 2nd = 2 pts. Most points wins.");
  });
  it("handles a single pick and runoff", () => {
    expect(methodBlurb({ votingMethod: "borda", maxRanks: 1 }, 1)).toBe("Pick your favorite. 1st = 1 pt. Most points wins.");
    expect(methodBlurb({ votingMethod: "runoff", maxRanks: 5 }, 2)).toMatch(/^Rank your top 2\. The movie with the fewest/);
  });
});
