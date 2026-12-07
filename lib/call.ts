import "server-only";

/**
 * How a booked call happens: by video, from one link.
 *
 * His answer of 2026-12-07, relayed by Kevin: a scheduled video call, "that
 * way its not who calls who", either person can join first, and cameras are
 * optional "if they just want it to be a call". Until then nothing on the
 * site, in the confirmation or in the invite said how the call happened, and
 * the invite had no location (audit, 2026-11-28).
 *
 * THE LINK IS A SETTING, MIGAS_CALL_LINK, NOT CODE. It is the join address of
 * a meeting room that stays open: a Zoom personal room, a Teams or a Meet
 * link all work, and which service it is has not been settled. It is set in
 * the hosting dashboard like his calendar link, and for the same reason: it
 * lets whoever holds it into the room, so it is never in the repo and never
 * in a public page. It reaches a grower only in what a booking sends them:
 * the confirmation email, the calendar invite, the reminder, the note that a
 * call has moved.
 *
 * ONE LINK SERVES EVERY CALL. Anyone who books gets it, and a grower who
 * joins early could walk into the call before theirs. So the room wants its
 * waiting room on, where he lets each person in. /admin says so beside the
 * setting. A link of its own for each booking needs the meeting service's
 * API and is not built.
 *
 * Unset, the site still says the call is by video and that the link comes by
 * email before the call, which he then has to send himself. /admin shows the
 * setting as missing until it is there.
 */
export function callLink(): string | null {
  const raw = process.env.MIGAS_CALL_LINK?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    // An https address only: this goes into emails and calendar invites as a link to tap.
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** A link was set and is not one this will send (not an https address). /admin
 *  says that, where "no link yet" would send someone looking in the wrong place. */
export const callLinkRefused = (): boolean => Boolean(process.env.MIGAS_CALL_LINK?.trim()) && !callLink();

/** For an email to the grower: the link on its own line, then how to use it. */
export function callLines(): string[] {
  const link = callLink();
  return link
    ? [`Video link: ${link}`, "Join from that link at your time. You can keep your camera off."]
    : ["The call is by video, and you can keep your camera off. We'll email you the link before the call."];
}

/** For the calendar invite's notes, which carry the same thing in one line. */
export const callNote = (): string => callLines().join("\n");

/** One line for the confirmation screen's summary. `mailed` is whether the confirmation email went. */
export function callSummary(mailed: boolean): string {
  if (!callLink()) return "By video. We'll email you the link before the call";
  return mailed ? "By video. The link is in your confirmation email and in the calendar invite" : "By video. The link is in the calendar invite";
}
