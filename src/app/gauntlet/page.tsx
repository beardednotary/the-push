import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";
import { puzzleNumber, todayKey } from "@/lib/day";
import { gauntletRounds } from "@/lib/gauntlet";
import GauntletGame from "./GauntletGame";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMeta(
  "/gauntlet",
  "The Gauntlet: name them all · The Push",
  "Three rounds, sixty seconds each: name every wrestler who fits the category. One wrong name ends the round. New categories every night.",
);

// only the questions and how many names fit ship with the page; names are checked by /api/gauntlet/guess
export default async function GauntletPage() {
  const day = todayKey();
  return <GauntletGame key={day} day={day} number={puzzleNumber(day)} rounds={await gauntletRounds(day)} />;
}
