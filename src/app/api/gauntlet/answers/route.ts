import { NextResponse } from "next/server";
import { todayKey } from "@/lib/day";
import { gauntletAnswers } from "@/lib/gauntlet";
import { cleanId } from "@/lib/store";
import { hasFinished } from "@/lib/tonight";

// GET ?me=<playerId>: every name in tonight's three rounds, for a player who has finished
// (their score is already locked in tonight's curve, so the list can't improve it).
export async function GET(req: Request) {
  const id = cleanId(new URL(req.url).searchParams.get("me"));
  const day = todayKey();
  if (!id || !(await hasFinished("gauntlet", day, undefined, id))) return NextResponse.json({ error: "finish first" }, { status: 403 });
  return NextResponse.json({ rounds: await gauntletAnswers(day) });
}
