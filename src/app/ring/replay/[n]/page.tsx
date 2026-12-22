import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";
import { notFound } from "next/navigation";
import { Bug, Plate } from "@/components/Chrome";
import { VaultPitch } from "@/components/Vault";
import { parseNumber, pastDay, pastRing } from "@/lib/archive";
import { puzzleNumber, todayKey } from "@/lib/day";
import { canReplay } from "@/lib/replay";
import RingGame from "../../RingGame";

// which numbers exist moves at midnight Eastern, and the page depends on who's signed in
export const dynamic = "force-dynamic";

type Params = { n: string };

function load(raw: string) {
  const past = pastDay(parseNumber(raw));
  if (!past) notFound();
  return past;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { n } = load((await params).n);
  return pageMeta(`/ring/replay/${n}`, `Replay Immaculate Ring No. ${n} · The Push`, undefined, { robots: { index: false } });
}

// only the row and column labels ship; guesses are checked by /api/ring/replay
export default async function RingReplayPage({ params }: { params: Promise<Params> }) {
  const { n, day } = load((await params).n);
  const today = todayKey();
  if (!(await canReplay(n))) {
    return (
      <>
        <Bug live={false}>
          <Plate tone="tape">◀◀ Replay · No. {n}</Plate>
        </Bug>
        <main className="wrap">
          <VaultPitch game="ring" n={n} />
        </main>
      </>
    );
  }
  const grid = await pastRing(day);
  const side = ({ id, label, detail }: { id: string; label: string; detail: string }) => ({ id, label, detail });
  return (
    <RingGame key={n} day={day} number={n} rows={grid.rows.map(side)} cols={grid.cols.map(side)} replay={{ today, tonight: puzzleNumber(today), first: 1 }} />
  );
}
