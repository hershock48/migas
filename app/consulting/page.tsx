import type { Metadata } from "next";
import { getImageProps } from "next/image";
import Link from "next/link";
import Booking from "@/components/Booking";
import Faq from "@/components/Faq";
import MiniForm from "@/components/MiniForm";
import { ReviewCard } from "@/components/cards";
import { requestCall } from "@/app/actions";
import { AVAILABILITY, CONSULT_REVIEWS, CONSULT_TOPICS, FAQ, HAVE_READY, PROCESS, SESSIONS, money } from "@/lib/site";
import { openSlots } from "@/lib/availability";
import { bookingExists, getBooking, getsReminder, type Booking as BookingRecord } from "@/lib/bookings";
import { mailConfigured } from "@/lib/mail";
import { payConfigured, payKeyOk, payLinkShaped, payPath } from "@/lib/pay";
import roomAisle from "@/public/assets/rooms/flower-aisle.webp";

export const metadata: Metadata = {
  title: "Consulting",
  description:
    "Book a cultivation consult: a half hour at $250 or a full hour at $400. You fill in a short profile of your room first, and we read it ahead of time.",
};

/**
 * PER REQUEST, AND IT HAS TO BE. This said "slots are generated per request, not at
 * build, or the calendar would be frozen on the day of the deploy" — the right intent
 * against the wrong directive. `revalidate = 3600` does not render per request. It
 * prerenders at BUILD time and then regenerates at most hourly, and regeneration is
 * triggered BY a request: the visitor who arrives after a quiet spell is served the old
 * HTML and only kicks off the rebuild for whoever comes next. On a site with steady
 * traffic that is an hour of staleness. On a brand-new consultancy site with none, the
 * cached page ages until something asks for it, and Next's default `expire` is a year.
 *
 * That matters here because the slot values are baked into the HTML as radio inputs and
 * the server action re-validates them against the real clock. Stale HTML therefore
 * offers times the server will refuse. Measured against the real slotGrid, taking a page
 * built on a Monday and re-validating every slot in it:
 *
 *     +1 day    6 of 72 slots rejected
 *     +7 days  36 of 72
 *   +14 days  72 of 72 — every time the page offers is refused, the form is dead
 *
 * and the visitor's only feedback is "That time is no longer open. Pick another." on
 * every single alternative, with a reload serving the same stale page. Nothing logs it.
 *
 * So: dynamic. The page reads a config object and formats dates — there is no database
 * call to protect and nothing to gain from caching the result. Correctness over a cached
 * HTML document for a form that takes money.
 */
export const dynamic = "force-dynamic";

