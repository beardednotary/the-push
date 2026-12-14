import { NextResponse } from "next/server";
import { challengesOf, createChallenge } from "@/lib/challenge";
import { todayKey } from "@/lib/day";
import { countStat } from "@/lib/stats";
import { cleanId, cleanName, store } from "@/lib/store";

// POST {id: playerId, w: wrestler id, taunt: index, name?: ring name}: a new challenge, {code} or {error}.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const id = cleanId(body.id);
  if (!id) return NextResponse.json({ error: "Reload the page and try again." }, { status: 400 });
  const made = await createChallenge(id, Number(body.w), Number(body.taunt));
  if ("error" in made) return NextResponse.json(made, { status: 400 });
  // a ring name only fills a blank; it never renames someone already on the boards
  if (String(body.name ?? "").trim() && !(await store.names([id]))[id]) await store.setName(id, cleanName(body.name));
  await countStat(todayKey(), "challenge:create");
  return NextResponse.json(made);
}

// GET ?id=playerId: your challenges, newest first.
export async function GET(req: Request) {
  const id = cleanId(new URL(req.url).searchParams.get("id"));
  if (!id) return NextResponse.json([]);
  return NextResponse.json(await challengesOf(id));
}
