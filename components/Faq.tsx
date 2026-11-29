/**
 * The FAQ list, extracted from app/consulting/page.tsx the day /co-management grew
 * its own set of questions. Everything here was reasoned out there and moved
 * verbatim; the stories live with the decisions:
 *
 * DRAFTS ARE NOT SHOWN. An answer beginning PLACEHOLDER is one only he can give, and
 * its question stays off the page (see below). Deleting the marker, with the answer
 * written, is the only edit that brings it on.
 *
 * <details> RATHER THAN A JS ACCORDION. It opens without hydration, it is findable
 * with the browser's own find-in-page in current engines, and it needs no aria
 * wiring to be announced correctly.
 */
export default function Faq({ items }: { items: readonly { q: string; a: string }[] }) {
  /* A question whose answer is still a PLACEHOLDER is not shown at all. It used
     to render as a dashed box headed "Draft: needs your answer", with our note
     to him as the text: "licensed operators will ask this before they book. It
     should be in your own words." That is a message to the owner printed where
     his customers read. The questions are still in lib/site.ts, marked, and
     each one appears by itself the day its answer is written. */
  const answered = items.filter((f) => !f.a.startsWith("PLACEHOLDER"));
  if (answered.length === 0) return null;
  return (
    <div className="reveal mt-10 divide-y divide-line border-y border-line">
      {answered.map((f) => {
        const answer = f.a;
        return (
          // The padding is on the summary, not the row, so a tap anywhere between the
          // two divider lines opens it. On the row it was dead space: a 70px row
          // opened only from its 30px question line.
          <details key={f.q} className="group">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-[17px] font-semibold text-bone group-open:pb-0">
              {f.q}
              <span
                aria-hidden
                className="mt-1 shrink-0 text-flare transition-transform group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="mt-3 max-w-2xl pb-5 text-[15px] leading-relaxed text-muted">{answer}</p>
          </details>
        );
      })}
    </div>
  );
}
