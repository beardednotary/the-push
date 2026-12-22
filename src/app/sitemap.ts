import type { MetadataRoute } from "next";
import { pastDays } from "@/lib/archive";
import { categoryHref } from "@/lib/grid";
import { allCriteria } from "@/lib/ring";
import { hadWordle } from "@/lib/wordle";
import { profileHref, stars } from "@/lib/wrestlers";

const BASE = "https://playthepush.com";

// rebuilt hourly so last night's card joins soon after midnight Eastern
export const revalidate = 3600;

// Search Console, Dec 22 2026: 3 of 551 listed pages indexed, 478 "Discovered - currently not indexed".
// A young site with few links gets a small crawl budget, so the sitemap lists only what's most worth
// a search visit: the games and hubs, the last three weeks of answer pages, the category pages
// people search for (titles, big wins, factions, promotions) and the best-known wrestlers.
// Everything else stays live and linked from the hubs, for Google to reach once it trusts the site more.
const RECENT_NIGHTS = 21;
const TOP_WRESTLERS = 60;
const SEARCHED_GROUPS = new Set(["title", "accolade", "faction", "promotion"]);

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  // a past card never changes once its night is over
  const archive = pastDays().slice(0, RECENT_NIGHTS).flatMap(({ n, day }) => {
    const lastModified = new Date(`${day}T12:00:00Z`);
    return [
      { url: `${BASE}/ring/answers/${n}`, lastModified, changeFrequency: "monthly" as const, priority: 0.6 },
      { url: `${BASE}/five/answers/${n}`, lastModified, changeFrequency: "monthly" as const, priority: 0.5 },
      ...(hadWordle(day) ? [{ url: `${BASE}/wordle/answers/${n}`, lastModified, changeFrequency: "monthly" as const, priority: 0.5 }] : []),
    ];
  });
  // the grid guide only changes when the data is re-imported. Only the category pages are
  // listed: the ~1,400 pair pages stay live and linked from them, but a young site's crawl
  // budget goes further on the pages people search for (Search Console, Dec 2026: 1,542
  // "Discovered - currently not indexed", nearly all pair pages).
  const guide = allCriteria().filter((c) => SEARCHED_GROUPS.has(c.group)).map((c) => ({ url: `${BASE}${categoryHref(c)}`, changeFrequency: "monthly" as const, priority: 0.5 }));
  // one profile per star; like the guide, they change only with a data import
  const profiles = stars().slice(0, TOP_WRESTLERS).map((w) => ({ url: `${BASE}${profileHref(w)}`, changeFrequency: "weekly" as const, priority: 0.5 }));
  return [
    { url: `${BASE}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/five`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/ring`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/wordle`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/challenge/new`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/ring/japan`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${BASE}/titles`, lastModified: now, changeFrequency: "daily", priority: 0.6 },
    { url: `${BASE}/yesterday`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${BASE}/archive`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${BASE}/grid`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE}/poll`, lastModified: now, changeFrequency: "daily", priority: 0.6 },
    { url: `${BASE}/polls`, lastModified: now, changeFrequency: "daily", priority: 0.6 },
    ...archive,
    ...guide,
    { url: `${BASE}/wrestler`, changeFrequency: "weekly", priority: 0.6 },
    ...profiles,
    { url: `${BASE}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
