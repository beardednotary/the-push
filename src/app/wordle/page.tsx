import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { gameLd } from "@/lib/schema";
import { pageMeta } from "@/lib/meta";
import { GameAbout } from "@/components/GameAbout";
import { puzzleNumber, todayKey } from "@/lib/day";
import { exampleRow, starters, wordleAnswer } from "@/lib/wordle";
import WordleGame from "./WordleGame";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  ...pageMeta(
    "/wordle",
    "Wrestling Wordle: guess the wrestler · The Push",
    "Guess the mystery wrestler in eight tries. Every guess shows promotions, era, world titles and more. New wrestler every night.",
  ),
  // Alldle listing ownership: one code per game, read from that game's own page
  verification: { other: { "alldle-verify": "oxtj05nOQltGIo7pGnjMc6vii2YY3nYi" } },
};

// the answer never ships with the page: guesses are checked by /api/wordle/guess
// (starters leave the answer out, which only tells a player three names it isn't)
export default async function WordlePage() {
  const day = todayKey();
  const answer = await wordleAnswer(day);
  return (
    <>
      <JsonLd data={gameLd("/wordle", "Wrestling Wordle", "Guess the mystery wrestler in eight tries. Every guess shows promotions, era, world titles and more.")} />
      <WordleGame key={day} day={day} number={puzzleNumber(day)} starters={starters(day, answer.id)} example={exampleRow(day)} />
      <GameAbout game="wordle" />
    </>
  );
}
