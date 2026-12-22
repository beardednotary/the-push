import { SOCIALS } from "./socials";

// JSON-LD for the pages that have no richer type of their own: the games and the hub pages.
// Answer, grid and wrestler pages build theirs in place.

const BASE = "https://playthepush.com";

export const SITE_NAME = "The Push";

/** The Push itself, with its logo and social accounts. */
export const PUSH_ORG = {
  "@type": "Organization",
  name: SITE_NAME,
  url: `${BASE}/`,
  logo: `${BASE}/icon-512.png`,
  sameAs: SOCIALS.map((s) => s.href),
  parentOrganization: { "@type": "Organization", name: "DahVio Studios", url: "https://dahvio.com" },
};

const crumbs = (path: string, name: string) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${BASE}/` },
    { "@type": "ListItem", position: 2, name, item: `${BASE}${path}` },
  ],
});

/** A free, in-browser daily game. */
export function gameLd(path: string, name: string, description: string): object[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name,
      url: `${BASE}${path}`,
      description,
      applicationCategory: "GameApplication",
      applicationSubCategory: "Wrestling trivia",
      operatingSystem: "Any",
      browserRequirements: "Requires JavaScript",
      inLanguage: "en",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: PUSH_ORG,
    },
    crumbs(path, name),
  ];
}

/** A hub or listing page. */
export function pageLd(path: string, name: string, description: string, type: "WebPage" | "CollectionPage" = "WebPage"): object[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": type,
      name,
      url: `${BASE}${path}`,
      description,
      inLanguage: "en",
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: `${BASE}/` },
    },
    crumbs(path, name),
  ];
}
