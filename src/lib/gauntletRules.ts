// The Gauntlet's rules, safe to import from the browser (lib/gauntlet pulls in the whole wrestler data).
export const ROUNDS = 3;
export const ROUND_SECONDS = 60;
/** Clearing a round (every name in it) is worth this many extra points. */
export const CLEAR_BONUS = 5;

export interface Round {
  id: string;
  prompt: string;
  detail: string;
  count: number; // names to find
}
