import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { challengeResults, creatorName, getChallenge, tauntOf } from "@/lib/challenge";
import { puzzleNumber } from "@/lib/day";
import { pageMeta } from "@/lib/meta";
import ChallengeRoom from "./ChallengeRoom";

// the board moves with every finished game
export const dynamic = "force-dynamic";

type Params = { code: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const code = (await params).code;
  const c = await getChallenge(code);
  if (!c) return pageMeta(`/challenge/${encodeURIComponent(code)}`, "Challenge · The Push", undefined, { robots: { index: false } });
  const from = await creatorName(c);
  return pageMeta(`/challenge/${c.code}`, `${from}'s Wrestling Wordle challenge · The Push`, `"${tauntOf(c)}" Name the mystery wrestler in eight guesses.`, {
    robots: { index: false, follow: true },
  });
}

// the answer never ships with the page: guesses are checked by /api/challenge/CODE/guess
export default async function ChallengePage({ params }: { params: Promise<Params> }) {
  const c = await getChallenge((await params).code);
  if (!c) notFound();
  const [from, results] = await Promise.all([creatorName(c), challengeResults(c, null)]);
  const best = results.board[0]?.solvedIn || 0;
  return (
    <ChallengeRoom
      code={c.code}
      day={c.day}
      number={puzzleNumber(c.day)}
      from={from}
      taunt={tauntOf(c)}
      played={results.played}
      solved={results.solved}
      best={best}
    />
  );
}
