import "server-only";

import { createHmac, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { blobTimeout } from "./blob";

/**
 * Counting, so that nothing on this site can be tried or sent without limit.
 * Found missing in the review of 2026-11-19: the admin PIN could be guessed as
 * fast as requests could be made, and a script could post the booking form
 * once per open time and empty the calendar.
 *
 * WHO IS ASKING. The caller's address comes from x-forwarded-for, which the
 * hosting sets itself and a visitor cannot forge there. It is kept only as a
 * keyed hash, never as the address.
 */
export async function caller(): Promise<string> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return createHmac("sha256", process.env.BLOB_READ_WRITE_TOKEN ?? "migas").update(ip).digest("hex").slice(0, 16);
}

/* ── wrong PINs ──────────────────────────────────────────────────────────── */

/**
 * Five wrong PINs from one place in fifteen minutes locks that place out for
 * the rest of the fifteen. Thirty wrong PINs from anywhere in an hour locks
 * the sign-in for everyone until the hour has passed, because an attacker
 * with many addresses is not slowed by the first rule at all.
 *
 * One place alone can make at most twenty wrong tries an hour, so one person
 * cannot trip the lock for everybody. Several working together can, and that
 * keeps the owner from signing in on a NEW device for as long as they keep it
 * up. A device that is already signed in is not affected. That trade was
 * chosen over leaving the PIN guessable.
 *
 * At thirty tries an hour a six-digit PIN takes years; a four-digit one takes
 * about a week. The admin page tells him when his PIN is short.
 *
 * Each try is a tiny file in storage, named by its time and who made it,
 * and they are counted through storage's own listing, which is not cached
 * the way an overwritten public file is. With no storage, or with storage
 * down, the count is kept in this server instance's memory instead, which is
 * weaker but never nothing.
 *
 * A TRY IS WRITTEN DOWN BEFORE ITS PIN IS LOOKED AT (audit, 2026-11-28). It
 * used to be the other way round: count the wrong tries, compare the PIN,
 * then write the try down if it was wrong. Tries sent at the same moment all
 * counted before any of them had been written, so none of them saw a lock.
 * Run in-process with storage answering in about 80 ms, 300 tries sent
 * together from one place had 255 PINs compared, the right one among them,
 * and every four-digit PIN sent at once had 7,060 compared. Now each try
 * writes its mark and then counts the marks with its own among them. Of
 * tries that land together, the one whose mark lands k-th sees at least k
 * marks, so no more than the limit can reach the PIN, however many are sent
 * at once. A refused try takes its mark away again, so a flood leaves
 * nothing behind it, and the right PIN takes its mark away once it is in.
 * The marks that stay are the wrong PINs. Like the availability store, this
 * leans on the listing showing a file once it has been written.
 */
const DIR = "admin-fails/";
const ONE_PLACE = { limit: 5, windowMs: 15 * 60_000 };
const EVERYONE = { limit: 30, windowMs: 60 * 60_000 };

type Fail = { at: number; who: string; url?: string; name?: string };
const memory: Fail[] = [];

async function stored(): Promise<Fail[]> {
  const { list } = await import("@vercel/blob");
  const page = await list({ prefix: DIR, limit: 1000, ...blobTimeout() });
  const out: Fail[] = [];
  for (const b of page.blobs) {
    const m = /^admin-fails\/(\d+)-([0-9a-f]+)-/.exec(b.pathname);
    if (m) out.push({ at: Number(m[1]), who: m[2], url: b.url, name: b.pathname });
  }
  return out;
}

/** The lock a set of marks puts a try under. The try's own mark is one of them,
 *  so the sixth try from one place is the first one refused, as before. */
function lockFor(marks: Fail[], who: string, now: number): "place" | "everyone" | null {
  if (marks.filter((f) => now - f.at < EVERYONE.windowMs).length > EVERYONE.limit) return "everyone";
  if (marks.filter((f) => f.who === who && now - f.at < ONE_PLACE.windowMs).length > ONE_PLACE.limit) return "place";
  return null;
}

const remember = (f: Fail, now: number) => {
  memory.push(f);
  while (memory.length && now - memory[0].at > EVERYONE.windowMs) memory.shift();
};

