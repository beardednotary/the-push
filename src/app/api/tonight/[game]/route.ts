import { NextResponse } from "next/server";
import { todayKey } from "@/lib/day";
import { BOARD_GAMES, boardScore, regionOf, type BoardGame } from "@/lib/boardScore";
import { cleanId } from "@/lib/store";
import { curveFor, recordFinish } from "@/lib/tonight";

// Tonight's curve: how every finisher did, for "better than X% of tonight's players".
// GET ?me=<playerId>&region=jp: the curve, once this player has finished.
// POST {playerId, region?, ...the game's raw answers}: record this finish (the server scores it), then the curve.
async function gameOf(params: Promise<{ game: string }>): Promise<BoardGame | null> {
  const game = (await params).game as BoardGame;
  return BOARD_GAMES.includes(game) ? game : null;
}

export async function GET(req: Request, { params }: { params: Promise<{ game: string }> }) {
  const game = await gameOf(params);
  if (!game) return NextResponse.json({ error: "unknown game" }, { status: 404 });
  const url = new URL(req.url);
  const id = cleanId(url.searchParams.get("me"));
  if (!id) return NextResponse.json({ error: "bad player" }, { status: 400 });
  return NextResponse.json({ curve: await curveFor(game, todayKey(), regionOf(game, url.searchParams.get("region")), id) });
}

export async function POST(req: Request, { params }: { params: Promise<{ game: string }> }) {
  const game = await gameOf(params);
  if (!game) return NextResponse.json({ error: "unknown game" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const id = cleanId(body.playerId);
  if (!id) return NextResponse.json({ error: "bad player" }, { status: 400 });
  const day = todayKey();
  const region = regionOf(game, body.region);
  const result = await boardScore(game, day, region, body);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  await recordFinish(game, day, region, id, result.score);
  return NextResponse.json({ curve: await curveFor(game, day, region, id) });
}
