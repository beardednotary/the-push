import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { Bug, Plate } from "@/components/Chrome";
import { datedDay, jsonLd } from "@/lib/archive";
import { categoryHref, longName } from "@/lib/grid";
import { pageMeta } from "@/lib/meta";
import type { Wrestler } from "@/lib/ring";
import { appearances, categoriesOf, listed, starBySlug } from "@/lib/wrestlers";

// the past-card list grows at midnight Eastern, and must never reach tonight's card
export const dynamic = "force-dynamic";

type Params = { slug: string };

const BASE = "https://playthepush.com";
const SHOWN = 30;

function load({ slug }: Params): Wrestler {
  const w = starBySlug(slug);
  if (!w) notFound();
  return w;
}

/** One or two plain sentences: where they wrestled, what they held, the big moments. */
function summary(w: Wrestler): string {
  const groups = new Map(categoriesOf(w).map((g) => [g.group, g.items]));
  const names = (g: string) => (groups.get(g) ?? []).map(longName);
  const total = [...groups.values()].reduce((n, xs) => n + xs.length, 0);
  const parts = [`${w.name} counts for ${total} wrestling grid ${total === 1 ? "category" : "categories"}.`];
  const promos = (groups.get("promotion") ?? []).filter((c) => !["neverNxt", "aewWwe"].includes(c.id)).map(longName);
  if (promos.length) parts.push(`Wrestled for ${listed(promos)}.`);
  const belts = names("title");
  if (belts.length) parts.push(`${belts.length === 1 ? "A" : `${belts.length} titles:`} ${listed(belts)}.`);
  const big = names("accolade");
  if (big.length) parts.push(`${listed(big)}.`);
  const factions = names("faction");
  if (factions.length) parts.push(`Member of ${listed(factions)}.`);
  return parts.join(" ");
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const w = load(await params);
  return pageMeta(
    `/wrestler/${(await params).slug}`,
    `${w.name}: titles, eras and wrestling grid answers · The Push`,
    `${summary(w)} See every grid category and the past Immaculate Ring and Wrestling Wordle cards ${w.name} answered.`,
  );
}

export default async function WrestlerPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const w = load({ slug });
  const groups = categoriesOf(w);
  const cats = groups.flatMap((g) => g.items);
  const past = await appearances(w);
  const url = `${BASE}/wrestler/${slug}`;
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "Person",
      name: w.name,
      ...(w.aka.length ? { alternateName: w.aka } : {}),
      jobTitle: "Professional wrestler",
      description: summary(w),
      url,
      ...(groups.some((g) => g.group === "faction")
        ? { memberOf: groups.find((g) => g.group === "faction")!.items.map((c) => ({ "@type": "Organization", name: longName(c) })) }
        : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Wrestlers", item: `${BASE}/wrestler` },
        { "@type": "ListItem", position: 2, name: w.name, item: url },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <Bug>
        <Plate tone="dark">Wrestler</Plate>
      </Bug>
      <main className="wrap">
        <div className="headline" style={{ marginTop: 40 }}>
          <Plate tone="gold">Wrestler profile</Plate>
          <h1 className="chrome" style={{ fontSize: "clamp(48px, 12vw, 84px)", marginTop: 14 }}>
            {w.name}
          </h1>
        </div>
        <p className="muted">{summary(w)}</p>
        <Link className="cta" href="/ring">
          <span>Play tonight&apos;s Ring</span>
        </Link>

        <div className="section-head" style={{ marginTop: 34 }}>
          <Plate tone="gold">Grid categories</Plate>
          <Plate tone="dark">{cats.length}</Plate>
        </div>
        <p className="muted small">
          Every wrestling grid square {w.name} answers, in plain words. Each links to everyone else who fits it.
        </p>
        <div className="keylist">
          {groups.map((g) => (
            <div key={g.group} className="key">
              <h2 className="caps">{g.name}</h2>
              {g.items.map((c) => (
                <p key={c.id}>
                  <Link className="gold" href={categoryHref(c)}>
                    <b>{longName(c)}</b>
                  </Link>{" "}
                  <span className="muted">
                    {c.detail} One of {c.count}.
                  </span>
                </p>
              ))}
            </div>
          ))}
        </div>

        {past.length > 0 && (
          <>
            <div className="section-head" style={{ marginTop: 30 }}>
              <Plate tone="gold">On past cards</Plate>
              <Plate tone="dark">{past.length}</Plate>
            </div>
            <p className="muted small">
              Nights {w.name} answered a Ring square or was the Wordle mystery wrestler. Tonight&apos;s card joins this list
              after midnight Eastern.
            </p>
            <ol className="archive-list">
              {past.slice(0, SHOWN).map((d) => (
                <li key={d.n}>
                  <span className="no">{d.n}</span>
                  <span className="when">{datedDay(d.day)}</span>
                  <span className="links">
                    {d.wordle && (
                      <Link href={`/wordle/answers/${d.n}`}>
                        <b>Wrestling Wordle</b> answer
                      </Link>
                    )}
                    {d.squares.length > 0 && (
                      <Link href={`/ring/answers/${d.n}`}>
                        <b>Immaculate Ring</b>{" "}
                        {d.squares.map((s, i) => (
                          <Fragment key={`${s.r.id}-${s.c.id}`}>
                            {i > 0 && " · "}
                            {s.r.label} × {s.c.label}
                            {s.pct !== undefined && <b> (most picked, {s.pct}%)</b>}
                          </Fragment>
                        ))}
                      </Link>
                    )}
                  </span>
                </li>
              ))}
            </ol>
            {past.length > SHOWN && (
              <p className="muted small">
                And {past.length - SHOWN} earlier nights in the <Link className="gold" href="/archive">archive</Link>.
              </p>
            )}
          </>
        )}

        {w.aka.length > 0 && (
          <>
            <div className="section-head" style={{ marginTop: 30 }}>
              <Plate tone="gold">Other names</Plate>
            </div>
            <p className="muted small">Any of these finds {w.name} in the games&apos; search.</p>
            <ul className="names">
              {w.aka.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </>
        )}

        <div className="section-head" style={{ marginTop: 30 }}>
          <Plate tone="gold">Tonight&apos;s card</Plate>
        </div>
        <p className="muted">
          A new wrestling grid, Wrestling Wordle and Daily Five every night. Will {w.name} fit a square tonight?
        </p>
        <Link className="cta" href="/">
          <span>Play tonight&apos;s card</span>
        </Link>
        <p className="muted small" style={{ marginTop: 16 }}>
          <Link className="gold" href="/wrestler">
            Every wrestler
          </Link>{" "}
          ·{" "}
          <Link className="gold" href="/grid">
            Grid guide
          </Link>
        </p>
      </main>
    </>
  );
}
