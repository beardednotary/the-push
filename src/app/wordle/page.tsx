import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { gameLd } from "@/lib/schema";
import { pageMeta } from "@/lib/meta";
import { GameAbout } from "@/components/GameAbout";
import { puzzleNumber, todayKey } from "@/lib/day";
import WordleGame from "./WordleGame";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMeta(
  "/wordle",
  "Wrestling Wordle: guess the wrestler · The Push",
  "Guess the mystery wrestler in eight tries. Every guess shows promotions, era, world titles and more. New wrestler every night.",
);

// the answer never ships with the page: guesses are checked by /api/wordle/guess
export default function WordlePage() {
  const day = todayKey();
  return (
    <>
      <JsonLd data={gameLd("/wordle", "Wrestling Wordle", "Guess the mystery wrestler in eight tries. Every guess shows promotions, era, world titles and more.")} />
      <WordleGame key={day} day={day} number={puzzleNumber(day)} />
      <GameAbout game="wordle" />
    </>
  );
}
