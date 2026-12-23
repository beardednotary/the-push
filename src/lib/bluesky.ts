// Posts the daily social posts to Bluesky with an app password (BLUESKY_HANDLE, BLUESKY_APP_PASSWORD;
// secrets, set in Vercel). Plain XRPC calls, no SDK. Each game once a day, at its own time (vercel.json).
import { socialPost, tagged, type SocialGame } from "./social";
import { store } from "./store";
import { todayKey } from "./day";

const PDS = "https://bsky.social/xrpc";

/** Byte ranges for the link and hashtags, so Bluesky makes them clickable. */
function facets(text: string, link: string) {
  const enc = new TextEncoder();
  const out: object[] = [];
  const byteAt = (i: number) => enc.encode(text.slice(0, i)).length;
  const shown = link.replace("https://", "");
  const at = text.indexOf(shown);
  if (at >= 0) out.push({ index: { byteStart: byteAt(at), byteEnd: byteAt(at + shown.length) }, features: [{ $type: "app.bsky.richtext.facet#link", uri: tagged(link, "bluesky") }] });
  for (const m of text.matchAll(/#(\w+)/g)) {
    const i = m.index ?? 0;
    out.push({ index: { byteStart: byteAt(i), byteEnd: byteAt(i + m[0].length) }, features: [{ $type: "app.bsky.richtext.facet#tag", tag: m[1] }] });
  }
  return out;
}

// the Ring went first, under the plain key; it keeps it so a day never gets two Ring posts
const postedKey = (game: SocialGame, day: string) => (game === "ring" ? `bluesky:posted:${day}` : `bluesky:posted:${game}:${day}`);

export async function postBluesky(game: SocialGame, { force = false } = {}): Promise<{ posted: boolean; reason?: string; uri?: string }> {
  // forgiving about how the handle was pasted: "@name.bsky.social", quotes, stray spaces
  const identifier = process.env.BLUESKY_HANDLE?.trim().replace(/^["']|["']$/g, "").replace(/^@/, "").trim();
  const password = process.env.BLUESKY_APP_PASSWORD?.trim().replace(/^["']|["']$/g, "").trim();
  if (!identifier || !password) return { posted: false, reason: "BLUESKY_HANDLE / BLUESKY_APP_PASSWORD not set" };
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return { posted: false, reason: "not production" };
  const today = todayKey();
  if (!force && !(await store.setOnce(postedKey(game, today), "1"))) return { posted: false, reason: "already posted today" };

  const post = await socialPost(game, today);
  const session = await fetch(`${PDS}/com.atproto.server.createSession`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  if (!session.ok) {
    // Bluesky's own words, e.g. "Invalid identifier or password"; never echoes the password
    const why = await session.json().catch(() => ({}) as { error?: string; message?: string });
    const shape = identifier.includes("@") ? "an email address" : identifier.includes(".") ? `the handle ${identifier}` : `"${identifier}" (no dot: use the full handle, e.g. name.bsky.social)`;
    return { posted: false, reason: `sign-in failed: ${session.status} ${why.error ?? ""} ${why.message ?? ""}`.trim() + ` (signed in with ${shape})` };
  }
  const { accessJwt, did } = (await session.json()) as { accessJwt: string; did: string };
  const auth = { Authorization: `Bearer ${accessJwt}` };

  const img = await fetch(post.image);
  if (!img.ok) return { posted: false, reason: `image: ${img.status}` };
  const upload = await fetch(`${PDS}/com.atproto.repo.uploadBlob`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "image/png" },
    body: await img.arrayBuffer(),
  });
  if (!upload.ok) return { posted: false, reason: `image upload: ${upload.status}` };
  const { blob } = (await upload.json()) as { blob: unknown };

  const res = await fetch(`${PDS}/com.atproto.repo.createRecord`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({
      repo: did,
      collection: "app.bsky.feed.post",
      record: {
        $type: "app.bsky.feed.post",
        text: post.text,
        facets: facets(post.text, post.link),
        createdAt: new Date().toISOString(),
        langs: ["en"],
        embed: { $type: "app.bsky.embed.images", images: [{ image: blob, alt: post.alt, aspectRatio: { width: 1200, height: 1200 } }] },
      },
    }),
  });
  if (!res.ok) return { posted: false, reason: `post: ${res.status} ${(await res.text()).slice(0, 200)}` };
  return { posted: true, uri: ((await res.json()) as { uri: string }).uri };
}
