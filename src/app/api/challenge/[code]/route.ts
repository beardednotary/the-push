import { NextResponse } from "next/server";
import { challengeResults, getChallenge, hasPlayed } from "@/lib/challenge";
import { cleanId, cleanName, store } from "@/lib/store";

// GET ?me=playerId: played, solved, average and the board. The answer's name only goes
// to someone who has finished it, or the player who made it.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const c = await getChallenge((await params).code);
  if (!c) return NextResponse.json({ error: "no such challenge" }, { status: 404 });
  const me = cleanId(new URL(req.url).searchParams.get("me"));
  const results = await challengeResults(c, me);
  const reveal = !!me && (me === c.by || (await hasPlayed(c, me)));
  return NextResponse.json({ ...results, mine: me === c.by, answer: reveal ? c.wrestler.name : undefined });
}

// POST {playerId, name}: a player who finished it puts a ring name on the board, if they had none.
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const c = await getChallenge((await params).code);
  if (!c) return NextResponse.json({ error: "no such challenge" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const id = cleanId(body.playerId);
  if (!id || !(await hasPlayed(c, id)) || !String(body.name ?? "").trim()) return NextResponse.json({ ok: false }, { status: 400 });
  if (!(await store.names([id]))[id]) await store.setName(id, cleanName(body.name));
  return NextResponse.json({ ok: true });
}
