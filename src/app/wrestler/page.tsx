import type { Metadata } from "next";
import Link from "next/link";
import { Bug, Plate } from "@/components/Chrome";
import { jsonLd } from "@/lib/archive";
import { pageMeta } from "@/lib/meta";
import { profileHref, stars } from "@/lib/wrestlers";

export const metadata: Metadata = pageMeta(
  "/wrestler",
  "Wrestler profiles: titles, eras and grid categories · The Push",
  "The best-known names in the wrestling grid: every title, promotion, faction and era each one counts for, and the past Immaculate Ring and Wrestling Wordle cards they answered.",
);

const BASE = "https://playthepush.com";

export default function WrestlersPage() {
  const all = stars();
  const list = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Wrestler profiles",
    itemListElement: all.map((w, i) => ({ "@type": "ListItem", position: i + 1, name: w.name, url: `${BASE}${profileHref(w)}` })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(list) }} />
      <Bug>
        <Plate tone="dark">Wrestlers</Plate>
      </Bug>
      <main className="wrap">
        <div className="headline" style={{ marginTop: 40 }}>
          <Plate tone="gold">Wrestler profiles</Plate>
          <h1 className="chrome" style={{ fontSize: "clamp(52px, 13vw, 84px)", marginTop: 14 }}>
            The roster.
          </h1>
        </div>
        <p className="muted">
          The {all.length} best-known names in the game, best known first. Each profile lists every grid category they
          count for and the past cards they answered.
        </p>
        <Link className="cta" href="/ring">
          <span>Play tonight&apos;s Ring</span>
        </Link>

        <div className="section-head" style={{ marginTop: 30 }}>
          <Plate tone="gold">Every profile</Plate>
          <Plate tone="dark">{all.length}</Plate>
        </div>
        <ol className="names">
          {all.map((w) => (
            <li key={w.id}>
              <Link className="wlink" href={profileHref(w)!}>
                {w.name}
              </Link>
              {w.aka[0] && <span className="aka">aka {w.aka.slice(0, 2).join(", ")}</span>}
            </li>
          ))}
        </ol>
        <p className="muted small" style={{ marginTop: 16 }}>
          <Link className="gold" href="/grid">
            Grid guide: every category
          </Link>
        </p>
      </main>
    </>
  );
}
