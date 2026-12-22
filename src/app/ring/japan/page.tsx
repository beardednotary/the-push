import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { gameLd } from "@/lib/schema";
import { pageMeta } from "@/lib/meta";
import { GameAbout } from "@/components/GameAbout";
import { puzzleNumber, todayKey } from "@/lib/day";
import { ringCard } from "@/lib/cards";
import RingGame from "../RingGame";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  ...pageMeta("/ring/japan", "Immaculate Ring Japan: the daily puroresu grid · The Push", "The Immaculate Ring for puroresu fans: IWGP, Triple Crown, GHC, G1 Climax and more. New grid every night."),
  // Alldle listing ownership: one code per game, read from that game's own page
  verification: { other: { "alldle-verify": "LIwQPQ5aR6frHENxl6wnOAIsgPRmFIhF" } },
};

export default async function RingJapanPage() {
  const day = todayKey();
  const grid = await ringCard(day, "jp");
  const side = ({ id, label, detail }: { id: string; label: string; detail: string }) => ({ id, label, detail });
  return (
    <>
      <JsonLd data={gameLd("/ring/japan", "Immaculate Ring Japan", "The daily wrestling grid for puroresu fans: IWGP, Triple Crown, GHC, G1 Climax and more.")} />
      <RingGame key={`jp:${day}`} day={day} number={puzzleNumber(day)} rows={grid.rows.map(side)} cols={grid.cols.map(side)} region="jp" />
      <GameAbout game="ringjp" />
    </>
  );
}
