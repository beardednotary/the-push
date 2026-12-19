import Link from "next/link";
import { Bug, Plate } from "@/components/Chrome";
import { Poll } from "@/components/Poll";
import { TonightList } from "@/components/TonightList";
import { jsonLd } from "@/lib/archive";
import { prettyDay, puzzleNumber, todayKey } from "@/lib/day";
import { SITE_DESCRIPTION } from "@/lib/meta";

export const dynamic = "force-dynamic";

const SITE = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "The Push",
  alternateName: "Play The Push",
  url: "https://playthepush.com/",
  description: SITE_DESCRIPTION,
  publisher: { "@type": "Organization", name: "DahVio Studios", url: "https://dahvio.com" },
};

export default function Home() {
  const day = todayKey();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(SITE) }} />
      <section className="hero compact">
        <picture>
          <source media="(min-width: 700px)" srcSet="/hero-wide.jpg" />
          <img src="/hero-tall.jpg" alt="A wrestler walks out through the curtain into a packed arena" fetchPriority="high" />
        </picture>
        <div className="hero-shade" aria-hidden />
        <div className="hero-top">
          <Bug>
            <Plate tone="dark">No. {puzzleNumber(day)}</Plate>
          </Bug>
        </div>
        <div className="hero-copy wrap">
          <Plate tone="gold">Tonight&apos;s card · {prettyDay(day)}</Plate>
          <h1 className="chrome">
            Three matches.
            <br />
            One night.
          </h1>
          <p>Daily wrestling games. A new card drops every night at midnight Eastern.</p>
        </div>
      </section>
      <main className="wrap">
        <TonightList day={day} />
        <Poll />
        <section className="segment">
          <div className="meta">
            <Plate tone="dark">Post-show</Plate>
          </div>
          <h2 className="chrome">Yesterday&apos;s card</h2>
          <p>
            The answers, how everyone did, and the full Immaculate Ring answer key. Older cards live in{" "}
            <Link href="/archive" style={{ color: "var(--gold)" }}>the archive</Link>.
          </p>
          <Link className="cta ghost" href="/yesterday">
            <span>See the replay</span>
          </Link>
        </section>
        <section className="segment">
          <div className="meta">
            <Plate tone="gold">Championships</Plate>
          </div>
          <h2 className="chrome">The belts</h2>
          <p>Win the night or win the week. Daily and World Heavyweight titles for both games, with full title histories.</p>
          <Link className="cta ghost" href="/titles">
            <span>See the champions</span>
          </Link>
        </section>
        <section className="segment">
          <div className="meta">
            <Plate tone="dark">Stable wars</Plate>
          </div>
          <h2 className="chrome">Friend leagues</h2>
          <p>Start a league and drop the link in your group chat. Your crew gets its own nightly standings and its own belts.</p>
          <Link className="cta ghost" href="/league">
            <span>Start a league</span>
          </Link>
        </section>
        <section className="segment">
          <div className="meta">
            <Plate tone="red">Book a match</Plate>
          </div>
          <h2 className="chrome">Make your own Wordle</h2>
          <p>Pick any mystery wrestler and send the link. Your friends get eight guesses, and you see who got it and in how many.</p>
          <Link className="cta ghost" href="/challenge/new">
            <span>Pick a wrestler</span>
          </Link>
        </section>
      </main>
    </>
  );
}
