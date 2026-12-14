// Wrestler profiles (/wrestler/<slug>): one page per star, built from the Ring data. They answer
// searches like "<wrestler> titles" or "<wrestler> immaculate grid" and send people to the games.
// Past cards only: the history never reads tonight's card, so no profile spoils it.
import { pastRing, pastDays, type PastDay } from "./archive";
import { picksKey } from "./cards";
import { ringOverrides } from "./disputes";
import { todayKey } from "./day";
import { allCriteria, cellCriteria, checkGuess, type Criterion, type Grid, type Wrestler } from "./ring";
import { store } from "./store";
import { hadWordle, pastWordle } from "./wordle";
import data from "../../data/generated/ring.json";

/** Only stars get a page (the same bar the grid builder calls a star): smaller names make thin pages. */
export const STAR_POP = 500;

/** The grid guide's order and names for the category groups. */
export const GROUPS: [string, string][] = [
  ["promotion", "Promotions"],
  ["title", "Championships"],
  ["accolade", "Accolades"],
  ["match", "Match types"],
  ["era", "Eras"],
  ["faction", "Factions"],
  ["life", "Outside the ring"],
  ["name", "Names"],
  ["place", "Birthplace"],
];

const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// ring.json is sorted by popularity, so the best known come first everywhere
const STARS = (data.wrestlers as Wrestler[]).filter((w) => w.pop >= STAR_POP);
const BY_SLUG = new Map<string, Wrestler>();
const SLUG = new Map<number, string>();
const BY_NAME = new Map<string, Wrestler>();
for (const w of STARS) {
  let s = slugify(w.name);
  if (BY_SLUG.has(s)) s = `${s}-${w.id}`; // a namesake keeps its own URL
  BY_SLUG.set(s, w);
  SLUG.set(w.id, s);
  if (!BY_NAME.has(w.name)) BY_NAME.set(w.name, w);
}

export const stars = (): readonly Wrestler[] => STARS;
export const starBySlug = (s: string) => BY_SLUG.get(s);

/** The profile URL, or null for a wrestler without a page. */
export function profileHref(w: Wrestler | number | string): string | null {
  const id = typeof w === "string" ? BY_NAME.get(w)?.id : typeof w === "number" ? w : w.id;
  const slug = id === undefined ? undefined : SLUG.get(id);
  return slug ? `/wrestler/${slug}` : null;
}

/** The wrestler's categories, in the grid guide's group order. */
export function categoriesOf(w: Wrestler): { group: string; name: string; items: Criterion[] }[] {
  const mine = allCriteria().filter((c) => w.tags.includes(c.id));
  return GROUPS.map(([group, name]) => ({ group, name, items: mine.filter((c) => c.group === group) })).filter((g) => g.items.length);
}

export interface Appearance extends PastDay {
  squares: { r: Criterion; c: Criterion; pct?: number }[]; // squares they fit; pct when they were a most-picked answer
  wordle: boolean;
}

interface Night extends PastDay {
  grid: Grid;
  counts: Record<string, number>;
  wordle: number | null;
}

let nights: { today: string; all: Promise<Night[]> } | null = null;

/** Every past night's grid, Ring picks and Wordle answer; read once per night per server instance. */
function pastNights(today = todayKey()): Promise<Night[]> {
  if (nights?.today !== today) {
    const all = Promise.all(
      pastDays(today).map(async (d) => {
        const [grid, counts, wordle] = await Promise.all([
          pastRing(d.day),
          store.counts(picksKey(d.day)),
          hadWordle(d.day) ? pastWordle(d.day).then((w) => w.id) : Promise.resolve(null),
        ]);
        return { ...d, grid, counts, wordle };
      }),
    );
    nights = { today, all };
    // a failed read shouldn't stick for the rest of the night
    all.catch(() => {
      if (nights?.all === all) nights = null;
    });
  }
  return nights.all;
}

/** The three most-picked wrestlers of a square, with their share of the right answers. */
function topPicks(counts: Record<string, number>, cell: number): Map<number, number> {
  const total = counts[`${cell}:total`] ?? 0;
  const top = Object.entries(counts)
    .filter(([k]) => k.startsWith(`${cell}:`) && !k.endsWith(":total"))
    .map(([k, n]) => [Number(k.split(":")[1]), n] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  return new Map(top.map(([id, n]) => [id, total ? Math.round((100 * n) / total) : 0]));
}

/** Past cards (newest first) where this wrestler fit a Ring square or was the Wordle answer. */
export async function appearances(w: Wrestler): Promise<Appearance[]> {
  const [all, extra] = await Promise.all([pastNights(), ringOverrides()]);
  const out: Appearance[] = [];
  for (const night of all) {
    const squares: Appearance["squares"] = [];
    for (let cell = 0; cell < 9; cell++) {
      if (!checkGuess(night.grid, cell, w.id, extra).correct) continue;
      const [r, c] = cellCriteria(night.grid, cell);
      squares.push({ r, c, pct: topPicks(night.counts, cell).get(w.id) });
    }
    const wordle = night.wordle === w.id;
    if (squares.length || wordle) out.push({ n: night.n, day: night.day, squares, wordle });
  }
  return out;
}

/** "WWE, NXT and WCW". */
export function listed(xs: string[]): string {
  return xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}
