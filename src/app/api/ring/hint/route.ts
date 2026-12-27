import { NextResponse } from "next/server";
import { liveDay } from "@/lib/day";
import { ringCard } from "@/lib/cards";
import { ringOverrides } from "@/lib/disputes";
import { cellHint, isRegion } from "@/lib/ring";

// POST {cell, kind: "tag" | "ref", used: wrestler ids already on the card, region?, day?}: one hint for a square.
// The client unlocks it after two misses there and pays for it in rarity (see hintedRarity).
export async function POST(req: Request) {
  const { cell, kind, used, region: r, day } = await req.json().catch(() => ({}));
  if (kind !== "tag" && kind !== "ref") return NextResponse.json({ error: "bad hint" }, { status: 400 });
  const region = isRegion(r) ? r : undefined;
  const ids = Array.isArray(used) ? used.slice(0, 9).map(Number).filter(Number.isFinite) : [];
  const text = cellHint(await ringCard(liveDay(day), region), Number(cell), kind, ids, await ringOverrides());
  if (!text) return NextResponse.json({ error: "no hint" }, { status: 400 });
  return NextResponse.json({ text });
}
