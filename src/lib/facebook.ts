// Posts the daily social posts to the Facebook Page, alongside Bluesky, Instagram and Threads (vercel.json).
// FACEBOOK_PAGE_ID and FACEBOOK_PAGE_TOKEN (a secret, set in Vercel): a Page access token taken from a
// long-lived user token (pages_manage_posts, pages_read_engagement, pages_show_list) doesn't expire.
// The Shorts go to the Page as scheduled Reels from shorts/scripts/facebook.mjs, run by hand per batch.
import { socialPost, SITE, TAGS, tagged, type SocialGame } from "./social";
import { store } from "./store";
import { todayKey } from "./day";

const API = "https://graph.facebook.com/v22.0";
const clean = (v?: string) => v?.trim().replace(/^["']|["']$/g, "").trim();

/** The Bluesky text with its plain link swapped for a tagged one (links are clickable on Facebook). */
export function facebookText(text: string, link: string) {
  const body = text.slice(0, text.lastIndexOf("\n\n")).trim().replace("Reply with your answer", "Comment your answer");
  return `${body}\n\n▶️ Free to play: ${tagged(link, "facebook")}\n\n${TAGS.join(" ")}`;
}

export async function postFacebook(game: SocialGame, { force = false } = {}): Promise<{ posted: boolean; reason?: string; id?: string }> {
  const page = clean(process.env.FACEBOOK_PAGE_ID);
  const access = clean(process.env.FACEBOOK_PAGE_TOKEN);
  if (!page || !access) return { posted: false, reason: "FACEBOOK_PAGE_ID / FACEBOOK_PAGE_TOKEN not set" };
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return { posted: false, reason: "not production" };
  const today = todayKey();
  if (!force && !(await store.setOnce(`facebook:posted:${game}:${today}`, "1"))) return { posted: false, reason: "already posted today" };

  const post = await socialPost(game, today);
  // one photo post: Facebook fetches the JPEG itself
  const res = await fetch(`${API}/${page}/photos`, {
    method: "POST",
    body: new URLSearchParams({
      url: `${SITE}/social/jpg/${game}/${post.number}`,
      caption: facebookText(post.text, post.link),
      access_token: access,
    }),
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    return { posted: false, reason: `${res.status} ${j.error?.message ?? ""}`.trim() };
  }
  const j = (await res.json()) as { id?: string; post_id?: string };
  return { posted: true, id: j.post_id ?? j.id };
}
