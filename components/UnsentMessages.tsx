import { doneWithMessage } from "@/app/admin/message-actions";
import { messagesConfigured, unsentMessages, type KeptMessage } from "@/lib/messages";
import { AVAILABILITY } from "@/lib/site";

/**
 * On /admin: the call-back requests, questions and applications whose email to
 * him did not go out. Each one is kept in storage until his email has it
 * (lib/messages.ts), so one still on file is one his inbox never got. Shows
 * nothing when there are none.
 *
 * Plain forms, like the rest of the admin page. Done takes two presses, the
 * first opening the second, because the copy here is the only one.
 */
const KIND: Record<KeptMessage["kind"], string> = {
  call: "Call back",
  question: "Question",
  "co-management": "Co-management application",
};

const sentAt = (ms: number) =>
  new Date(ms).toLocaleString("en-US", { timeZone: AVAILABILITY.timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default async function UnsentMessages() {
  if (!messagesConfigured()) return null;
  let list: KeptMessage[];
  try {
    list = await unsentMessages();
  } catch (err) {
    console.error("[migas] the messages kept for /admin could not be read", err);
    return (
      <p role="alert" className="mt-12 max-w-xl rounded-xl2 border border-alert/50 bg-ink-panel p-4 text-[15px] text-alert">
        Messages that did not reach your inbox are kept in storage, and storage did not answer just now. Reload this page in a minute.
      </p>
    );
  }
  if (!list.length) return null;

  return (
    <section id="messages" className="mt-12 scroll-mt-24">
      <h2 className="text-2xl">{list.length === 1 ? "A message that did not reach your inbox" : `${list.length} messages that did not reach your inbox`}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        These came in through the site, and the email to you did not go out. The person was told it reached you. Reply to
        them yourself, then press Done.
      </p>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {list.map((m) => (
          <li key={m.id} className="py-4">
            {/* The reference after the kind: an applicant was told to quote it. Kept on
                one line, because at 320px it broke at its hyphen. */}
            <p className="font-medium text-bone">
              {KIND[m.kind] ?? "Message"}
              {m.reference && (
                <>
                  {" "}
                  <span className="whitespace-nowrap">{m.reference}</span>
                </>
              )}
              , {sentAt(m.at)}
            </p>
            <p className="mt-1 break-words text-sm text-muted">
              {m.name}
              {m.phone && (
                <>
                  {" · "}
                  <a href={`tel:${m.phone.replace(/[^\d+]/g, "")}`} className="inline-block py-1 text-flare hover:underline">
                    {m.phone}
                  </a>
                </>
              )}
              {m.email && (
                <>
                  {" · "}
                  <a href={`mailto:${m.email}`} className="inline-block py-1 text-flare hover:underline">
                    {m.email}
                  </a>
                </>
              )}
            </p>
            <pre className="mt-3 max-w-2xl whitespace-pre-wrap break-words rounded-lg border border-line bg-ink px-4 py-3 font-sans text-sm leading-relaxed text-bone/90">
              {m.text}
            </pre>
            <details className="mt-3">
              <summary className="btn-ghost cursor-pointer list-none !px-4 !py-2 [&::-webkit-details-marker]:hidden">Done</summary>
              <form action={doneWithMessage} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <input type="hidden" name="id" value={m.id} />
                <button type="submit" className="btn-primary !px-4 !py-2" aria-label={`Remove the message from ${m.name}`}>
                  Remove it
                </button>
                <p className="text-sm text-muted">The site keeps no other copy.</p>
              </form>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
