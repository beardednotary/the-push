"use client";
// Where a new player came from, so the post-game screens can offer a follow on that network
// instead of an email or notification (RemindMe). Kept on this device only, in localStorage:
//   push:since     the day this device first visited, or "regular" for anyone who'd already
//                  played on an earlier day when this shipped
//   push:from      the first network they arrived from (utm_source, else the referring site)
//   push:followed  the network they tapped Follow on
import { useEffect, useState } from "react";
import { addDays, todayKey } from "@/lib/day";
import { FOLLOW_SOURCES, SOCIAL_SOURCES, sourceFromReferrer, type FollowSource } from "@/lib/share";
import { SOCIALS } from "@/lib/socials";
import { safeGet, safeSet } from "./client";

const NEW_FOR_DAYS = 3; // a player's first three nights

/** Has this device played a game on an earlier day? Saved games and finish popups end in their day. */
function playedBefore(today: string) {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const day = /^push:.*:(\d{4}-\d{2}-\d{2})$/.exec(localStorage.key(i) ?? "")?.[1];
      if (day && day < today) return true;
    }
  } catch {}
  return false;
}

/** On every page load (Tracking): note the first visit and the network it came from. */
export function noteArrival(utmSource: string | null) {
  const today = todayKey();
  if (!safeGet("push:since")) safeSet("push:since", playedBefore(today) ? "regular" : today);
  if (safeGet("push:from")) return;
  let from: string | null = SOCIAL_SOURCES.includes(utmSource as (typeof SOCIAL_SOURCES)[number]) ? utmSource : null;
  if (!from && document.referrer) {
    try {
      const host = new URL(document.referrer).hostname;
      if (host !== location.hostname) from = sourceFromReferrer(host);
    } catch {}
  }
  if (from) safeSet("push:from", from);
}

export interface FollowOffer {
  source: FollowSource;
  name: string; // "Threads"
  href: string;
}

const offerFor = (source: FollowSource): FollowOffer | null => {
  const name = source === "x" ? "X" : source === "youtube" ? "YouTube" : source[0].toUpperCase() + source.slice(1);
  const s = SOCIALS.find((s) => s.name === name);
  return s ? { source, name, href: s.href } : null;
};

/** The follow to offer this player, if any: new (first three nights), came from a network we're on,
 *  and hasn't followed yet. `followed` is the network they just tapped, for the thank-you line. */
export function useFollowOffer() {
  const [offer, setOffer] = useState<FollowOffer | null>(null);
  const [followed, setFollowed] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const done = safeGet("push:followed");
      setFollowed(done);
      const since = safeGet("push:since");
      const from = safeGet("push:from") as FollowSource | null;
      const fresh = !!since && since !== "regular" && since > addDays(todayKey(), -NEW_FOR_DAYS);
      setOffer(fresh && !done && from && FOLLOW_SOURCES.includes(from) ? offerFor(from) : null);
    };
    read();
    window.addEventListener("push:followed", read);
    return () => window.removeEventListener("push:followed", read);
  }, []);
  return { offer, followed };
}

export function markFollowed(source: FollowSource) {
  safeSet("push:followed", source);
  window.dispatchEvent(new Event("push:followed"));
}
