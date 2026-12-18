// After a finished Daily Five: one quiet line pointing to the Shorts made from the archive.
import { SOCIALS } from "@/lib/socials";

export function Follow() {
  return (
    <section className="follow" aria-label="Follow The Push">
      <p>
        <b>Follow The Push.</b> Shorts of the archive&apos;s hardest questions, and how many players got them.
      </p>
      <div className="follow-links">
        {SOCIALS.map((s) => (
          <a key={s.name} className="plate dark" href={s.href} target="_blank" rel="noopener">
            <span>{s.name}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
