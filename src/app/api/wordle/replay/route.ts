import { NextResponse } from "next/server";
import { canReplay, replayDay } from "@/lib/replay";
import { getWrestler } from "@/lib/ring";
import { clueRow, hadWordle, pastWordle, replay, twins } from "@/lib/wordle";

// A past Wordle, replayed: same shape as /api/wordle/guess, plus {n} for the puzzle number.
// The last two nights are open to all, older ones signed-in only. Nothing is stored or counted here.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const past = replayDay(body.n);
  if (!past || !hadWordle(past.day)) return NextResponse.json({ error: "no such card" }, { status: 404 });
  if (!(await canReplay(past.n))) return NextResponse.json({ error: "sign in" }, { status: 401 });
  const { day } = past;
  const guesses: number[] = Array.isArray(body.guesses) ? body.guesses.slice(0, 9).map(Number) : [];
  const answer = await pastWordle(day);
  const { solvedIn, over, valid } = replay(guesses, answer);
  if (body.tapOut === true) {
    if (!valid || !guesses.length) return NextResponse.json({ error: "bad guesses" }, { status: 400 });
    return NextResponse.json({ answer: clueRow(answer, answer, day) });
  }
  const last = getWrestler(guesses[guesses.length - 1]);
  if (!valid || !last) return NextResponse.json({ error: "bad guesses" }, { status: 400 });
  const row = clueRow(last, answer, day);
  const hits = [row.promos.hit, row.era.hit, row.gender.hit, row.world.hit, row.big.hit, row.faction.hit];
  if (last.id !== answer.id && hits.every((h) => h === "g")) row.twins = twins(answer, day);
  return NextResponse.json({ row, solved: solvedIn > 0, answer: over ? clueRow(answer, answer, day) : undefined });
}