/** A transparent pixel, inline: the hero photo's src on a phone, which fetches nothing. */
const NO_PHOTO = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export default async function Consulting({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string; unpaid?: string; pay?: string; ref?: string; k?: string; session?: string }>;
}) {
  // Stored windows minus blocked dates minus his calendar. See lib/availability.ts;
  // the page stays force-dynamic for the same reason it always was, plus one more:
  // the busy feed can change between any two requests.
  const days = await openSlots();
  // Back from the payment page. Only the reference is echoed, and only its shape.
  const sp = await searchParams;
  const refOf = (v?: string) => (v && /^MG-[A-Z0-9]{6}$/.test(v) ? v : null);
  // Back from Stripe without paying: see cameBack below. Its booking, if it is
  // still there, decides the banner: not completed, or paid in the meantime.
  const back = await cameBack(refOf(sp.unpaid), sp.k);
  const backBooking = typeof back === "object" ? back : null;
  const unpaid = back === "unread" ? refOf(sp.unpaid) : backBooking && !backBooking.paidAt ? backBooking.ref : null;
  const paid = refOf(sp.paid) ?? (backBooking?.paidAt ? backBooking.ref : null);
  // The banner is only shown for a booking that exists, and only says "paid"
  // when the payment notice has arrived. It used to thank anyone who typed
  // ?paid= and a well-formed reference into the address.
  const paidFor = backBooking?.paidAt ? backBooking : paid ? await getBooking(paid).catch(() => null) : null;
  /* Back from the pay link without having paid: the grower pressed back on
     Stripe's page (?unpaid=), or the page could not be opened (?pay=later).
     Both come with the link's own key, and the button to try again is only
     drawn when that key is right. Without it, anyone who typed a reference
     into the address would be handed that booking's pay link. */
  const payNote = back === "gone" ? "gone" : sp.pay === "gone" || sp.pay === "off" || sp.pay === "later" ? sp.pay : null;
  const retryRef = unpaid ?? (payNote === "later" ? refOf(sp.ref) : null);
  // The key is the booking's own (lib/pay.ts), so the booking is looked up to
  // check it. Only for a key of the right shape: anything else costs no lookup.
  // Back from Stripe, cameBack has read it already.
  const retryFor =
    retryRef && payConfigured() && payLinkShaped(retryRef, sp.k)
      ? backBooking?.ref === retryRef
        ? backBooking
        : await getBooking(retryRef).catch(() => null)
      : null;
  const retryPay = retryFor && payKeyOk(retryFor, sp.k) ? payPath(retryFor) : null;
  const mailOn = mailConfigured();
  const reminderOn = mailOn && Boolean(process.env.CRON_SECRET) && Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  // A session chosen on the link that brought them here (the home page's price cards).
  // Only a real slug gets through; anything else opens the wizard at step 1 as before.
  const initialSession = SESSIONS.some((s) => s.slug === sp.session) ? sp.session : undefined;
  const cardPayment = payConfigured();
  // The photo beside the hero, from lg up. See the note where it is drawn.
  const { props: hero } = getImageProps({
    src: roomAisle,
    alt: "A flower room late in flower, seen down the aisle, the canopy level under rows of LED light bars.",
    sizes: "(min-width: 1280px) 440px, 34vw",
    loading: "eager",
    fetchPriority: "high",
  });

  return (
    <>
      <section className="wrap pt-14 sm:pt-20">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center lg:gap-16">
          <div className="reveal">
            <p className="eyebrow">Consulting</p>
            <h1 className="mt-5 text-[2.4rem] leading-[1.05] sm:text-6xl">
              Talk through your room <span className="text-flare">with us</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-bone/85">
              When you book, you fill in a short profile of your room, with the stage,
              canopy, media, feed, lights and runoff, and add a few photos. We read it ahead
              of time, so you don&rsquo;t spend the call answering setup questions.
            </p>
            {/* What a call is for, in his words from the 2026-11-04 email. It had its own
                section further down, under a pair of price cards that repeated step 1 of
                the form. Here it answers "is this for me" before the visitor scrolls. */}
            <ul className="mt-6 grid max-w-2xl gap-x-6 gap-y-2 sm:grid-cols-2">
              {CONSULT_TOPICS.map((t) => (
                <li key={t} className="flex gap-3 text-[15px] leading-snug text-bone/90">
                  <span className="dot mt-[7px] shrink-0 bg-flare" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
            {/* Both prices beside the button, so nobody has to open the form to find out
                what it costs. Each one is a link that opens the form with that session
                already chosen. */}
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link href="#book" className="btn-primary">
                Book a call
              </Link>
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                {SESSIONS.map((s) => (
                  <Link key={s.slug} href={`/consulting?session=${s.slug}#book`} className="py-1 hover:text-flare">
                    {s.name} <span className="font-semibold text-bone">{money(s.price)}</span>
                  </Link>
                ))}
              </p>
            </div>
          </div>
          {/* His room, beside the promise. Desktop only: on a phone it would put a screen of
              photograph between the visitor and the form, and the home page carries the
              pictures there.
              NOT LAZY, AND STILL NOTHING ON A PHONE. On a desktop this photo is the largest
              paint, and loading="lazy" held its request back until layout, at low
              priority. Its only source is for lg up, the width this column shows from: a
              desktop finds the photo in the HTML and fetches it at once, at high priority,
              and a phone matches no source and gets the empty inline src instead. */}
          <div className="reveal hidden lg:block">
            <div className="overflow-hidden rounded-xl2 border border-line">
              <picture>
                <source media="(min-width: 1024px)" srcSet={hero.srcSet} sizes={hero.sizes} />
                {/* A plain img on purpose: see the note above. */}
                <img {...hero} src={NO_PHOTO} srcSet={undefined} sizes={undefined} className="drift aspect-[4/5] h-auto w-full object-cover" />
              </picture>
            </div>
          </div>
        </div>
      </section>

      {/* ── How it runs ──────────────────────────────────────────────────────── */}
      <section id="how" className="wrap mt-24 sm:mt-32">
        <div className="reveal max-w-2xl">
          <p className="eyebrow">Before, during, after</p>
          <h2 className="mt-4 text-3xl sm:text-4xl">What happens around the call</h2>
        </div>
        <ol className="reveal mt-12 grid gap-px overflow-hidden rounded-xl2 border border-line bg-line md:grid-cols-3">
          {PROCESS.map((p, i) => (
            <li key={p.step} className="flex flex-col bg-ink-panel p-7">
              <p className="font-display text-sm font-bold uppercase tracking-[0.16em] text-flare">
                {String(i + 1).padStart(2, "0")} &middot; {p.step}
              </p>
              <h3 className="mt-4 text-xl leading-snug text-bone">{p.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{p.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── What growers say ─────────────────────────────────────────────────
          Two of his six reviews, where a visitor decides (see CONSULT_REVIEWS in
          lib/site.ts for why these two). The heading says whose words they are
          and no more: none of them is about a call. */}
      {CONSULT_REVIEWS.length > 0 && (
        <section className="wrap mt-24 sm:mt-32">
          <div className="reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Reviews</p>
              <h2 className="mt-4 text-3xl sm:text-4xl">What growers say</h2>
            </div>
            <Link href="/reviews" className="btn-ghost">
              Read all the reviews
            </Link>
          </div>
          <div className="reveal mt-10 grid gap-6 md:grid-cols-2">
            {CONSULT_REVIEWS.map((r) => (
              <ReviewCard key={r.quote} quote={r.quote} who={r.who} context={r.context} />
            ))}
          </div>
        </section>
      )}

      {/* ── The booking flow ─────────────────────────────────────────────────
          The "Two lengths" section that sat here is gone: two price cards, each with a
          Book button, directly above a form whose first step is the same two choices with
          the same words. The cards' bullets moved into step 1, and the prices into the
          hero. One place to choose. */}
      <section id="book" className="wrap mt-24 sm:mt-32">
        <div className="reveal max-w-2xl">
          <p className="eyebrow">Book</p>
          <h2 className="mt-4 text-3xl sm:text-4xl">Book a call</h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            Pick a session, describe the room, pick a time, and tell us where to send the
            invite.
          </p>
        </div>
        <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-10">
          {/* WHAT TO HAVE READY, BESIDE THE FORM. It was the last section before the FAQ,
              after the form and after the callback box, so it reached people who had
              already booked. First in the source so a phone shows it above the form, as a
              closed disclosure that costs one line until somebody wants it; on a desktop
              it is an open card beside the form, moved to the right with order-last. The
              desktop card holds nothing focusable, so the visual order and the tab order
              never disagree. */}
          <aside className="reveal lg:sticky lg:top-24 lg:order-last">
            {/* Padded on the summary, so the whole card opens it, not only its one line. */}
            <details className="card group lg:hidden">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-5 text-[15px] font-semibold text-bone group-open:pb-0 [&::-webkit-details-marker]:hidden">
                Have these ready
                <span className="font-normal text-muted">{HAVE_READY.length} things</span>
                <svg aria-hidden viewBox="0 0 12 8" className="ml-auto h-2 w-3 text-muted transition-transform group-open:rotate-180">
                  <path d="M1 1.9 6 6.1 11 1.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <div className="px-5 pb-5">
                <ReadyList />
              </div>
            </details>
            <div className="card hidden p-6 lg:block">
              <p className="eyebrow">Checklist</p>
              <h3 className="mt-3 text-xl leading-snug text-bone">What to have ready</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                The form asks for some of this. Have the rest handy for the call.
              </p>
              <ReadyList />
            </div>
          </aside>

          <div className="reveal min-w-0">
            {paid && paidFor && (
              <p className="mb-8 rounded-xl2 border border-ember/60 bg-ink-panel px-6 py-5 text-[15px] text-bone" role="status">
                {/* The email is sent by the payment notice (app/api/stripe/webhook), so it is
                    only promised when mail is on. The reminder only when one is still to come. */}
                {paidFor?.paidAt
                  ? "Paid, thank you. "
                  : mailOn
                    ? "Thank you. Your payment is being confirmed, and we'll email you when it is. "
                    : "Thank you. Your payment is being confirmed. Reload this page in a minute and it shows as paid. "}
                Booking <span className="font-display font-bold">{paid}</span> is held{reminderOn && getsReminder(paidFor) && !paidFor.reminderSentAt ? ", and a reminder goes out the day before" : ""}.
              </p>
            )}
            {/* "The link to pay is in your confirmation email" used to be the whole
                answer here, and that link was dead a day after booking. It is this
                site's own link now and keeps working, so the sentence is true, and
                the button saves the trip to the inbox. */}
            {unpaid && (
              <div className="mb-8 rounded-xl2 border border-line bg-ink-panel px-6 py-5 text-[15px] text-muted" role="status">
                <p>
                  Payment for booking <span className="font-display font-bold text-bone">{unpaid}</span> was not completed, and
                  nothing was charged. The request is still with us.{" "}
                  {retryPay
                    ? "You can pay now, or later from the link in your confirmation email."
                    : "The link to pay is in your confirmation email, and it keeps working."}
                </p>
                {retryPay && (
                  <a href={retryPay} className="btn-primary mt-4">
                    Pay for the call
                  </a>
                )}
              </div>
            )}
            {payNote === "later" && (
              <div className="mb-8 rounded-xl2 border border-line bg-ink-panel px-6 py-5 text-[15px] text-muted" role="alert">
                <p>
                  We couldn&rsquo;t open the payment page just now, and nothing was charged. Your booking is not affected.
                  Try again in a minute{retryPay ? "." : ", from the link in your confirmation email."}
                </p>
                {retryPay && (
                  <a href={retryPay} className="btn-primary mt-4">
                    Try again
                  </a>
                )}
              </div>
            )}
            {payNote === "gone" && (
              <p className="mb-8 rounded-xl2 border border-line bg-ink-panel px-6 py-5 text-[15px] text-muted" role="alert">
                That link to pay doesn&rsquo;t match a call on our calendar, so nothing was charged. The call may have been
                moved or cancelled. Reply to your confirmation email and we&rsquo;ll sort it out.
              </p>
            )}
            {payNote === "off" && (
              <p className="mb-8 rounded-xl2 border border-line bg-ink-panel px-6 py-5 text-[15px] text-muted" role="alert">
                Paying by card isn&rsquo;t available right now, and nothing was charged. We&rsquo;ll email you an invoice
                for the call instead.
              </p>
            )}
            {/* NOT keyed on the session any more. The key remounted the wizard whenever
                the link's session changed, and the header's "Book a call" names none, so
                tapping it half way through threw every answer away. The wizard now
                follows a changed session itself and keeps the rest. */}
            <Booking days={days} initialSession={initialSession} cardPayment={cardPayment} mailOn={mailOn} />
            {/* A dashed box sat here asking Jake to confirm the lines under each session.
                It was a note to him on a page his customers read; Kevin had it and the
                other notes like it taken off on 2026-11-19. What it asked is still open
                and is on the list for him: the "includes" lines in SESSIONS (lib/site.ts)
                are our draft of what a session comes with. */}
          </div>
        </div>
      </section>

      {/* ── The light path ───────────────────────────────────────────────────
          From Kevin's call notes: "in addition to the calendly link - just capturing
          random calls." The intake above is the fast lane for somebody who knows
          their room; this is for somebody who does not know what they need yet, and
          the wording has to hold both without talking down to either. Three fields,
          one skippable, no intake. */}
      <section id="call" className="wrap mt-24 sm:mt-32">
        <div className="reveal grid gap-10 rounded-xl2 border border-line bg-ink-panel p-7 sm:p-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
          <div>
            <p className="eyebrow">Call back</p>
            <h2 className="mt-4 text-2xl sm:text-3xl">Talk to us before you book</h2>
            {/* It said "we'll call you" to someone who may leave only an email, and
                "There's nothing to fill in" beside four fields. What it meant is that
                there is no room profile. */}
            <p className="mt-4 text-[15px] leading-relaxed text-muted">
              If you&rsquo;re not sure what you need yet, or you&rsquo;d rather talk to
              someone first, leave a number or an email and we&rsquo;ll get back to you.
              There&rsquo;s no room profile to fill in, and we&rsquo;ll tell you whether a
              paid call makes sense.
            </p>
          </div>
          <MiniForm
            action={requestCall}
            fields={[
              { id: "name", label: "Name", required: true },
              /* Either one is required, so neither says "optional". It did, and the
                 form then refused to send with both blank; the rule was only in the
                 small print under the button. */
              { id: "phone", label: "Phone", type: "tel", required: false, tag: null, hint: "Phone or email, either one works." },
              { id: "email", label: "Email", type: "email", required: false, tag: null },
              {
                id: "about",
                label: "What is it about?",
                type: "textarea",
                placeholder: "A sentence is plenty. Blank is fine too.",
                required: false,
              },
            ]}
            submit="Have us call you"
            note="It goes to the same inbox as bookings."
          />
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────────────── */}
      <section className="wrap mt-24 sm:mt-32">
        <div className="reveal max-w-2xl">
          <p className="eyebrow">Before you ask</p>
          <h2 className="mt-4 text-3xl sm:text-4xl">Questions we get asked</h2>
        </div>
        {/* The draft-vs-answered rendering moved to components/Faq.tsx, reasoning
            included, the day /co-management grew its own question list. */}
        {/* "How do I pay?" has two true answers, and which one depends on whether the
            card step is on. The visitor gets the one that is true today. */}
        <Faq items={FAQ.map((f) => ({ q: f.q, a: (!cardPayment && "aInvoice" in f && f.aInvoice) || f.a }))} />
        <p className="reveal mt-8 text-sm text-muted">
          All times on the site are {AVAILABILITY.timeZoneLabel}. If your question
          isn&rsquo;t here,{" "}
          {/* The ::after makes the tap area 29px tall without moving the sentence. */}
          <Link href="/connect" className="relative text-flare hover:underline after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']">
            send it to us
          </Link>
          .
        </p>
      </section>
    </>
  );
}

/**
 * Back from Stripe's page without paying (?unpaid=REF&k=KEY), and what the booking
 * says now. The banner used to read "The request is still with us" for any
 * well-formed reference, including a call he had already removed.
 *
 * Stripe's cancel address always carries the pay link's key, so a reference
 * without it is one somebody typed: null, and no banner. With it the booking is
 * looked up, as ?paid= is: "gone" when there is no record, the booking itself
 * when there is. A read that fails is "unread", not "gone": the not-completed
 * banner stays, and its pay button asks again. Checking the key first also means
 * nobody can use this page to find out which references exist.
 *
 * getBooking also answers null when the store lists the record but its file will
 * not load (a CDN fault), so a null is checked against the listing before it is
 * called gone. Otherwise a grower with a live booking read that it had been moved
 * or cancelled.
 *
 * The key is the booking's own since 2026-11-28 (lib/pay.ts), so it can only be
 * checked once the booking is read. Only a link of the right shape is looked up.
 * Without a record to read, the key is checked as it would be for a booking made
 * before keys were stored, against today's token; a wrong key is null either way.
 */
async function cameBack(ref: string | null, k?: string): Promise<BookingRecord | "gone" | "unread" | null> {
  if (!ref || !payLinkShaped(ref, k)) return null;
  try {
    const found = await getBooking(ref);
    if (found) return payKeyOk(found, k) ? found : null;
    if (!payKeyOk({ ref }, k)) return null;
    return (await bookingExists(ref)) ? "unread" : "gone";
  } catch {
    return payKeyOk({ ref }, k) ? "unread" : null;
  }
}

/** The checklist, once, for both the phone disclosure and the desktop card. */
function ReadyList() {
  return (
    <ul className="mt-4 grid gap-3 text-sm">
      {HAVE_READY.map((line) => (
        <li key={line} className="flex gap-3 border-t border-line pt-3">
          <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-ember" />
          <span className="leading-relaxed text-bone/90">{line}</span>
        </li>
      ))}
    </ul>
  );
}
