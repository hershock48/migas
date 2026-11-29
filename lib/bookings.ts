import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { BLOB_TIMEOUT_MS, blobTimeout } from "./blob";

/**
 * The bookings on record, so a reminder can go out before the call and a
 * payment can be matched to the booking it settles. Small JSON documents in
 * the project's Blob store (the same store that holds his availability),
 * under bookings/ and booking-saves/ (see saveBooking for how they are named).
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
  /** Set when he moved the call on /admin. `sequence` counts the moves, so a
   *  calendar that has the first invite takes the next one as its update. */
  movedAt?: number;
  sequence?: number;
};

const PREFIX = "bookings/";
/** Where each save of a booking goes as a new file, since 2026-11-28. See saveBooking. */
const SAVES = "booking-saves/";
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
 * whatever follows. The listing needs the token, so the suffix only has to be
 * unguessable.
 *
 * The name under today's token is still written on every save (legacyName). The
 * code from before 2026-11-28 finds a booking only by that name, so a rollback
 * past this change finds every booking as it stands.
 */
const REF = /^MG-[A-Z0-9]{6}$/;
const legacyName = (ref: string) =>
  `${PREFIX}${ref}-${createHmac("sha256", process.env.BLOB_READ_WRITE_TOKEN ?? "").update(ref).digest("hex").slice(0, 32)}.json`;
/** One save's own file: the time, so the names sort as the saves were made, then 32 random hex, so it cannot be guessed. */
const saveName = (ref: string) => `${SAVES}${ref}-${String(Date.now()).padStart(13, "0")}-${randomBytes(16).toString("hex")}.json`;

type Listed = { url: string; pathname: string; uploadedAt: Date | string };
const at = (x: Listed) => new Date(x.uploadedAt).getTime();
const isSave = (x: Listed) => x.pathname.startsWith(SAVES);
/** Newest first by the store's own clock. On a tie a save beats the copy under
 *  bookings/, which is written just before it, and then the name decides, so
 *  every reader and every sweep ranks a booking's files the same way. */
const newestFirst = (x: Listed, y: Listed) => at(y) - at(x) || Number(isSave(y)) - Number(isSave(x)) || (x.pathname < y.pathname ? 1 : -1);

/**
 * Whether a booking's files are a booking on record: it has its copy under
 * bookings/. Every save writes that copy first. The code from before
 * 2026-11-28 removes a call by deleting that copy and knows nothing of
 * booking-saves/, so after a rollback a call removed there leaves its saves
 * behind. Without this rule they would bring the call back.
 */
const onRecord = (files: Listed[]) => files.some((f) => !isSave(f));

/** A booking's files, newest first: its copy under bookings/ and its saves. Read through the listing, which is not cached. */
async function filesFor(ref: string): Promise<Listed[]> {
  if (!REF.test(ref)) return [];
  const { list } = await import("@vercel/blob");
  const [named, saves] = await Promise.all([
    list({ prefix: `${PREFIX}${ref}-`, limit: 100, ...blobTimeout() }),
    list({ prefix: `${SAVES}${ref}-`, limit: 100, ...blobTimeout() }),
  ]);
  return [...named.blobs, ...saves.blobs].sort(newestFirst);
}

export const bookingsConfigured = configured;

/**
 * Save a booking. Nothing is ever written over the file readers use.
 *
 * EVERY SAVE IS A NEW FILE (review, 2026-11-28). A save used to overwrite
 * bookings/<reference>-<hex>.json, and every reader fetched that address, which
 * the store's CDN can answer with the previous copy for up to a minute. For a
 * Paid or reminder mark that cost the mark now and then. For a call moved on
 * /admin it cost the move: for that minute the page showed the old time, the
 * booking page offered the new time to anyone, and a payment notice or the
 * reminder run wrote the old record back. Seen against tools/blob-standin.mjs
 * with its CDN lag on. So each save is a new file under booking-saves/, a name
 * nothing has been cached under, a read asks the store's listing (never the
 * CDN) which file is newest, and each save sweeps the older ones, as
 * lib/availability.ts does for his hours.
 *
 * AND THE NAME THE EARLIER CODE READS IS KEPT UP (integration, 2026-11-28). The
 * record is first written over bookings/<reference>-<hex>.json, the one name
 * the code from before this change reads, and then as its new file, so the new
 * file is always the newest. The saves are kept outside bookings/ because that
 * code reads every file under bookings/ as a booking of its own: a second file
 * there would list each call twice on /admin, send its reminder twice, and
 * survive that code's Remove. The sweep never deletes the copy under today's
 * name. A record saved before this change has only that copy, so it is found
 * the same way, and its next save adds its first new file.
 */
