import "server-only";
import { createHmac } from "node:crypto";
import { BLOB_TIMEOUT_MS, blobTimeout } from "./blob";

/**
 * The bookings on record, so a reminder can go out before the call and a
 * payment can be matched to the booking it settles. One small JSON document
 * per booking in the project's Blob store (the same store that holds his
 * availability), under bookings/<reference>.json.
 *
 * Why Blob and not a database: a consultant takes a handful of calls a week,
 * each record is a few hundred bytes, and the only queries are "the ones in
 * the next day" and "this reference". Listing a prefix and reading a few
 * documents covers both. If the volume ever argues for a database, this file
 * is the whole seam.
 *
 * Without BLOB_READ_WRITE_TOKEN nothing is stored: the booking still reaches
 * him by email with the invite attached, and the confirmation says a reminder
 * is not on. Nothing is lost, only not automated.
 */

export type Booking = {
  ref: string;
  name: string;
  email: string;
  phone: string;
  sessionSlug: string;
  sessionName: string;
  minutes: number;
  price: number;
  /** The slot as the form carries it: local wall-clock, "YYYY-MM-DDTHH:MM". */
  slot: string;
  /** The same moment as epoch ms, for the reminder window. */
  startMs: number;
  createdAt: number;
  /** Set when the booking was offered the card step. Its pay link is not
   *  stored: it is worked out from the reference and payKey each time (lib/pay.ts). A
   *  booking made on the invoice path never has this, so switching card
   *  payment on later does not start asking people who were invoiced to pay
   *  by card as well. */
  payByCard?: boolean;
  /** The key in this booking's pay link, kept from the day it was booked so a
   *  later storage token cannot end the link (lib/pay.ts). Bookings from before
   *  2026-11-28 have none and are checked as they were then. */
  payKey?: string;
  paidAt?: number;
  paymentId?: string;
  reminderSentAt?: number;
  /** When his own day-before note went out, tracked apart from the grower's so a
   *  bounce on one side never repeats the other every hour. */
  ownerRemindedAt?: number;
  /** A keyed hash of where the booking was made from. Counted by the booking form's limits; never the address itself. */
  ipHash?: string;
  /** Set only when his booking email failed to send: the room's answers, kept here so they are not lost. /admin shows them. */
  brief?: string;
  mailFailed?: boolean;
  /** The id the booking form's script gives one booking, so that sending it
   *  again after a lost answer finds this record instead of booking twice.
   *  Absent on bookings made with no script and on those saved before 2026-11-28. */
  attempt?: string;
};

const PREFIX = "bookings/";
const configured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

/**
 * Where a booking lives: bookings/<reference>-<32 hex>.json.
 *
 * It was bookings/<reference>.json. The store is public-read (his open hours live
 * in it, and those are public), a reference is MG- plus six hex characters, and the
 * visitor is shown theirs. So the address of every record, each holding a name, an
 * email and a phone number, was one of 16.7 million guessable URLs. Caught
 * 2026-11-12, the day the store was first connected, before any booking was
 * written. The suffix makes the address unguessable.
 *
 * A RECORD IS FOUND BY LISTING, NOT BY WORKING OUT ITS NAME (2026-11-28). The
 * suffix is an HMAC of the reference under the storage token, and it used to be
 * worked out again whenever a record was read, marked or removed. A new token gave
 * a new suffix. The records on file still listed and held their times, but nothing
 * could find one by its reference: Remove said "not found" and left the time held,
 * a payment emailed him "not on file", and every reminder run wrote a second copy
 * and sent the reminder again. Now every lookup lists bookings/<reference>-,
 * whatever follows, and a write goes back over the file the listing finds. The
 * listing needs the token, so the suffix only has to be unguessable.
 *
 * A new booking is still named with the HMAC under the token it was booked with.
 * Nothing here needs that any more, but the code from before this change finds a
 * record only by that name, so a rollback past it would have lost every booking
 * made since.
 */
const REF = /^MG-[A-Z0-9]{6}$/;
const prefixFor = (ref: string) => `${PREFIX}${ref}-`;
const nameFor = (ref: string) =>
  `${prefixFor(ref)}${createHmac("sha256", process.env.BLOB_READ_WRITE_TOKEN ?? "").update(ref).digest("hex").slice(0, 32)}.json`;

/** A booking's files on record, newest first. Normally one. Read through the listing, which is not cached. */
async function filesFor(ref: string) {
  if (!REF.test(ref)) return [];
  const { list } = await import("@vercel/blob");
  const { blobs } = await list({ prefix: prefixFor(ref), limit: 100, ...blobTimeout() });
  return blobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
}

/** The file this server instance last wrote each booking to, so a booking saved
 *  twice in one request lands in one file without a second listing. */
const written = new Map<string, string>();

export const bookingsConfigured = configured;

