// Posts the daily social posts to Threads (@playthepush), alongside Bluesky and Instagram (vercel.json).
// THREADS_TOKEN (a secret, set in Vercel) is a long-lived Threads user token from the Meta app's Threads
// use case (scopes threads_basic and threads_content_publish). It lasts 60 days, so every few days it's
// swapped for a fresh one, kept in Redis, and never runs out; pasting a new token into Vercel takes over.
import { createHash } from "crypto";
import { socialPost, SITE, tagged, type SocialGame } from "./social";
import { store } from "./store";
import { todayKey } from "./day";

const API = "https://graph.threads.net/v1.0";
const TOKEN_KEY = "threads:token"; // hash: from (which Vercel token it grew from), token, refreshed (ms)
const REFRESH_EVERY = 5 * 24 * 3600 * 1000;
/** Threads allows one topic per post; it files the post under that topic's feed. */
const TOPIC = "Wrestling";
const MAX = 500; // Threads' limit, in characters

const fingerprint = (t: string) => createHash("sha256").update(t).digest("hex").slice(0, 16);

/** The token to use: the stored, refreshed one, unless Vercel's has changed since; renewed every few days. */
async function token(): Promise<string | null> {
  const base = process.env.THREADS_TOKEN?.trim().replace(/^["']|["']$/g, "").trim();
  if (!base) return null;
  const from = fingerprint(base);
  const saved = await store.hashGet(TOKEN_KEY).catch(() => ({}) as Record<string, string>);
  const fresh = saved?.from === from && saved.token;
  let current = fresh ? saved.token : base;
  const last = fresh ? Number(saved.refreshed) : 0;
  if (Date.now() - last > REFRESH_EVERY) {
    const res = await fetch(`https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(current)}`);
    if (res.ok) {
      current = ((await res.json()) as { access_token: string }).access_token;
      await store.hashSet(TOKEN_KEY, { from, token: current, refreshed: String(Date.now()) });
    }
    // a brand-new token may not be refreshable yet; it still works, so carry on with it
  }
  return current;
}

/** The Bluesky text with its plain link and hashtag line swapped for a tagged, clickable link. */
export function threadsText(text: string, link: string) {
  const body = text.slice(0, text.lastIndexOf("\n\n")).trim();
  const tail = `\n\n▶️ Free to play: ${tagged(link, "threads")}`;
  return [...body].length + [...tail].length <= MAX ? body + tail : [...body].slice(0, MAX - [...tail].length - 1).join("") + "…" + tail;
}

const thError = async (res: Response) => {
  const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  return `${res.status} ${j.error?.message ?? ""}`.trim();
};

export async function postThreads(game: SocialGame, { force = false } = {}): Promise<{ posted: boolean; reason?: string; id?: string }> {
  if (!process.env.THREADS_TOKEN) return { posted: false, reason: "THREADS_TOKEN not set" };
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return { posted: false, reason: "not production" };
  const today = todayKey();
  if (!force && !(await store.setOnce(`threads:posted:${game}:${today}`, "1"))) return { posted: false, reason: "already posted today" };

  const access = await token();
  if (!access) return { posted: false, reason: "THREADS_TOKEN not set" };
  const post = await socialPost(game, today);

  // 1. a media container from the image URL (Threads fetches the JPEG itself)
  const made = await fetch(`${API}/me/threads`, {
    method: "POST",
    body: new URLSearchParams({
      media_type: "IMAGE",
      image_url: `${SITE}/social/jpg/${game}/${post.number}`,
      text: threadsText(post.text, post.link),
      alt_text: post.alt.slice(0, 1000),
      topic_tag: TOPIC,
      access_token: access,
    }),
  });
  if (!made.ok) return { posted: false, reason: `container: ${await thError(made)}` };
  const { id: container } = (await made.json()) as { id: string };

  // 2. wait for Threads to finish fetching it (Meta suggests up to 30 seconds; usually a few)
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 2500));
    const s = await fetch(`${API}/${container}?fields=status,error_message&access_token=${encodeURIComponent(access)}`);
    const j = s.ok ? ((await s.json()) as { status?: string; error_message?: string }) : {};
    if (j.status === "FINISHED") break;
    if (j.status === "ERROR" || j.status === "EXPIRED") return { posted: false, reason: `container status: ${j.status} ${j.error_message ?? ""}`.trim() };
  }

  // 3. publish it
  const pub = await fetch(`${API}/me/threads_publish`, {
    method: "POST",
    body: new URLSearchParams({ creation_id: container, access_token: access }),
  });
  if (!pub.ok) return { posted: false, reason: `publish: ${await thError(pub)}` };
  return { posted: true, id: ((await pub.json()) as { id: string }).id };
}
