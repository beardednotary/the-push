// Pure scoring rules, safe to import from client code (no answer data here).

export const SECONDS_PER_QUESTION = 15;

export function pointsFor(correct: boolean, ms: number): number {
  if (!correct) return 0;
  const limit = SECONDS_PER_QUESTION * 1000;
  const left = Math.max(0, Math.min(limit, limit - ms));
  return 100 + Math.round((100 * left) / limit);
}

/** Immaculate Ring leaderboard score: squares first, then lower total rarity. */
export function ringBoardLabel(score: number): string {
  const squares = Math.floor((score + 100) / 1000);
  const rarity = 900 - (score - squares * 1000);
  return `${squares}/9 · ${rarity}`;
}

// Ring hints, per square: a bit mask. 1 = Ref's count, 2 = Tag in.
export const REF_HINT = 1;
export const TAG_HINT = 2;
export const HINT_AFTER_MISSES = 2; // hints unlock on a square after this many wrong guesses there
const HINT_COST = { [REF_HINT]: 20, [TAG_HINT]: 50 };

/** A filled square's rarity once its hints are paid for (lower is rarer; never above 100). */
export function hintedRarity(rarity: number, hints = 0): number {
  const cost = (hints & REF_HINT ? HINT_COST[REF_HINT] : 0) + (hints & TAG_HINT ? HINT_COST[TAG_HINT] : 0);
  return Math.min(100, rarity + cost);
}

/** Daily Five 50/50: two wrong options go, and the question is worth half. */
export function fiftyPoints(points: number, fifty?: boolean): number {
  return fifty ? Math.round(points / 2) : points;
}
