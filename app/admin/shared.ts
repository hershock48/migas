/**
 * What app/admin/page.tsx and app/admin/actions.ts both need. It is not in
 * actions.ts because a "use server" file may only export async functions
 * (README, Traps).
 */

/**
 * The reason behind a failure, carried from an action to the page: why a save
 * was refused, what the mail server said. It used to ride in the address as
 * free text, and the page printed whatever that held, so a link could put any
 * sentence in a red box on his own admin page (audit, 2026-11-28). The address
 * now carries only a fixed code. The reason goes in this cookie, which only
 * the server sets, tagged with the box it was written for.
 */
export const NOTE_COOKIE = "migas_admin_note";
export type NoteKind = "hours" | "block" | "mail";

/** The reason written for this box, if there is one. */
export const noteFor = (raw: string | undefined, kind: NoteKind): string | undefined =>
  raw?.startsWith(`${kind}:`) ? raw.slice(kind.length + 1) : undefined;

/**
 * One day's two windows, as the weekly-hours form posts them. The form also
 * carries this for every day as it was loaded, so a save can tell which days
 * were changed in it and leave the rest as they are stored now.
 */
export const dayKey = (get: (name: string) => string, day: number) =>
  (["a", "b"] as const).map((h) => `${get(`w${day}${h}_from`)}-${get(`w${day}${h}_to`)}`).join(",");

/** The hours a weekly-hours form was loaded with, as the page wrote them into
 *  its `loaded` field, or null when the value is missing or not that shape. */
export function loadedOf(raw: string): { d: string[]; l: string; h: string } | null {
  try {
    const v = JSON.parse(raw) as { d?: unknown; l?: unknown; h?: unknown };
    if (Array.isArray(v.d) && v.d.length === 7 && v.d.every((x) => typeof x === "string") && typeof v.l === "string" && typeof v.h === "string") {
      return { d: v.d as string[], l: v.l, h: v.h };
    }
  } catch {
    // Not there, or not ours: the save writes everything it was sent, as it always did.
  }
  return null;
}
