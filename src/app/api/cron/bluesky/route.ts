import { NextResponse } from "next/server";
import { postBluesky } from "@/lib/bluesky";
import { socialPost } from "@/lib/social";

export const dynamic = "force-dynamic";

// The Bluesky post rides along with the daily reminder cron; this route is for manual sends
// ("Authorization: Bearer $CRON_SECRET"). ?preview=1 returns today's post without posting;
// ?force=1 posts even if today's already went out.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const params = new URL(req.url).searchParams;
  if (params.get("preview") === "1") return NextResponse.json(await socialPost());
  return NextResponse.json(await postBluesky({ force: params.get("force") === "1" }));
}
