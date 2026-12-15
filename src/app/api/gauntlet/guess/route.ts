import { NextResponse } from "next/server";
import { todayKey } from "@/lib/day";
import { ROUNDS, gauntletCheck } from "@/lib/gauntlet";

// POST {round, wrestlerId}: does this wrestler fit tonight's round? Answers never ship with the page.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const round = Number(body.round);
  if (!Number.isInteger(round) || round < 0 || round >= ROUNDS) return NextResponse.json({ error: "bad round" }, { status: 400 });
  const { correct, wrestler } = await gauntletCheck(todayKey(), round, Number(body.wrestlerId));
  if (!wrestler) return NextResponse.json({ error: "unknown wrestler" }, { status: 400 });
  return NextResponse.json({ correct, id: wrestler.id, name: wrestler.name });
}
