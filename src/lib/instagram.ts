// Posts the daily social posts to Instagram (@playthepush). Each game once a day, alongside its Bluesky post (vercel.json).
// INSTAGRAM_TOKEN (a secret, set in Vercel) is the token from the Meta app dashboard. Two kinds:
//   Unified login (INSTAGRAM_USER_ID also set, the account's ID from the dashboard): graph.facebook.com.
//   Instagram login (no INSTAGRAM_USER_ID): graph.instagram.com, and the 60-day token is swapped every few
//   days for a fresh one, kept in Redis, so it never runs out; pasting a new token into Vercel takes over.
import { createHash } from "crypto";
import { socialPost, SITE, TAGS, type SocialGame } from "./social";
import { store } from "./store";
import { todayKey } from "./day";

const userId = () => process.env.INSTAGRAM_USER_ID?.trim().replace(/^["']|["']$/g, "").trim();
const api = () => (userId() ? "https://graph.facebook.com/v22.0" : "https://graph.instagram.com/v22.0");
const account = () => userId() || "me";
const TOKEN_KEY = "instagram:token"; // hash: from (which Vercel token it grew from), token, refreshed (ms)
const REFRESH_EVERY = 5 * 24 * 3600 * 1000;
const EXTRA_TAGS = ["#wrestling", "#wrestlingwordle", "#wrestlingtrivia", "#WWERaw", "#AEWDynamite", "#njpw"];

const fingerprint = (t: string) => createHash("sha256").update(t).digest("hex").slice(0, 16);

/** The token to use: the stored, refreshed one, unless Vercel's has changed since; renewed every few days. */
async function token(): Promise<string | null> {
  const base = process.env.INSTAGRAM_TOKEN?.trim().replace(/^["']|["']$/g, "").trim();
  if (!base) return null;
  if (userId()) return base; // Unified login tokens aren't renewed this way
  const from = fingerprint(base);
  const saved = await store.hashGet(TOKEN_KEY).catch(() => ({}) as Record<string, string>);
  const fresh = saved?.from === from && saved.token;
  let current = fresh ? saved.token : base;
  const last = fresh ? Number(saved.refreshed) : 0;
  if (Date.now() - last > REFRESH_EVERY) {
    const res = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(current)}`);
    if (res.ok) {
      current = ((await res.json()) as { access_token: string }).access_token;
      await store.hashSet(TOKEN_KEY, { from, token: current, refreshed: String(Date.now()) });
    }
    // a token under a day old can't be refreshed yet; it still works, so carry on with it
  }
  return current;
}

/** The Bluesky text with the link swapped for "link in bio" (links aren't clickable in captions). */
export function caption(text: string) {
  const body = text.slice(0, text.lastIndexOf("\n\n")).trim().replace("Reply with your answer", "Comment your answer");
  return `${body}\n\n▶️ Free to play, link in bio: ${SITE.replace("https://", "")}\n\n${[...TAGS, ...EXTRA_TAGS].join(" ")}`;
}

const igError = async (res: Response) => {
  const j = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } };
  return `${res.status} ${j.error?.message ?? ""}`.trim();
};

export async function postInstagram(game: SocialGame, { force = false } = {}): Promise<{ posted: boolean; reason?: string; id?: string }> {
  if (!process.env.INSTAGRAM_TOKEN) return { posted: false, reason: "INSTAGRAM_TOKEN not set" };
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return { posted: false, reason: "not production" };
  const today = todayKey();
  if (!force && !(await store.setOnce(`instagram:posted:${game}:${today}`, "1"))) return { posted: false, reason: "already posted today" };

  const access = await token();
  if (!access) return { posted: false, reason: "INSTAGRAM_TOKEN not set" };
  const post = await socialPost(game, today);
  const image = `${SITE}/social/jpg/${game}/${post.number}`;

  // 1. a media container from the image URL (Instagram fetches the JPEG itself)
  const made = await fetch(`${api()}/${account()}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_url: image, caption: caption(post.text), access_token: access }),
  });
  if (!made.ok) {
    const hint = userId() ? "" : " (a Unified login token also needs INSTAGRAM_USER_ID)";
    return { posted: false, reason: `media: ${await igError(made)}${hint}` };
  }
  const { id: container } = (await made.json()) as { id: string };

  // 2. wait for Instagram to finish fetching it (usually a second or two)
  for (let i = 0; i < 10; i++) {
    const s = await fetch(`${api()}/${container}?fields=status_code&access_token=${encodeURIComponent(access)}`);
    const status = s.ok ? ((await s.json()) as { status_code?: string }).status_code : undefined;
    if (status === "FINISHED") break;
    if (status === "ERROR" || status === "EXPIRED") return { posted: false, reason: `media status: ${status}` };
    await new Promise((r) => setTimeout(r, 2000));
  }

  // 3. publish it
  const pub = await fetch(`${api()}/${account()}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ creation_id: container, access_token: access }),
  });
  if (!pub.ok) return { posted: false, reason: `publish: ${await igError(pub)}` };
  return { posted: true, id: ((await pub.json()) as { id: string }).id };
}
