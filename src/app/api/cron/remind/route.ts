import { NextResponse } from "next/server";
import { postBluesky } from "@/lib/bluesky";
import { postDigest } from "@/lib/digest";
import { postDaily } from "@/lib/discord";
import { postFactCheck } from "@/lib/factcheck";
import { postFacebook } from "@/lib/facebook";
import { postInstagram } from "@/lib/instagram";
import { postThreads } from "@/lib/threads";
import { sendEmailReminders } from "@/lib/emailRemind";
import { submitLastNight } from "@/lib/indexnow";
import { sendReminders } from "@/lib/push";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Vercel Cron calls this once a day (vercel.json) with "Authorization: Bearer $CRON_SECRET".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const force = new URL(req.url).searchParams.get("force") === "1"; // manual test sends
  // the morning Discord post goes out with the reminders (once a day; see /api/cron/discord)
  const discord = await postDaily().catch((e) => ({ posted: false, reason: String(e) }));
  // and tomorrow's grids go to the fact-checkers' private channel
  const factcheck = await postFactCheck().catch((e) => ({ posted: false, reason: String(e) }));
  // and Ray's private numbers for yesterday, with alerts, to the same channel
  const digest = await postDigest().catch((e) => ({ posted: false, reason: String(e) }));
  // and the morning social post, the Wordle, goes to Bluesky, Instagram, Threads and Facebook at once (the Five and Ring follow later; see /api/cron/social)
  const failed = (e: unknown) => ({ posted: false, reason: String(e) });
  const [bluesky, instagram, threads, facebook] = await Promise.all([
    postBluesky("wordle").catch(failed),
    postInstagram("wordle").catch(failed),
    postThreads("wordle").catch(failed),
    postFacebook("wordle").catch(failed),
  ]);
  // and last night's answer pages go to Bing through IndexNow
  const indexnow = await submitLastNight().catch((e) => ({ submitted: false, reason: String(e) }));
  // and the morning email, for players who chose that over notifications
  const email = await sendEmailReminders({ force }).catch((e) => ({ error: String(e) }));
  return NextResponse.json({ ...(await sendReminders({ force })), discord, factcheck, digest, bluesky, instagram, threads, facebook, indexnow, email });
}