export async function saveBooking(b: Booking): Promise<boolean> {
  if (!configured()) return false;
  const { put } = await import("@vercel/blob");
  // Written back over the record on file, whatever its name. Only a new booking is named here.
  const path = written.get(b.ref) ?? (await filesFor(b.ref))[0]?.pathname ?? nameFor(b.ref);
  await put(path, JSON.stringify(b), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
  written.set(b.ref, path);
  if (upcoming) upcoming.list = [...upcoming.list.filter((x) => x.ref !== b.ref), b].sort((x, y) => x.startMs - y.startMs);
  return true;
}

/**
 * When the call was booked for the time it has now: when it was made, or when
 * he last moved it on /admin (movedAt), whichever is later. A record with
 * neither counts as booked long ago.
 */
export const bookedAt = (b: { createdAt?: number; movedAt?: number }) => Math.max(b.createdAt || 0, b.movedAt || 0);

/**
 * Whether the grower gets the day-before reminder: only for a call booked at
 * least a day ahead. One booked later already has its confirmation and invite,
 * and the reminder used to follow them within the hour (2026-11-28). A call
 * moved to a time less than a day away is the same: the grower has just been
 * told the new time.
 */
export const getsReminder = (b: { startMs: number; createdAt?: number; movedAt?: number }) => b.startMs - bookedAt(b) >= 86_400_000;

/**
 * The calls still ahead, soonest first. Two readers: the slot grid, which takes
 * these times off the booking page, and /admin, which lists them.
 *
 * WHY THE GRID READS THIS (2026-11-12). The only thing that used to close a booked
 * time was his calendar feed, and a booking only reaches his calendar when he opens
 * the invite in his mail and adds it. Until then the time stayed open: on a test
 * build the same Monday 10:00 was booked twice in a row, both confirmed, while the
 * home page said booked times drop off right away. The record written at booking
 * is the fact, so the grid now subtracts it directly.
 *
 * Cached 30 seconds per server instance; `fresh` skips the cache, for the re-check
 * at submit, where a stale answer is a double booking.
 */
let upcoming: { at: number; list: Booking[] } | null = null;
const UPCOMING_TTL_MS = 30_000;

export async function upcomingBookings(nowMs: number = Date.now(), fresh = false, strict = false): Promise<Booking[]> {
  if (!configured()) return [];
  if (!fresh && upcoming && nowMs - upcoming.at < UPCOMING_TTL_MS) return upcoming.list;
  try {
    // From an hour back, so a call in progress still holds its time.
    const list = (await bookingsStarting(nowMs - 3_600_000, nowMs + 100 * 86_400_000, strict)).sort((a, b) => a.startMs - b.startMs);
    upcoming = { at: nowMs, list };
    return list;
  } catch (err) {
    // `strict` is the booking submit: it must know, not guess. Everything else
    // renders without the records rather than not at all.
    if (strict) throw err;
    // Open failure, like the calendar feed: the booking page must not go down
    // because the store did. The last good list beats none.
    console.error("[migas] Booking records unreadable, slots render without them", err);
    return upcoming?.list ?? [];
  }
}

/** Remove a booking's record, which reopens its time. Only /admin calls this,
 *  after its own PIN check. True when a record was found and removed. */
export async function deleteBooking(ref: string): Promise<boolean> {
  if (!configured()) return false;
  const found = await filesFor(ref);
  if (!found.length) return false;
  const { del } = await import("@vercel/blob");
  // Every copy. One left behind would go on holding the time.
  await del(found.map((f) => f.url), blobTimeout());
  written.delete(ref);
  if (upcoming) upcoming.list = upcoming.list.filter((x) => x.ref !== ref);
  return true;
}

/**
 * Whether a booking is on record right now, asked of the store's listing and
 * nothing else. The listing is not cached, where the record's own file can be
 * served from the CDN for up to a minute after it is deleted, so this is the
 * one to ask when the answer has to be true this second: the pay link, just
 * before it sends someone to a payment page.
 */
export async function bookingExists(ref: string): Promise<boolean> {
  if (!configured()) return false;
  return (await filesFor(ref)).length > 0;
}

export async function getBooking(ref: string): Promise<Booking | null> {
  if (!configured()) return null;
  const found = (await filesFor(ref))[0];
  if (!found) return null;
  const res = await fetch(found.url, { cache: "no-store", signal: AbortSignal.timeout(BLOB_TIMEOUT_MS) });
  if (!res.ok) return null;
  return (await res.json()) as Booking;
}

/** Every booking that starts inside [from, to], one record each. */
/**
 * HOW THE RECORDS ARE READ (changed in the review of 2026-11-19). They were
 * fetched one after another with no time limit, so every page that needed
 * them waited for the sum of all of them, one that hung stalled the page, and
 * one that would not parse threw the whole read away, which reopened every
 * booked time. Now they are read twenty at a time, each with the storage
 * time limit, and one bad record costs only itself: it is skipped and logged.
 * With `strict` (the booking submit) a record that cannot be read is an
 * error instead, because the submit must not confirm a time it could not check.
 */
export async function bookingsStarting(fromMs: number, toMs: number, strict = false): Promise<Booking[]> {
  if (!configured()) return [];
  const { list } = await import("@vercel/blob");
  // One per booking, the newest written. A booking has two files only if it was
  // saved under a second name (before 2026-11-28, after a token change), and the
  // newer one carries its marks.
  const newest = new Map<string, { at: number; b: Booking }>();
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: PREFIX, limit: 200, cursor, ...blobTimeout() });
    const recent = page.blobs.filter((blob) => Date.now() - blob.uploadedAt.getTime() <= 120 * 86_400_000);
    for (let i = 0; i < recent.length; i += 20) {
      const batch = await Promise.all(
        recent.slice(i, i + 20).map(async (blob): Promise<{ at: number; b: Booking } | null> => {
          try {
            const res = await fetch(blob.url, { cache: "no-store", signal: AbortSignal.timeout(BLOB_TIMEOUT_MS) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return { at: blob.uploadedAt.getTime(), b: (await res.json()) as Booking };
          } catch (err) {
            if (strict) throw err;
            console.error(`[migas] booking record ${blob.pathname} unreadable, skipped`, err);
            return null;
          }
        }),
      );
      for (const r of batch) {
        const seen = r && newest.get(r.b.ref);
        if (r && (!seen || seen.at < r.at)) newest.set(r.b.ref, r);
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return [...newest.values()].map((r) => r.b).filter((b) => b.startMs >= fromMs && b.startMs <= toMs);
}
