import Link from "next/link";
import { money, type SessionType } from "@/lib/site";

/**
 * The card shapes the site reuses. They live together because they share one
 * decision worth stating once: a card is a link only when the whole card goes
 * somewhere, and when it does, exactly one anchor covers it. Nested links and
 * duplicate "Learn more" anchors are why card grids are miserable with a screen reader
 * and a keyboard — you tab three times per card to move once.
 *
 * GuideCard lived here until the owner took guide selling off the site (2026-08-27).
 */

export function SessionCard({
  session,
  href,
}: {
  session: SessionType;
  href?: string;
}) {
  /* No "Most booked" badge. The full hour wore one from 2026-11-04, on a site that had
     not taken a single booking: social proof we made up, on the site of an owner who
     tells his audience to distrust exactly that. If a badge ever comes back it reads a
     real count. */
  return (
    <div className="card relative flex flex-col p-6">
      <p className="eyebrow">{session.minutes} minutes</p>
      <h3 className="mt-2 text-xl text-bone">{session.name}</h3>
      <p className="mt-3 font-display text-3xl font-extrabold text-bone">
        {money(session.price)}
      </p>
      <p className="mt-4 text-sm leading-relaxed text-bone/90">{session.forWho}</p>
      {/* flex-1 so the button lands on the card floor. Without it a card with two
          bullets puts its CTA higher than the card beside it with three, and a row of
          pricing cards with unaligned buttons reads as a rendering fault. */}
      <ul className="mt-5 flex-1 space-y-2 border-t border-line pt-5 text-sm text-muted">
        {session.includes.map((i) => (
          <li key={i} className="flex gap-2.5">
            <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-ember" />
            <span>{i}</span>
          </li>
        ))}
      </ul>
      {/* The link carries the session, so the form opens with it chosen. It used to be
          /consulting#book for both cards, and the choice was dropped on arrival. */}
      <Link href={href ?? `/consulting?session=${session.slug}#book`} className="btn-primary mt-6 w-full">
        Book {session.name}
      </Link>
    </div>
  );
}

/**
 * A review, as text.
 *
 * The live site publishes all six of its reviews as image files (R1.png to R6.png),
 * so the text is invisible to Google, invisible to a screen reader, and unreadable by
 * anyone auditing the site. For a consultant that is the product being hidden.
 *
 * Only real quotes reach this card: app/reviews/page.tsx leaves out every REVIEWS entry
 * still marked PLACEHOLDER, and the page is a 404 until one is real. It used to draw a
 * placeholder as a dashed "To supply" box addressed to him.
 */
export function ReviewCard({
  quote,
  who,
  context,
}: {
  quote: string;
  who: string;
  context?: string;
}) {
  return (
    <figure className="card flex flex-col p-6">
      <blockquote className="flex-1 text-[15px] leading-relaxed text-bone">
        &ldquo;{quote}&rdquo;
      </blockquote>
      {/* His reviews were posted without names, so a card with no name has no caption line. */}
      {who || context ? (
        <figcaption className="mt-5 border-t border-line pt-4 text-sm">
          {who ? <span className="font-semibold text-bone">{who}</span> : null}
          {who && context ? <span className="text-muted"> &middot; </span> : null}
          {context ? <span className="text-muted">{context}</span> : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
