import { NextResponse } from "next/server";
import { todayKey } from "@/lib/day";
import { isRegion, type Region } from "@/lib/ring";
import { BOARD_GAMES, boardScore, regionOf, type BoardGame } from "@/lib/boardScore";
import { careers } from "@/lib/career";
import { cleanId, cleanName, store } from "@/lib/store";
import { ensureCrowned, honors } from "@/lib/titles";
import { flairs } from "@/lib/flair";
import { promoterTitle, recruitCounts } from "@/lib/promoter";

type Game = BoardGame;
const GAMES: Game[] = BOARD_GAMES;

// Region Ring boards (lb:ring:jp:DAY) sit beside the main one. The belts only read the
// main boards, so region scores never count toward a title.
const boardKey = (game: Game, day: string, region?: Region) => (region && game === "ring" ? `lb:${game}:${region}:${day}` : `lb:${game}:${day}`);

async function board(game: Game, day: string, me?: string, region?: Region) {
  await ensureCrowned();
  const top = await store.top(boardKey(game, day, region), 20);
  const ids = top.map((t) => t.member);
  const [names, h, c, f, rc] = await Promise.all([store.names(ids), honors(), careers(ids), flairs(), recruitCounts()]);
  return top.map((t, i) => {
    const mine = h[t.member];
    return {
      rank: i + 1,
      name: names[t.member] ?? "Anonymous",
      score: t.score,
      me: t.member === me,
      // flair: belt held in this game, total reigns in this game's belts, career rank
      champ: mine?.holds.find((b) => b.startsWith(`${game}-`)) ?? null,
      reigns: Object.entries(mine?.reigns ?? {}).filter(([b]) => b.startsWith(`${game}-`)).reduce((a, [, n]) => a + n, 0),
      tier: c[t.member]?.rank ?? "Jobber",
      flair: f[t.member] ?? null,
      promoter: promoterTitle(rc[t.member] ?? 0),
    };
  });
}

export async function GET(req: Request, { params }: { params: Promise<{ game: string }> }) {
  const game = (await params).game as Game;
  if (!GAMES.includes(game)) return NextResponse.json({ error: "unknown game" }, { status: 404 });
  const url = new URL(req.url);
  const me = cleanId(url.searchParams.get("me")) ?? undefined;
  const r = url.searchParams.get("region");
  return NextResponse.json({ top: await board(game, todayKey(), me, isRegion(r) ? r : undefined) });
}

// The server recomputes every score from the raw answers (lib/boardScore); clients never send a score.
export async function POST(req: Request, { params }: { params: Promise<{ game: string }> }) {
  const game = (await params).game as Game;
  if (!GAMES.includes(game)) return NextResponse.json({ error: "unknown game" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const id = cleanId(body.playerId);
  if (!id) return NextResponse.json({ error: "bad player" }, { status: 400 });
  const day = todayKey();
  const region = regionOf(game, body.region);
  const result = await boardScore(game, day, region, body);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  const { score } = result;

  const name = cleanName(body.name);
  await store.setName(id, name);
  await store.submit(boardKey(game, day, region), id, score);
  const standing = await store.rank(boardKey(game, day, region), id);
  return NextResponse.json({ score, standing, top: await board(game, day, id, region) });
}
