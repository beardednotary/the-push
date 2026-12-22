import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";
import { notFound } from "next/navigation";
import { Bug, Plate } from "@/components/Chrome";
import { VaultPitch } from "@/components/Vault";
import { parseNumber, pastDay } from "@/lib/archive";
import { puzzleNumber, todayKey } from "@/lib/day";
import { canReplay } from "@/lib/replay";
import { WORDLE_LAUNCH, hadWordle } from "@/lib/wordle";
import WordleGame from "../../WordleGame";

// which numbers exist moves at midnight Eastern, and the page depends on who's signed in
export const dynamic = "force-dynamic";

type Params = { n: string };

function load(raw: string) {
  const past = pastDay(parseNumber(raw));
  if (!past || !hadWordle(past.day)) notFound();
  return past;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { n } = load((await params).n);
  // the answer page is the one for search; this is the game
  return pageMeta(`/wordle/replay/${n}`, `Replay Wrestling Wordle No. ${n} · The Push`, undefined, { robots: { index: false } });
}

// the answer never ships with the page: guesses are checked by /api/wordle/replay
export default async function WordleReplayPage({ params }: { params: Promise<Params> }) {
  const { n, day } = load((await params).n);
  const today = todayKey();
  if (!(await canReplay(n))) {
    return (
      <>
        <Bug live={false}>
          <Plate tone="tape">◀◀ Replay · No. {n}</Plate>
        </Bug>
        <main className="wrap">
          <VaultPitch game="wordle" n={n} />
        </main>
      </>
    );
  }
  return <WordleGame key={n} day={day} number={n} replay={{ today, tonight: puzzleNumber(today), first: puzzleNumber(WORDLE_LAUNCH) }} />;
}
