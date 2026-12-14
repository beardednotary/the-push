import { NextResponse } from "next/server";
import { postBluesky } from "@/lib/bluesky";
import { postInstagram } from "@/lib/instagram";
import { SOCIAL_GAMES, socialPost, type SocialGame } from "@/lib/social";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// One game's social post to Bluesky and Instagram. Vercel Cron calls this at each game's time (vercel.json);
// the Wordle also goes out with the morning reminder cron. "Authorization: Bearer $CRON_SECRET".
// ?preview=1 returns today's post without posting; ?force=1 posts even if today's already went out; ?only=bluesky or ?only=instagram posts to just one.
export async function GET(req: Request, { params }: { params: Promise<{ game: string }> }) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const game = (await params).game as SocialGame;
  if (!SOCIAL_GAMES.includes(game)) return NextResponse.json({ error: "no such game" }, { status: 404 });
  const q = new URL(req.url).searchParams;
  if (q.get("preview") === "1") return NextResponse.json(await socialPost(game));
  const force = q.get("force") === "1";
  const only = q.get("only"); // "bluesky" or "instagram": post to just that one
  const [bluesky, instagram] = await Promise.all([
    only === "instagram" ? { posted: false, reason: "skipped" } : postBluesky(game, { force }).catch((e) => ({ posted: false, reason: String(e) })),
    only === "bluesky" ? { posted: false, reason: "skipped" } : postInstagram(game, { force }).catch((e) => ({ posted: false, reason: String(e) })),
  ]);
  return NextResponse.json({ bluesky, instagram });
}
