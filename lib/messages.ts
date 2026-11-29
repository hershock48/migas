import "server-only";

import { randomBytes } from "node:crypto";
import { BLOB_TIMEOUT_MS, blobTimeout } from "./blob";
import { mailReaches, sendMailChecked } from "./mail";

/**
 * The call-back requests, questions and co-management applications, kept in
 * storage from the moment they are sent until his email has them.
 *
 * WHY (2026-11-28). These forms used to exist only as an email to him. When
 * the send failed, the message was gone: nothing kept it, the log held the
 * mail server's error and not a word of the message, and the visitor was told
 * email was not connected while their text was thrown away. His mail goes out
 * through a Microsoft 365 mailbox, and Microsoft switches password sending off
 * by default at the end of December 2026 (README, the call of 2026-11-22). That
 * would have lost every message from that day on.
 *
 * Now each one is written here first, the way a booking is, and then mailed.
 * When the mail goes, this copy is deleted: his inbox has it, and nobody's
 * message is kept longer than it has to be. When it does not, the copy stays
 * and /admin lists it (components/UnsentMessages.tsx) until he presses Done.
 *
 * Each is one file, messages/<time>-<32 random hex>.json, written once and
 * never overwritten. The store is public-read, so the name has to be
 * unguessable. It is random rather than worked out from the storage token, so
 * a new token cannot lose one. They are found by listing, which needs the token.
 */

export type Message = {
  /** Which form: the call-back box on /consulting, the question form on /connect, or the co-management application. */
  kind: "call" | "question" | "co-management";
  /** When it was sent, epoch ms. */
  at: number;
  name: string;
  /** Empty when not given. */
  email: string;
  phone: string;
  /** The email it was sent as. */
  subject: string;
  text: string;
  /** The reference the visitor was given to quote, when the form gives one (the co-management application). /admin shows it. */
  reference?: string;
};

/** A message on file, with the id /admin's Done button posts back. */
export type KeptMessage = Message & { id: string };

const PREFIX = "messages/";
/** A file's name without the folder or the ending: the time, then the random part. */
const ID = /^\d{13}-[0-9a-f]{32}$/;
const configured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
export const messagesConfigured = configured;

/** Written down before anything is sent. The copy's address, or null when there is no storage or it did not answer. */
async function keep(m: Message): Promise<string | null> {
  if (!configured()) return null;
  try {
    const { put } = await import("@vercel/blob");
    const { url } = await put(`${PREFIX}${m.at}-${randomBytes(16).toString("hex")}.json`, JSON.stringify(m), {
      access: "public",
      contentType: "application/json",
      addRandomSuffix: false,
      ...blobTimeout(),
    });
    return url;
  } catch (err) {
    console.error("[migas] a message could not be kept in storage, so it rides on the email alone", err);
    return null;
  }
}

/**
 * Keep a message, then mail it to him. `received` is the one thing the
 * visitor needs to know: true when either worked. `retry` is whether sending
 * again could help. It is false when the site has neither storage nor a real
 * address to mail, because then no retry can ever work.
 */
export async function deliver(
  kind: Message["kind"],
  who: { name?: string; email?: string; phone?: string },
  mail: { to: string; subject: string; text: string; replyTo?: string },
  reference?: string,
): Promise<{ received: boolean; retry: boolean }> {
  const kept = await keep({
    kind,
    at: Date.now(),
    name: who.name ?? "",
    email: who.email ?? "",
    phone: who.phone ?? "",
    subject: mail.subject,
    text: mail.text,
    ...(reference ? { reference } : {}),
  });
  const sent = await sendMailChecked(mail);
  if (sent.ok && kept) {
    // His inbox has it now. A copy left behind only shows twice on /admin.
    const { del } = await import("@vercel/blob");
    await del(kept, blobTimeout()).catch((err) => console.error("[migas] a mailed message's stored copy was not removed, so /admin lists it", err));
  }
  return { received: Boolean(kept) || sent.ok, retry: configured() || mailReaches(mail.to) };
}

/** Every message still on file, newest first. Throws when storage cannot be read, so /admin can say so. */
export async function unsentMessages(): Promise<KeptMessage[]> {
  if (!configured()) return [];
  const { list } = await import("@vercel/blob");
  const out: KeptMessage[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: PREFIX, limit: 200, cursor, ...blobTimeout() });
    // Twenty at a time, each with the storage time limit, as the bookings are read.
    for (let i = 0; i < page.blobs.length; i += 20) {
      const batch = await Promise.all(
        page.blobs.slice(i, i + 20).map(async (blob): Promise<KeptMessage | null> => {
          const id = blob.pathname.slice(PREFIX.length).replace(/\.json$/, "");
          if (!ID.test(id)) return null;
          try {
            const res = await fetch(blob.url, { cache: "no-store", signal: AbortSignal.timeout(BLOB_TIMEOUT_MS) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return { ...((await res.json()) as Message), id };
          } catch (err) {
            console.error(`[migas] message ${blob.pathname} unreadable, skipped`, err);
            return null;
          }
        }),
      );
      for (const m of batch) if (m) out.push(m);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out.sort((a, b) => b.at - a.at);
}

/** Remove one he has dealt with. True when it was on file. */
export async function removeMessage(id: string): Promise<boolean> {
  if (!configured() || !ID.test(id)) return false;
  const { list, del } = await import("@vercel/blob");
  const found = (await list({ prefix: `${PREFIX}${id}`, limit: 1, ...blobTimeout() })).blobs[0];
  if (!found) return false;
  await del(found.url, blobTimeout());
  return true;
}
