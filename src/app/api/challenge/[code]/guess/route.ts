import { NextResponse } from "next/server";
import { getChallenge, recordResult } from "@/lib/challenge";
import { getWrestler } from "@/lib/ring";
import { cleanId } from "@/lib/store";
import { clueRow, replay, twins } from "@/lib/wordle";

// Same shape as /api/wordle/guess, against a player's pick. A finished game ({playerId})
// lands on the challenge's results board once.
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const c = await getChallenge((await params).code);
  if (!c) return NextResponse.json({ error: "no such challenge" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const guesses: number[] = Array.isArray(body.guesses) ? body.guesses.slice(0, 9).map(Number) : [];
  const id = cleanId(body.playerId);
  const { wrestler: answer, day } = c;
  const { solvedIn, over, valid } = replay(guesses, answer);
  if (body.tapOut === true) {
    if (!valid || !guesses.length) return NextResponse.json({ error: "bad guesses" }, { status: 400 });
    if (id) await recordResult(c, id, 0);
    return NextResponse.json({ answer: clueRow(answer, answer, day) });
  }
  const last = getWrestler(guesses[guesses.length - 1]);
  if (!valid || !last) return NextResponse.json({ error: "bad guesses" }, { status: 400 });
  const row = clueRow(last, answer, day);
  const hits = [row.promos.hit, row.era.hit, row.gender.hit, row.world.hit, row.big.hit, row.faction.hit];
  if (last.id !== answer.id && hits.every((h) => h === "g")) row.twins = twins(answer, day);
  if (over && id) await recordResult(c, id, solvedIn);
  return NextResponse.json({ row, solved: solvedIn > 0, answer: over ? clueRow(answer, answer, day) : undefined });
}
