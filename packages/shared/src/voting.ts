/**
 * Pure vote-counting. No I/O, fully deterministic, shared by server
 * (authoritative) and client (e.g. to explain results).
 *
 * A ballot is an array of tmdbIds, best first.
 */
import type { BordaStanding, RunoffRound, SwipeTally, TieBreak } from "./domain.js";

export type Ballot = readonly number[];
export type Ratings = Readonly<Record<number, number>>;

/* ------------------------------------------------------------------ */
/* Ballot validation                                                   */
/* ------------------------------------------------------------------ */

/** Returns an error message, or null when the ballot is valid. */
export function validateBallot(
  rankings: readonly number[],
  candidates: readonly number[],
  maxRanks: number,
): string | null {
  const limit = Math.min(maxRanks, candidates.length);
  if (rankings.length === 0) return "Rank at least one movie.";
  if (rankings.length > limit) return `You can rank up to ${limit} movie${limit === 1 ? "" : "s"}.`;
  if (new Set(rankings).size !== rankings.length) return "Each movie can only be ranked once.";
  const allowed = new Set(candidates);
  if (rankings.some((id) => !allowed.has(id))) return "That movie isn't on the ballot.";
  return null;
}

/* ------------------------------------------------------------------ */
/* Borda (ranked points)                                               */
/* ------------------------------------------------------------------ */

interface Tally {
  tmdbId: number;
  points: number;
  rankCounts: number[];
}

function tallyBorda(ballots: readonly Ballot[], candidates: readonly number[], maxRanks: number) {
  const byId = new Map<number, Tally>();
  for (const id of candidates) {
    byId.set(id, { tmdbId: id, points: 0, rankCounts: Array<number>(maxRanks).fill(0) });
  }
  for (const ballot of ballots) {
    ballot.slice(0, maxRanks).forEach((id, i) => {
      const t = byId.get(id);
      if (!t) return; // ignore non-candidates defensively
      t.points += maxRanks - i;
      t.rankCounts[i] = (t.rankCounts[i] ?? 0) + 1;
    });
  }
  return byId;
}

/** Compares two tallies; returns sort diff and the stage that decided it. */
function compareTallies(
  a: Tally,
  b: Tally,
  ratings: Ratings,
): { diff: number; stage: Exclude<TieBreak, null> | "primary" } {
  if (a.points !== b.points) return { diff: b.points - a.points, stage: "primary" };
  const a1 = a.rankCounts[0] ?? 0;
  const b1 = b.rankCounts[0] ?? 0;
  if (a1 !== b1) return { diff: b1 - a1, stage: "first-choices" };
  for (let i = 1; i < a.rankCounts.length; i++) {
    const ai = a.rankCounts[i] ?? 0;
    const bi = b.rankCounts[i] ?? 0;
    if (ai !== bi) return { diff: bi - ai, stage: "rank-counts" };
  }
  const ar = ratings[a.tmdbId] ?? 0;
  const br = ratings[b.tmdbId] ?? 0;
  if (ar !== br) return { diff: br - ar, stage: "tmdb-rating" };
  return { diff: a.tmdbId - b.tmdbId, stage: "coin-flip" };
}

export interface CountResult {
  winner: number;
  standings: BordaStanding[];
  tieBreak: TieBreak;
  rounds: RunoffRound[] | null;
}

export function countBorda(
  ballots: readonly Ballot[],
  candidates: readonly number[],
  maxRanks: number,
  ratings: Ratings = {},
): CountResult {
  if (candidates.length === 0) throw new Error("No candidates");
  const tallies = [...tallyBorda(ballots, candidates, maxRanks).values()].sort(
    (a, b) => compareTallies(a, b, ratings).diff,
  );
  const [first, second] = tallies;
  let tieBreak: TieBreak = null;
  if (first && second) {
    const { stage } = compareTallies(first, second, ratings);
    tieBreak = stage === "primary" ? null : stage;
  }
  return {
    winner: first!.tmdbId,
    standings: tallies.map((t, i) => ({ ...t, position: i + 1 })),
    tieBreak,
    rounds: null,
  };
}

/* ------------------------------------------------------------------ */
/* Instant runoff                                                      */
/* ------------------------------------------------------------------ */

/**
 * Each round, every ballot counts for its highest-ranked movie still in
 * the race. A movie with more than half of the non-exhausted ballots
 * wins. Otherwise the movie with the fewest votes is eliminated; ties
 * for last are broken by Borda order (worst Borda standing goes).
 */
