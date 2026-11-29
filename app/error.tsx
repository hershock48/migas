"use client";

import Link from "next/link";

/**
 * What a visitor sees if a page or a form throws. There was no such page, so
 * the framework's own stock error showed instead, with no way on from it
 * (review, 2026-11-19). Nothing typed into a form survives a thrown error, so
 * this says so instead of implying the request went.
 *
 * TRY AGAIN ASKS THE SERVER AGAIN. It called reset(), which in Next 16 only
 * redraws what the browser already holds: after a server error it sent no
 * request and showed the same error. retry() fetches the page again.
 *
 * It also takes r-armed off <html> first. The page comes back at the same
 * address, so Reveal (keyed on the pathname) does not run again, and every
 * .reveal block on it would stay hidden: a blank page under the header. The
 * restored page skips its entrance until the next navigation. Measured
 * 2026-11-28: a failed form, then Try again, showed 0 of 11 blocks.
 */
export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <section className="wrap py-24 sm:py-32">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="mt-4 text-3xl sm:text-4xl">That did not work</h1>
      <p className="mt-4 max-w-xl leading-relaxed text-muted">
        The page hit an error on our side. If you were sending a form, it did not go through, so nothing was booked
        and nothing was sent. Try again, and if it keeps happening, send us a message.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => {
            document.documentElement.classList.remove("r-armed");
            retry();
          }}
          className="btn-primary"
        >
          Try again
        </button>
        <Link href="/connect" className="btn-ghost">
          Send a message
        </Link>
      </div>
    </section>
  );
}
