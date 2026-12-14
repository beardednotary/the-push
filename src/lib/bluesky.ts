// Posts the daily grid to Bluesky with an app password (BLUESKY_HANDLE, BLUESKY_APP_PASSWORD;
// secrets, set in Vercel). Plain XRPC calls, no SDK. Once a day, after midnight Eastern's card.
import { socialPost } from "./social";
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
  if (at >= 0) out.push({ index: { byteStart: byteAt(at), byteEnd: byteAt(at + shown.length) }, features: [{ $type: "app.bsky.richtext.facet#link", uri: link }] });
  for (const m of text.matchAll(/#(\w+)/g)) {
    const i = m.index ?? 0;
    out.push({ index: { byteStart: byteAt(i), byteEnd: byteAt(i + m[0].length) }, features: [{ $type: "app.bsky.richtext.facet#tag", tag: m[1] }] });
  }
  return out;
}

export async function postBluesky({ force = false } = {}): Promise<{ posted: boolean; reason?: string; uri?: string }> {
  const identifier = process.env.BLUESKY_HANDLE;
  const password = process.env.BLUESKY_APP_PASSWORD;
  if (!identifier || !password) return { posted: false, reason: "BLUESKY_HANDLE / BLUESKY_APP_PASSWORD not set" };
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return { posted: false, reason: "not production" };
  const today = todayKey();
  if (!force && !(await store.setOnce(`bluesky:posted:${today}`, "1"))) return { posted: false, reason: "already posted today" };

  const post = await socialPost(today);
  const session = await fetch(`${PDS}/com.atproto.server.createSession`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  if (!session.ok) return { posted: false, reason: `sign-in failed: ${session.status}` };
  const { accessJwt, did } = (await session.json()) as { accessJwt: string; did: string };
  const auth = { Authorization: `Bearer ${accessJwt}` };

  const img = await fetch(post.image);
  if (!img.ok) return { posted: false, reason: `grid image: ${img.status}` };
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
