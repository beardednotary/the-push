import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";
import { GameAbout } from "@/components/GameAbout";
import { puzzleNumber, todayKey } from "@/lib/day";
import { fiveCard } from "@/lib/cards";
import { publicQuestions } from "@/lib/five";
import FiveGame from "./FiveGame";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMeta("/five", "Daily Five: the daily wrestling trivia quiz · The Push", "Five wrestling trivia questions, fifteen seconds each. A new quiz every night, with a leaderboard.");

export default async function FivePage() {
  const day = todayKey();
  return (
    <>
      <FiveGame key={day} day={day} number={puzzleNumber(day)} questions={publicQuestions(await fiveCard(day))} />
      <GameAbout game="five" />
    </>
  );
}
