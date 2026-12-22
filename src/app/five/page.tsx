import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { gameLd } from "@/lib/schema";
import { pageMeta } from "@/lib/meta";
import { GameAbout } from "@/components/GameAbout";
import { puzzleNumber, todayKey } from "@/lib/day";
import { fiveCard } from "@/lib/cards";
import { publicQuestions } from "@/lib/five";
import FiveGame from "./FiveGame";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  ...pageMeta("/five", "Daily Five: the daily wrestling trivia quiz · The Push", "Five wrestling trivia questions, fifteen seconds each. A new quiz every night, with a leaderboard."),
  // Alldle listing ownership: one code per game, read from that game's own page
  verification: { other: { "alldle-verify": "CyqXISN8heZO3F0WrUhXfOiJ1DmPsDJs" } },
};

export default async function FivePage() {
  const day = todayKey();
  return (
    <>
      <JsonLd data={gameLd("/five", "Daily Five", "Five wrestling trivia questions, fifteen seconds each, with a nightly leaderboard.")} />
      <FiveGame key={day} day={day} number={puzzleNumber(day)} questions={publicQuestions(await fiveCard(day))} />
      <GameAbout game="five" />
    </>
  );
}
