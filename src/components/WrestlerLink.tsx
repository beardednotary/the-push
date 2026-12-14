// A wrestler's name, linked to their profile when they have one (stars only).
import Link from "next/link";
import { Fragment } from "react";
import { profileHref } from "@/lib/wrestlers";

export function WrestlerLink({ name, id }: { name: string; id?: number }) {
  const href = profileHref(id ?? name);
  return href ? (
    <Link className="wlink" href={href}>
      {name}
    </Link>
  ) : (
    <>{name}</>
  );
}

/** "A, B, C" with each name linked where it can be; `after` adds text behind a name (a pick share). */
export function NameList({ names, after }: { names: string[]; after?: (i: number) => string }) {
  return (
    <>
      {names.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && ", "}
          <WrestlerLink name={n} />
          {after?.(i)}
        </Fragment>
      ))}
    </>
  );
}
