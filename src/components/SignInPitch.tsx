"use client";
import { SignInNudge } from "./account";
import { Backstage } from "./client";

/** After a game, one sign-in pitch at most: Backstage when a badge or streak is at stake, else the plain nudge. */
export function SignInPitch({ day }: { day: string }) {
  return <Backstage day={day} fallback={<SignInNudge />} />;
}
