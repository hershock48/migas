import "server-only";
import { randomBytes } from "node:crypto";
import { BLOB_TIMEOUT_MS, blobTimeout } from "./blob";
import type { Booking } from "./bookings";

/**
 * The calls he removed on /admin, kept. Removing a call used to delete its
 * record, and with it the grower's name, email and phone, at the moment he
 * most needed them: the page told him to email the grower himself while the
 * address left the page with the row (audit, 2026-11-28). When his booking
 * email had failed, the room's answers went too.
 *
 * Each removed call is one file, removed/<reference>-<32 random hex>.json,
 * written once and never changed. The booking's own record is still deleted,
 * so every reader of bookings/ (the booking page, the reminder, the pay link)
 * sees the call as gone exactly as before. Only /admin reads this folder.
 *
 * The name is random rather than keyed with the storage token: the store is
 * public-read, so it has to be unguessable, and it is only ever found by
 * listing, so nothing needs to work it out again.
 */
export type RemovedCall = Booking & { removedAt: number };

const PREFIX = "removed/";
/** How long /admin lists a removed call. The file itself stays, like past bookings do. */
const SHOWN_DAYS = 30;

export async function keepRemoved(b: Booking, now: number = Date.now()): Promise<string> {
  const { put } = await import("@vercel/blob");
  const kept: RemovedCall = { ...b, removedAt: now };
  const { url } = await put(`${PREFIX}${b.ref}-${randomBytes(16).toString("hex")}.json`, JSON.stringify(kept), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    ...blobTimeout(),
  });
  return url;
}

/** Take a kept copy back off, when the removal it was made for did not happen. */
export async function unkeep(url: string): Promise<void> {
  const { del } = await import("@vercel/blob");
  await del(url, blobTimeout());
}

/**
 * The copy kept when this call was removed, if that was within `withinMs`. A
 * second press of Remove finds the call already gone and answers with this,
 * as the first press did. Null when there is none, or it cannot be read.
 */
export async function removedJustNow(ref: string, withinMs: number, nowMs: number = Date.now()): Promise<RemovedCall | null> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  try {
    const { list } = await import("@vercel/blob");
    const page = await list({ prefix: `${PREFIX}${ref}-`, limit: 100, ...blobTimeout() });
    const at = (b: { uploadedAt: Date | string }) => new Date(b.uploadedAt).getTime();
    const newest = page.blobs.sort((a, b) => at(b) - at(a))[0];
    if (!newest || nowMs - at(newest) > withinMs) return null;
    const res = await fetch(newest.url, { cache: "no-store", signal: AbortSignal.timeout(BLOB_TIMEOUT_MS) });
    const kept = res.ok ? ((await res.json()) as RemovedCall) : null;
    return kept && nowMs - kept.removedAt <= withinMs ? kept : null;
  } catch (err) {
    console.error("[migas] could not look for a call removed a moment ago", ref, err);
    return null;
  }
}

/** The calls removed in the last 30 days, most recently removed first, one per reference.
 *  Fails open: /admin renders without them rather than not at all. */
export async function removedCalls(nowMs: number = Date.now()): Promise<RemovedCall[]> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return [];
  try {
    const { list } = await import("@vercel/blob");
    const page = await list({ prefix: PREFIX, limit: 1000, ...blobTimeout() });
    const recent = page.blobs.filter((b) => nowMs - new Date(b.uploadedAt).getTime() <= SHOWN_DAYS * 86_400_000);
    const read = await Promise.all(
      recent.map(async (b): Promise<RemovedCall | null> => {
        try {
          const res = await fetch(b.url, { cache: "no-store", signal: AbortSignal.timeout(BLOB_TIMEOUT_MS) });
          return res.ok ? ((await res.json()) as RemovedCall) : null;
        } catch {
          return null;
        }
      }),
    );
    const newest = new Map<string, RemovedCall>();
    for (const r of read) if (r && (!newest.has(r.ref) || newest.get(r.ref)!.removedAt < r.removedAt)) newest.set(r.ref, r);
    return [...newest.values()].sort((a, b) => b.removedAt - a.removedAt);
  } catch (err) {
    console.error("[migas] removed calls unreadable, listed without them", err);
    return [];
  }
}
