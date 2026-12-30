import { NextResponse } from "next/server";
import { postBluesky } from "@/lib/bluesky";
import { postFacebook } from "@/lib/facebook";
import { postInstagram } from "@/lib/instagram";
import { postThreads } from "@/lib/threads";
import { SOCIAL_GAMES, socialPost, type SocialGame } from "@/lib/social";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// One game's social post to Bluesky, Instagram, Threads and the Facebook Page. Vercel Cron calls this at each game's time (vercel.json);
// the Wordle also goes out with the morning reminder cron. "Authorization: Bearer $CRON_SECRET".
// ?preview=1 returns today's post without posting; ?force=1 posts even if today's already went out; ?only=bluesky, ?only=instagram, ?only=threads or ?only=facebook posts to just that one.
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
  const only = q.get("only"); // "bluesky", "instagram", "threads" or "facebook": post to just that one
  const skip = (name: string) => only !== null && only !== name;
  const skipped = { posted: false, reason: "skipped" };
  const failed = (e: unknown) => ({ posted: false, reason: String(e) });
  const [bluesky, instagram, threads, facebook] = await Promise.all([
    skip("bluesky") ? skipped : postBluesky(game, { force }).catch(failed),
    skip("instagram") ? skipped : postInstagram(game, { force }).catch(failed),
    skip("threads") ? skipped : postThreads(game, { force }).catch(failed),
    skip("facebook") ? skipped : postFacebook(game, { force }).catch(failed),
  ]);
  return NextResponse.json({ bluesky, instagram, threads, facebook });
}
