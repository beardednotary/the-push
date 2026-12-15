// Tonight's curve: every finisher's score for tonight's card, named or not, so the results
// screen can say "better than 62% of tonight's players" without anyone posting to the board.
// First finish only: a second device or a cleared cache can't improve it.
import type { BoardGame } from "./boardScore";
import type { Region } from "./ring";
import { store } from "./store";

export const curveKey = (game: BoardGame, day: string, region?: Region) => (region ? `all:${game}:${region}:${day}` : `all:${game}:${day}`);

export interface Bar {
  label: string;
  n: number;
  mine: boolean;
}
export interface Curve {
  of: number; // finishers tonight, you included
  better: number | null; // % of the others you beat; null when you're the first
  bars: Bar[];
  unit: string; // what the bars count, under the chart
}

/** Which bar a score falls in, and every bar's label, per game. */
function bucketsFor(game: BoardGame, scores: number[]): { labels: string[]; unit: string; at: (s: number) => number } {
  if (game === "wordle") {
    // score is 9 - guesses, 0 for a miss: bars read 1..8 guesses, then X
    return { labels: ["1", "2", "3", "4", "5", "6", "7", "8", "X"], unit: "guesses", at: (s) => (s > 0 ? 9 - s - 1 : 8) };
  }
  if (game === "ring") {
    // squares first (see ringBoardLabel)
    return { labels: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], unit: "squares filled", at: (s) => Math.max(0, Math.min(9, Math.floor((s + 100) / 1000))) };
  }
  if (game === "five") {
    return { labels: ["0-199", "200-399", "400-599", "600-799", "800+"], unit: "points", at: (s) => Math.max(0, Math.min(4, Math.floor(s / 200))) };
  }
  // the Gauntlet: eight even bands up to tonight's best
  const top = Math.max(7, ...scores);
  const width = Math.ceil((top + 1) / 8);
  const labels = Array.from({ length: 8 }, (_, i) => (width === 1 ? String(i) : `${i * width}-${i * width + width - 1}`));
  return { labels, unit: "points", at: (s) => Math.max(0, Math.min(7, Math.floor(s / width))) };
}

/** Record a finisher's first score tonight (later ones are ignored). */
export async function recordFinish(game: BoardGame, day: string, region: Region | undefined, id: string, score: number) {
  const key = curveKey(game, day, region);
  if ((await store.rank(key, id)) === null) await store.submit(key, id, score);
}

export async function hasFinished(game: BoardGame, day: string, region: Region | undefined, id: string): Promise<boolean> {
  return (await store.rank(curveKey(game, day, region), id)) !== null;
}

/** Tonight's curve as one player sees it, or null if they haven't finished. */
export async function curveFor(game: BoardGame, day: string, region: Region | undefined, id: string): Promise<Curve | null> {
  const all = await store.all(curveKey(game, day, region));
  const me = all.find((e) => e.member === id);
  if (!me) return null;
  const scores = all.map((e) => e.score);
  const { labels, unit, at } = bucketsFor(game, scores);
  const counts = labels.map(() => 0);
  for (const s of scores) counts[at(s)]++;
  const mine = at(me.score);
  const below = scores.filter((s) => s < me.score).length;
  return {
    of: all.length,
    better: all.length > 1 ? Math.round((100 * below) / (all.length - 1)) : null,
    bars: labels.map((label, i) => ({ label, n: counts[i], mine: i === mine })),
    unit,
  };
}
