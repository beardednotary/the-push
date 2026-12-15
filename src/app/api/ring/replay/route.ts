import { NextResponse } from "next/server";
import { pastRing } from "@/lib/archive";
import { picksKey } from "@/lib/cards";
import { ringOverrides } from "@/lib/disputes";
import { canReplay, replayDay } from "@/lib/replay";
import { cellHint, checkGuess } from "@/lib/ring";
import { store } from "@/lib/store";

// A past Ring, replayed. The last two nights are open to all, older ones signed-in only.
// POST {n, cell, wrestlerId}: check a guess against that night's grid. Rarity is read from that
//   night's pick counts and never added to, so replays don't move Most picked or the answer key.
// POST {n, cell, hint: "tag" | "ref", used}: a hint for that square, as /api/ring/hint.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const past = replayDay(body.n);
  if (!past) return NextResponse.json({ error: "no such card" }, { status: 404 });
  if (!(await canReplay(past.n))) return NextResponse.json({ error: "sign in" }, { status: 401 });
  const grid = await pastRing(past.day);
  const cell = Number(body.cell);
  const overrides = await ringOverrides();
  if (body.hint !== undefined) {
    if (body.hint !== "tag" && body.hint !== "ref") return NextResponse.json({ error: "bad hint" }, { status: 400 });
    const used = Array.isArray(body.used) ? body.used.slice(0, 9).map(Number).filter(Number.isFinite) : [];
    const text = cellHint(grid, cell, body.hint, used, overrides);
    return text ? NextResponse.json({ text }) : NextResponse.json({ error: "no hint" }, { status: 400 });
  }
  const { correct, wrestler } = checkGuess(grid, cell, Number(body.wrestlerId), overrides);
  if (!wrestler) return NextResponse.json({ error: "unknown wrestler" }, { status: 400 });
  if (!correct) return NextResponse.json({ correct: false, name: wrestler.name });
  const hash = picksKey(past.day);
  const [picks, total] = await Promise.all([store.get(hash, `${cell}:${wrestler.id}`), store.get(hash, `${cell}:total`)]);
  // nobody picked them that night: as rare as it gets
  return NextResponse.json({ correct: true, name: wrestler.name, rarity: total ? Math.round((100 * picks) / total) : 0 });
}
