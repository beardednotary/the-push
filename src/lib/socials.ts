// The Push's own pages elsewhere: the footer lists them, and the Daily Five's results invite
// players to follow along for the Shorts. Clicks show in Google Analytics as outbound clicks.
export const SOCIALS = [
  { name: "YouTube", href: "https://www.youtube.com/channel/UC3FKbSF1Jg2NyJa4WDlWg3A" },
  { name: "Instagram", href: "https://www.instagram.com/playthepush/" },
  { name: "Facebook", href: "https://www.facebook.com/profile.php?id=61597607730230" },
  { name: "Threads", href: "https://www.threads.com/@playthepush" },
  { name: "Bluesky", href: "https://bsky.app/profile/playthepush.bsky.social" },
  { name: "X", href: "https://x.com/playthepush" },
] as const;

/** The tip jar: a plain link, no third-party widget script. Shown in the footer and after a
 *  finished card while it's set; empty hides it everywhere. */
export const SUPPORT_URL = "https://buymeacoffee.com/dahvio";