export function countRunoff(
  ballots: readonly Ballot[],
  candidates: readonly number[],
  maxRanks: number,
  ratings: Ratings = {},
): CountResult {
  if (candidates.length === 0) throw new Error("No candidates");
  const borda = countBorda(ballots, candidates, maxRanks, ratings);
  const bordaIndex = new Map(borda.standings.map((s, i) => [s.tmdbId, i]));
  const bordaTally = new Map(borda.standings.map((s) => [s.tmdbId, s]));
  const byBorda = (a: number, b: number) => bordaIndex.get(a)! - bordaIndex.get(b)!;

  const remaining = new Set(candidates);
  const rounds: RunoffRound[] = [];
  const eliminatedOrder: number[] = [];
  let winner: number | null = null;
  let tieBreak: TieBreak = null;

  while (winner === null) {
    const votes = new Map<number, number>([...remaining].map((id) => [id, 0]));
    let exhausted = 0;
    for (const ballot of ballots) {
      const choice = ballot.slice(0, maxRanks).find((id) => remaining.has(id));
      if (choice === undefined) exhausted++;
      else votes.set(choice, votes.get(choice)! + 1);
    }
    const active = ballots.length - exhausted;
    const tally = [...votes.entries()]
      .map(([tmdbId, v]) => ({ tmdbId, votes: v }))
      .sort((a, b) => b.votes - a.votes || byBorda(a.tmdbId, b.tmdbId));
    const top = tally[0]!;

    if (remaining.size === 1 || (active > 0 && top.votes * 2 > active) || active === 0) {
      winner = top.tmdbId;
      rounds.push({ tally, eliminated: null, exhausted });
      const runnerUp = tally[1];
      if (runnerUp && runnerUp.votes === top.votes) {
        tieBreak = bordaTieStage(top.tmdbId, runnerUp.tmdbId);
      }
      break;
    }

    const lowestVotes = tally[tally.length - 1]!.votes;
    const lowest = tally.filter((t) => t.votes === lowestVotes).map((t) => t.tmdbId);
    const out = lowest.sort(byBorda)[lowest.length - 1]!;
    rounds.push({ tally, eliminated: out, exhausted });
    remaining.delete(out);
    eliminatedOrder.push(out);

    // Final head-to-head decided by a tie on votes → record why.
    if (remaining.size === 1 && lowest.length > 1) {
      const survivor = [...remaining][0]!;
      tieBreak = bordaTieStage(survivor, out);
    }
  }

  function bordaTieStage(a: number, b: number): TieBreak {
    const { stage } = compareTallies(bordaTally.get(a)!, bordaTally.get(b)!, ratings);
    return stage === "primary" ? "borda-points" : stage;
  }

  const finalRound = rounds[rounds.length - 1]!;
  const order = [
    ...finalRound.tally.map((t) => t.tmdbId),
    ...eliminatedOrder.slice().reverse(),
  ];
  const standings = order.map((id, i) => {
    const t = bordaTally.get(id)!;
    return { tmdbId: id, points: t.points, rankCounts: t.rankCounts, position: i + 1 };
  });

  return { winner, standings, tieBreak, rounds };
}

/* ------------------------------------------------------------------ */
/* Swipe shortlist                                                     */
/* ------------------------------------------------------------------ */

export interface Swipe {
  tmdbId: number;
  liked: boolean;
}

/**
 * Ranks the pool by share of 👍, then raw 👍, then TMDB rating, and keeps
 * the top `size`. Movies nobody liked are dropped, but the shortlist
 * always has at least two movies when the pool does.
 */
export function shortlistFromSwipes(
  pool: readonly number[],
  swipes: readonly Swipe[],
  size: number,
  ratings: Ratings = {},
): { shortlist: number[]; tally: SwipeTally[] } {
  const tallyById = new Map<number, SwipeTally>(
    pool.map((id) => [id, { tmdbId: id, likes: 0, swipes: 0 }]),
  );
  for (const s of swipes) {
    const t = tallyById.get(s.tmdbId);
    if (!t) continue;
    t.swipes++;
    if (s.liked) t.likes++;
  }
  const ratio = (t: SwipeTally) => (t.swipes === 0 ? 0 : t.likes / t.swipes);
  const tally = [...tallyById.values()].sort(
    (a, b) =>
      ratio(b) - ratio(a) ||
      b.likes - a.likes ||
      (ratings[b.tmdbId] ?? 0) - (ratings[a.tmdbId] ?? 0) ||
      a.tmdbId - b.tmdbId,
  );
  const liked = tally.filter((t) => t.likes > 0).slice(0, size);
  const minimum = Math.min(2, pool.length);
  const shortlist = liked.map((t) => t.tmdbId);
  for (const t of tally) {
    if (shortlist.length >= minimum) break;
    if (!shortlist.includes(t.tmdbId)) shortlist.push(t.tmdbId);
  }
  return { shortlist, tally };
}
