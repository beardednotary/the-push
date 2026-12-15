// The server's own score for a finished live game, recomputed from the raw answers; clients never
// send a score. Shared by the leaderboard (named, opt-in) and tonight's curve (every finisher).
import { scoreFive, type FiveAnswer } from "./five";
import { fiveCard, picksKey, ringCard } from "./cards";
import { ringOverrides } from "./disputes";
import { checkGuess, isRegion, type Region } from "./ring";
import { store } from "./store";
import { replay, wordleAnswer, wordleScore } from "./wordle";
import { hintedRarity } from "./scoring";
import { gauntletScore } from "./gauntlet";

export type BoardGame = "five" | "ring" | "wordle" | "gauntlet";
export const BOARD_GAMES: BoardGame[] = ["five", "ring", "wordle", "gauntlet"];

/** The Ring's region boards (jp) sit beside the main one; other games have none. */
export function regionOf(game: BoardGame, raw: unknown): Region | undefined {
  return game === "ring" && isRegion(raw) ? raw : undefined;
}

/** The score, or an error for a game that isn't over or doesn't add up. */
export async function boardScore(game: BoardGame, day: string, region: Region | undefined, body: Record<string, unknown>): Promise<{ score: number } | { error: string }> {
  if (game === "five") {
    const answers: FiveAnswer[] = Array.isArray(body.answers) ? body.answers.slice(0, 5) : [];
    // a human can't read and tap in under a third of a second
    const score = scoreFive(await fiveCard(day), answers.map((a) => ({ choice: a?.choice ?? null, ms: Math.max(300, Number(a?.ms) || 0), fifty: a?.fifty === true }))).score;
    return { score };
  }
  if (game === "wordle") {
    const guesses: number[] = Array.isArray(body.guesses) ? body.guesses.slice(0, 9).map(Number) : [];
    const { solvedIn, over, valid } = replay(guesses, await wordleAnswer(day));
    // a tap out ends the game early as a miss (score 0)
    if (!valid || !(over || (body.tapOut === true && guesses.length))) return { error: "game not over" };
    return { score: wordleScore(solvedIn) };
  }
  if (game === "gauntlet") {
    const rounds = Array.isArray(body.rounds) ? body.rounds.slice(0, 3) : [];
    return { score: (await gauntletScore(day, rounds)).score };
  }
  const cells: (number | null)[] = Array.isArray(body.cells) ? body.cells.slice(0, 9) : [];
  // hints taken per square (bit mask, see hintedRarity); a hinted square costs rarity
  const hints: number[] = Array.isArray(body.hints) ? body.hints.slice(0, 9).map((h: unknown) => Number(h) & 3) : [];
  const [grid, extra] = await Promise.all([ringCard(day, region), ringOverrides()]);
  const used = new Set<number>();
  let correct = 0;
  let rarity = 0;
  for (let c = 0; c < 9; c++) {
    const id = cells[c];
    const ok = id != null && !used.has(id) && checkGuess(grid, c, id, extra).correct;
    if (!ok) {
      rarity += 100;
      continue;
    }
    used.add(id);
    correct++;
    const hash = picksKey(day, region);
    const [picks, total] = await Promise.all([store.get(hash, `${c}:${id}`), store.get(hash, `${c}:total`)]);
    rarity += hintedRarity(total ? Math.round((100 * picks) / total) : 100, hints[c]);
  }
  return { score: correct * 1000 + (900 - rarity) };
}
