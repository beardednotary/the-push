import sharp from "sharp";
import { SOCIAL_GAMES, type SocialGame } from "@/lib/social";

// A JPEG copy of a daily social image (/social/GAME/N), for Instagram, which takes only JPEGs.
export async function GET(req: Request, { params }: { params: Promise<{ game: string; n: string }> }) {
  const { game, n } = await params;
  if (!SOCIAL_GAMES.includes(game as SocialGame) || !/^\d+$/.test(n)) return new Response("not found", { status: 404 });
  const png = await fetch(`${new URL(req.url).origin}/social/${game}/${n}`);
  if (!png.ok) return new Response("not found", { status: png.status });
  const jpg = await sharp(Buffer.from(await png.arrayBuffer())).flatten({ background: "#07080b" }).jpeg({ quality: 90 }).toBuffer();
  return new Response(new Uint8Array(jpg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600, s-maxage=86400" },
  });
}
