import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { gameLd } from "@/lib/schema";
import { pageMeta } from "@/lib/meta";
import { GameAbout } from "@/components/GameAbout";
import { puzzleNumber, todayKey } from "@/lib/day";
import { ringCard } from "@/lib/cards";
import RingGame from "./RingGame";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  ...pageMeta("/ring", "Immaculate Ring: the daily wrestling grid game · The Push", "A daily wrestling grid: name a wrestler who fits each row and column. Nine squares, nine guesses, rarer picks score higher. New grid every night."),
  // Alldle listing ownership: one code per game, read from that game's own page
  verification: { other: { "alldle-verify": "yINUNvcwm9tukLhJqiKvz5PesjPVZDwk" } },
};

export default async function RingPage() {
  const day = todayKey();
  const grid = await ringCard(day);
  const side = ({ id, label, detail }: { id: string; label: string; detail: string }) => ({ id, label, detail });
  return (
    <>
      <JsonLd data={gameLd("/ring", "Immaculate Ring", "A daily wrestling grid: name a wrestler who fits each row and column. Nine squares, nine guesses, rarer picks score higher.")} />
      <RingGame key={day} day={day} number={puzzleNumber(day)} rows={grid.rows.map(side)} cols={grid.cols.map(side)} />
      <GameAbout game="ring" />
    </>
  );
}
