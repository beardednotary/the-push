import { NextResponse } from "next/server";
import { todayKey } from "@/lib/day";
import { fiveCard } from "@/lib/cards";
import { fiftyOut } from "@/lib/five";

// POST {index}: the 50/50. Names two wrong options to take away; the same two for everyone today.
export async function POST(req: Request) {
  const { index } = await req.json().catch(() => ({}));
  const day = todayKey();
  const i = Number(index);
  const q = (await fiveCard(day))[i];
  if (!q) return NextResponse.json({ error: "bad question" }, { status: 400 });
  return NextResponse.json({ out: fiftyOut(q, `${day}:${i}`) });
}