export type AdminTry = {
  /** Set when sign-in is closed to this try. Its PIN must not be looked at. */
  lock: "place" | "everyone" | null;
  /** How the PIN compared. A wrong one stays counted; the right one is taken off. */
  settle: (right: boolean) => Promise<void>;
};

/** One sign-in try, counted BEFORE the PIN is looked at. See above for why the order matters. */
export async function startAdminTry(who: string, now: number = Date.now()): Promise<AdminTry> {
  const mine: Fail = { at: now, who };
  const forgetInMemory = () => {
    const i = memory.indexOf(mine);
    if (i >= 0) memory.splice(i, 1);
  };
  // One instance's memory. Nothing waits between the push and the count, so
  // two tries on this instance cannot both slip under the limit.
  const inMemory = (): AdminTry => {
    remember(mine, now);
    const lock = lockFor(memory, who, now);
    if (lock) forgetInMemory();
    return { lock, settle: async (right) => (right ? forgetInMemory() : undefined) };
  };
  if (!process.env.BLOB_READ_WRITE_TOKEN) return inMemory();

  const { put, del } = await import("@vercel/blob");
  let before: Fail[];
  try {
    before = await stored();
  } catch (err) {
    console.error("[migas] wrong-PIN count unreadable, counting in memory", err);
    return inMemory();
  }
  // Already closed: refused without writing anything, so a long flood costs
  // one listing a try and leaves no files.
  const closed = lockFor([...before, mine], who, now);
  if (closed) return { lock: closed, settle: async () => {} };

  mine.name = `${DIR}${now}-${who}-${randomBytes(6).toString("hex")}.json`;
  let after: Fail[];
  try {
    mine.url = (
      await put(mine.name, "{}", {
        access: "public",
        contentType: "application/json",
        addRandomSuffix: false,
        ...blobTimeout(),
      })
    ).url;
    after = await stored();
  } catch (err) {
    console.error("[migas] sign-in try not counted in storage; counting in memory", err);
    const fallback = inMemory();
    const url = mine.url;
    if (!url) return fallback;
    // The mark is down but could not be counted. Memory decides; the mark is
    // still taken off when the try is refused or the PIN is right.
    const off = () => del(url, blobTimeout()).catch((e) => console.error("[migas] a sign-in mark was not taken off", e));
    if (fallback.lock) await off();
    return {
      lock: fallback.lock,
      settle: async (right) => {
        await fallback.settle(right);
        if (right) await off();
      },
    };
  }
  // Counted with its own mark, even if the listing has not caught up with it.
  const marks = after.some((f) => f.name === mine.name) ? after : [...after, mine];
  const off = () => del(mine.url!, blobTimeout()).catch((err) => console.error("[migas] a sign-in mark was not taken off", err));
  const lock = lockFor(marks, who, now);
  if (lock) {
    await off();
    return { lock, settle: async () => {} };
  }
  return {
    lock: null,
    settle: async (right) => {
      if (right) return void (await off());
      // Memory keeps the wrong ones too, for when storage cannot be read.
      remember({ at: now, who }, now);
      // Sweep what no longer counts, so the folder stays a page long.
      const old = marks.filter((f) => now - f.at > EVERYONE.windowMs && f.url).map((f) => f.url!);
      if (old.length) await del(old, blobTimeout()).catch((err) => console.error("[migas] old sign-in marks not swept", err));
    },
  };
}

/* ── the forms ───────────────────────────────────────────────────────────── */

/**
 * A small counter per server instance, for the three message forms, which
 * keep no records to count against. It will not stop someone determined, who
 * can land on several instances, but it turns "as fast as you can post" into
 * a handful an hour from one place. The booking form is limited durably, from
 * its own stored records, in app/actions.ts.
 */
const hits = new Map<string, number[]>();

export function tooMany(bucket: string, who: string, limit: number, windowMs: number, now: number = Date.now()): boolean {
  const k = `${bucket}:${who}`;
  const recent = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(k, recent);
    return true;
  }
  recent.push(now);
  hits.set(k, recent);
  if (hits.size > 5000) for (const [key, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(key);
  return false;
}