export async function saveBooking(b: Booking): Promise<boolean> {
  if (!configured()) return false;
  const { put, del } = await import("@vercel/blob");
  const write = (path: string) =>
    put(path, JSON.stringify(b), {
      access: "public",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
  const kept = legacyName(b.ref);
  await write(kept);
  const path = saveName(b.ref);
  await write(path);
  if (upcoming) upcoming.list = [...upcoming.list.filter((x) => x.ref !== b.ref), b].sort((x, y) => x.startMs - y.startMs);
  /* Sweep the files this one replaces: those ranked older than it, except the
     copy under today's name. Never a newer one, which another save of the same
     booking may have written a moment later, so two saves at once keep the
     newer of the two. A copy under an earlier token's name goes too, so the
     earlier code never finds two. A sweep that fails leaves an older file the
     listing ranks below this one, which costs nothing but space. */
  try {
    const files = await filesFor(b.ref);
    const mine = files.findIndex((f) => f.pathname === path);
    const older = mine < 0 ? [] : files.slice(mine + 1).filter((f) => f.pathname !== kept);
    if (older.length) await del(older.map((f) => f.url), blobTimeout());
  } catch (err) {
    console.error("[migas] older copies of a booking were not swept", b.ref, err);
  }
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
  // Every file it has, the copy under bookings/ included. One left behind would go on holding the time.
  await del(found.map((f) => f.url), blobTimeout());
  if (upcoming) upcoming.list = upcoming.list.filter((x) => x.ref !== ref);
  return onRecord(found);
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
  return onRecord(await filesFor(ref));
}

/**
 * The booking as it stands, read from the newest file the listing names, or
 * null when it has none. `strict` throws when a file is listed but cannot be
 * read, where the ordinary read answers null: /admin, about to remove or move
 * a call, must not take "could not read it" for "it is not there".
 */
export async function getBooking(ref: string, strict = false): Promise<Booking | null> {
  if (!configured()) return null;
  // Twice at most. A save landing between the listing and the read sweeps the
  // file the listing named, and a second listing names the one that replaced it.
  for (let tries = 0; ; tries++) {
    const files = await filesFor(ref);
    if (!onRecord(files)) return null;
    const found = files[0];
    const res = await fetch(found.url, { cache: "no-store", signal: AbortSignal.timeout(BLOB_TIMEOUT_MS) });
    if (res.ok) return (await res.json()) as Booking;
    if (res.status === 404 && tries === 0) continue;
    if (strict) throw new Error(`booking record ${found.pathname} answered ${res.status}`);
    return null;
  }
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
 *
 * Since 2026-11-28 only the newest file of each booking is read (see
 * saveBooking), and a booking with no copy under bookings/ is not on record.
 */
export async function bookingsStarting(fromMs: number, toMs: number, strict = false): Promise<Booking[]> {
  if (!configured()) return [];
  const { list } = await import("@vercel/blob");
  // Each booking's files from both folders, by reference. A file not named
  // for a reference stands on its own, as every file did before.
  const byRef = new Map<string, Listed[]>();
  for (const prefix of [PREFIX, SAVES]) {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix, limit: 200, cursor, ...blobTimeout() });
      for (const blob of page.blobs) {
        const key = /^(?:bookings|booking-saves)\/(MG-[A-Z0-9]{6})-/.exec(blob.pathname)?.[1] ?? blob.pathname;
        byRef.set(key, [...(byRef.get(key) ?? []), blob]);
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
  const recent = [...byRef]
    .filter(([, files]) => onRecord(files))
    .map(([key, files]) => ({ ref: REF.test(key) ? key : undefined, blob: files.sort(newestFirst)[0] }))
    .filter(({ blob }) => Date.now() - at(blob) <= 120 * 86_400_000);
  const out: Booking[] = [];
  for (let i = 0; i < recent.length; i += 20) {
    const batch = await Promise.all(
      recent.slice(i, i + 20).map(async ({ ref, blob }): Promise<Booking | null> => {
        try {
          const res = await fetch(blob.url, { cache: "no-store", signal: AbortSignal.timeout(BLOB_TIMEOUT_MS) });
          // Swept since the listing, by a newer save of it, or removed: ask again for this one.
          if (res.status === 404 && ref) return await getBooking(ref, strict);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return (await res.json()) as Booking;
        } catch (err) {
          if (strict) throw err;
          console.error(`[migas] booking record ${blob.pathname} unreadable, skipped`, err);
          return null;
        }
      }),
    );
    for (const b of batch) if (b && b.startMs >= fromMs && b.startMs <= toMs) out.push(b);
  }
  return out;
}
