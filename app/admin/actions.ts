"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_COOKIE,
  cookieIsValid,
  cookieValueFor,
  pinMatches,
} from "@/lib/admin-auth";
import { DRAFT_FIELD, DRAFT_MAX, MAX_BLOCKS, OPEN_EVERY_DAY, getAvailabilityForWrite, saveAvailability, withoutPast, type StoredAvailability } from "@/lib/availability";
import { deleteBooking, getBooking, getsReminder, saveBooking, upcomingBookings, type Booking } from "@/lib/bookings";
import { buildIcs, toInstant } from "@/lib/ics";
import { callLines, callLink } from "@/lib/call";
import { closeCheckouts, payConfigured, payLink } from "@/lib/pay";
import { keepRemoved, removedJustNow, unkeep } from "@/lib/removed";
import { caller, startAdminTry } from "@/lib/throttle";
import { mailConfigured, notifyTo, sendMailChecked, type Attachment } from "@/lib/mail";
import { describeSlot } from "@/lib/slots";
import { AVAILABILITY, SITE } from "@/lib/site";
import { NOTE_COOKIE, dayKey, loadedOf, type NoteKind } from "./shared";

/**
 * The admin actions. Each one finishes with a redirect rather than returned
 * state, so the page works identically with JavaScript off: a plain POST, a
 * Location header, and the message rides in the query string. Nothing personal
 * ever goes in that query string. It carries one of a fixed set of codes the
 * page maps back to sentences, a booking's reference where a sentence is about
 * one call, and, after a rejected save, what was typed into the hours form (a
 * draft), so the page can put it back. Measured 2026-11-12: every rejected save
 * reset all 31 fields to the stored hours, so one typo in a date cost the whole
 * edit, and the signed-out message promised "nothing was lost from the form"
 * while losing all of it. The one free-text part of a message, the reason a
 * save failed or what the mail server said, goes in a cookie (see note()).
 */

/** What was typed, as a `draft` query value. Too long to carry means no draft
 *  rather than a broken URL. The form's `loaded` rides along, so the save made
 *  from the refilled form still compares with what the form first loaded and
 *  not with the hours stored by then (see saveAvailabilityAction). */
function draftOf(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string" && (DRAFT_FIELD.test(k) || k === "loaded") && v.trim()) out[k] = v;
  }
  const json = JSON.stringify(out);
  return json.length <= DRAFT_MAX ? { draft: json } : {};
}

/** A cleared box is not a number. Number("") is 0, which saved "no lead time" without a word. */
const numberOrNaN = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? NaN : Number(s);
};

/** Back to the page, at the section the message is about. The page puts each
 *  message under its own section's heading, so this is where he is looking. */
const back: (params: Record<string, string>, anchor?: string) => never = (params, anchor = "") => {
  const q = new URLSearchParams(params).toString();
  redirect(`/admin${q ? `?${q}` : ""}${anchor ? `#${anchor}` : ""}`);
};

/** The reason behind a failure, for the page to show under the fixed sentence
 *  the address names. Kept two minutes; see app/admin/shared.ts for why it is
 *  not in the address. */
async function note(kind: NoteKind, text: string) {
  (await cookies()).set(NOTE_COOKIE, `${kind}:${text.slice(0, 300)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 120,
  });
}

/** A save that storage refused outright is a sentence on the page, not the error page. */
async function save(doc: StoredAvailability): Promise<{ error?: string }> {
  try {
    return await saveAvailability(doc);
  } catch (err) {
    console.error("[migas] availability could not be written", err);
    return { error: "Storage did not take the change just now, so nothing was saved. Try again in a moment." };
  }
}

export async function adminLogin(fd: FormData) {
  const pin = String(fd.get("pin") ?? "");
  // A draft carried through the sign-in form, from a save made after the sign-in
  // had lapsed. It goes back to the editor once the PIN is right.
  const carried = String(fd.get("draft") ?? "");
  const keep: Record<string, string> = carried && carried.length <= DRAFT_MAX ? { draft: carried } : {};
  // Counted and locked: lib/throttle.ts. The try is counted and the lock
  // checked before the PIN is looked at, so while it is on even the right PIN
  // is refused, a guesser learns nothing from trying, and tries sent all at
  // once cannot slip past the count together.
  const who = await caller();
  const attempt = await startAdminTry(who);
  if (attempt.lock) back({ error: attempt.lock === "everyone" ? "locked-all" : "locked", ...keep });
  const right = pinMatches(pin);
  await attempt.settle(right);
  if (!right) {
    // A flat second's delay is most of the brute-force defense a PIN this size
    // needs when every attempt is a full page round trip.
    await new Promise((r) => setTimeout(r, 1000));
    back({ error: "wrong-pin", ...keep });
  }
  (await cookies()).set(ADMIN_COOKIE, cookieValueFor(pin), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  back(keep.draft ? { ...keep, restored: "1" } : {}, keep.draft ? "hours" : "");
}

export async function adminLogout() {
  (await cookies()).delete(ADMIN_COOKIE);
  back({});
}

export async function saveAvailabilityAction(fd: FormData) {
  const draft = draftOf(fd);
  const jar = await cookies();
  if (!cookieIsValid(jar.get(ADMIN_COOKIE)?.value)) back({ error: "signed-out", ...draft });

  const get = (name: string) => String(fd.get(name) ?? "").trim();
  const posted: StoredAvailability["windows"] = [];
  for (let day = 0; day < 7; day++) {
    for (const half of ["a", "b"]) {
      const from = get(`w${day}${half}_from`);
      const to = get(`w${day}${half}_to`);
      if (!from && !to) continue;
      if (!from || !to) back({ error: "half-window", ...draft }, "hours");
      posted.push({ day, from, to });
    }
  }

  const read = await getAvailabilityForWrite();
  if (read.error !== undefined) {
    await note("hours", read.error);
    back({ error: "invalid", ...draft }, "hours");
  }
  const current = read.doc!;

  /* ONLY WHAT THIS FORM CHANGED IS WRITTEN (audit, 2026-11-28).
     The days off used to be a box on this form, saved as they were when the
     page loaded, so a day off added on his phone vanished the moment a tab left
     open on the laptop saved its hours. Days off and blocked times now belong
     to Time off alone, and a save here carries what is stored through.
     The same went for the hours themselves: a stale tab saved every day as it
     had loaded them, undoing "Open 7 AM to 10 PM" pressed elsewhere. The form
     now carries each day as it was loaded. A day that still reads the same is
     left as it is stored now; a day he changed is written. So are lead time
     and reach. A form posted without that field writes everything, as before.
     A refused save hands `loaded` back with the draft, and so does the sign-in
     after a lapsed one, so the next save compares with the first load. */
  const loaded = loadedOf(get("loaded"));
  const windows = [0, 1, 2, 3, 4, 5, 6].flatMap((day) =>
    (loaded && loaded.d[day] === dayKey(get, day) ? current.windows : posted).filter((w) => w.day === day),
  );
  const doc: StoredAvailability = {
    windows,
    blockedDates: current.blockedDates,
    blocks: current.blocks ?? [],
    leadDays: loaded && loaded.l === get("leadDays") ? current.leadDays : numberOrNaN(fd.get("leadDays")),
    horizonDays: loaded && loaded.h === get("horizonDays") ? current.horizonDays : numberOrNaN(fd.get("horizonDays")),
  };
  if (!Number.isFinite(doc.leadDays) || !Number.isFinite(doc.horizonDays)) {
    back({ error: "bad-days", ...draft }, "hours");
  }

  const result = await save(doc);
  if (result.error) {
    await note("hours", result.error);
    back({ error: "invalid", ...draft }, "hours");
  }
  back({ saved: "1" }, "hours");
}

/* ------------------------------ time blocked off ------------------------------ */

/** Today in the site's own timezone, "YYYY-MM-DD". */
const todayLocal = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: AVAILABILITY.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** On the calendar, not merely date-shaped: 2026-02-31 has the shape. */
const onCalendar = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;

/** Every date from `first` to `last`, both included. */
const datesFrom = (first: string, last: string) => {
  const out: string[] = [];
  for (let t = Date.parse(`${first}T12:00:00Z`); out.length <= MAX_RUN && new Date(t).toISOString().slice(0, 10) <= last; t += 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
};
/** Days blocked in one go. Two months is past the furthest the booking page reaches. */
const MAX_RUN = 60;

const signedIn = async () => cookieIsValid((await cookies()).get(ADMIN_COOKIE)?.value);
const toBlocks: (params: Record<string, string>) => never = (params) => back(params, "blocks");

/**
 * Block a stretch of a day, or a whole day when both times are left empty.
 * "Every week" repeats it on that weekday from the date onward. A last day
 * does the same for every day up to it, which is how a trip is taken off now
 * that the typed list of days off has gone from the hours form.
 */
export async function addBlock(fd: FormData) {
  if (!(await signedIn())) back({ error: "signed-out-again" });
  const date = String(fd.get("date") ?? "").trim();
  const until = String(fd.get("until") ?? "").trim();
  const from = String(fd.get("from") ?? "").trim();
  const to = String(fd.get("to") ?? "").trim();
  const weekly = fd.get("weekly") === "yes";
  const typed = { bdate: date, ...(until ? { buntil: until } : {}), bfrom: from, bto: to, ...(weekly ? { bweekly: "1" } : {}) };
  if (!onCalendar(date)) toBlocks({ block: "no-date", ...typed });
  if (date < todayLocal()) toBlocks({ block: "past", ...typed });
  if (until && (!onCalendar(until) || until < date)) toBlocks({ block: "until", ...typed });
  if (until && weekly) toBlocks({ block: "weekly-until", ...typed });
  if ((from && !to) || (!from && to)) toBlocks({ block: "half", ...typed });
  if (!from && !to && weekly) toBlocks({ block: "weekly-day", ...typed });
  const days = until ? datesFrom(date, until) : [date];
  if (days.length > MAX_RUN) toBlocks({ block: "long-run", ...typed });

  const read = await getAvailabilityForWrite();
  if (read.error !== undefined) {
    await note("block", read.error);
    toBlocks({ block: "invalid", ...typed });
  }
  const current = withoutPast(read.doc!, todayLocal());
  // A stretch of each day in a run is one blocked time per day, and the list
  // holds MAX_BLOCKS. Past that the save's own refusal told him to remove some
  // that have passed, which is no help when none have.
  const fresh = days.filter((d) => !(current.blocks ?? []).some((b) => b.date === d && b.from === from && b.to === to && !!b.weekly === weekly));
  if (from && to && (current.blocks ?? []).length + fresh.length > MAX_BLOCKS) toBlocks({ block: "too-many", ...typed });
  const next: StoredAvailability =
    !from && !to
      ? { ...current, blockedDates: [...current.blockedDates, ...days] }
      : { ...current, blocks: [...(current.blocks ?? []), ...days.map((d) => ({ date: d, from, to, ...(weekly ? { weekly: true } : {}) }))] };
  const result = await save(next);
  if (result.error) {
    await note("block", result.error);
    toBlocks({ block: "invalid", ...typed });
  }
  toBlocks({ block: "added" });
}

/** Remove one blocked time, one day off, or a run of either: the same hours on
 *  days in a row is one line, like whole days. The key is what the list printed. */
export async function removeBlock(fd: FormData) {
  if (!(await signedIn())) back({ error: "signed-out-again" });
  const key = String(fd.get("key") ?? "");
  const run = /^days\|(\d{4}-\d{2}-\d{2})\|(\d{4}-\d{2}-\d{2})$/.exec(key);
  const timed = /^times\|(\d{4}-\d{2}-\d{2})\|(\d{4}-\d{2}-\d{2})\|(\d{2}:\d{2})\|(\d{2}:\d{2})$/.exec(key);
  const inTimed = (b: { date: string; from: string; to: string; weekly?: boolean }) =>
    timed !== null && !b.weekly && b.from === timed[3] && b.to === timed[4] && b.date >= timed[1] && b.date <= timed[2];
  const read = await getAvailabilityForWrite();
  if (read.error !== undefined) {
    await note("block", read.error);
    toBlocks({ block: "invalid" });
  }
  const current = read.doc!;
  const next: StoredAvailability = {
    ...current,
    blockedDates: current.blockedDates.filter((d) => `day|${d}` !== key && !(run && d >= run[1] && d <= run[2])),
    blocks: (current.blocks ?? []).filter((b) => `${b.weekly ? "weekly" : "once"}|${b.date}|${b.from}|${b.to}` !== key && !inTimed(b)),
  };
  const result = await save(withoutPast(next, todayLocal()));
  if (result.error) {
    await note("block", result.error);
    toBlocks({ block: "invalid" });
  }
  toBlocks({ block: "removed" });
}

/** Open 7 AM to 10 PM, every day: the weekly hours in one go, once he has
 *  confirmed it on the page. Blocks, days off, lead time and reach are kept. */
export async function openEveryDay() {
  if (!(await signedIn())) back({ error: "signed-out-again" });
  const read = await getAvailabilityForWrite();
  if (read.error !== undefined) {
    await note("block", read.error);
    toBlocks({ block: "invalid" });
  }
  const current = read.doc!;
  const result = await save({
    ...current,
    windows: Array.from({ length: 7 }, (_, day) => ({ day, from: OPEN_EVERY_DAY.from, to: OPEN_EVERY_DAY.to })),
  });
  if (result.error) {
    await note("block", result.error);
    toBlocks({ block: "invalid" });
  }
  toBlocks({ block: "open" });
}

/**
 * "Send a test email": one message to the address bookings land in, through the
 * same mailer a booking uses. The status tile can only say that mail is configured;
 * this says whether it works, and when it does not, why, in the mail server's own
 * words. The reason goes back to the signed-in owner only, in the note cookie.
 */
export async function sendTestMail() {
  const jar = await cookies();
  if (!cookieIsValid(jar.get(ADMIN_COOKIE)?.value)) back({ error: "signed-out" });
  const to = notifyTo(SITE.email);
  const result = await sendMailChecked({
    to,
    subject: `${SITE.name} - test from your admin page`,
    text: [
      "This is a test from the admin page of your site.",
      "",
      "If you are reading it, outgoing mail works: bookings, applications and questions will arrive at this address.",
    ].join("\n"),
  });
  if (result.ok) back({ mail: "sent" }, "setup");
  await note("mail", result.error ?? "No reason given.");
  back({ mail: "failed" }, "setup");
}

/* ------------------------------ the calls booked ------------------------------ */

const REF = /^MG-[A-F0-9]{6}$/;

/** A second press of a button that has already done its work lands within
 *  this: slow wifi in a grow room, or a tap that seemed not to take. */
const AGAIN_MS = 2 * 60_000;

/**
 * Remove a booked call, which puts its time back on the booking page. It does
 * not tell the grower; the page says so beside the button, and the press that
 * gets here is the second one, after the page has asked.
 *
 * A COPY IS KEPT (audit, 2026-11-28). Removing used to delete the only record:
 * the grower's name, email and phone left the page while it told him to email
 * them, and when his booking email had failed the room's answers went too. The
 * record is copied to lib/removed.ts first, and the page names who was removed
 * and how to reach them from that copy. If the copy cannot be written, nothing
 * is removed, and nor is a record that is listed but cannot be read.
 *
 * A second press, sent before the first one's page came back, finds the call
 * gone. It used to end on "That call was not found", which hid the line naming
 * the grower. It now answers as the first press did, from the kept copy.
 *
 * It also ends the call's card payment. The record goes first, and from that
 * moment the booking's pay link refuses. Then any Stripe payment page still
 * open for it is closed, for the grower who has one sitting in a tab. It used
 * to do neither, so a call could be paid for after it was removed (review,
 * 2026-11-19). The order matters: closing the page first would leave a moment
 * where the link could open another.
 */
export async function cancelBooking(fd: FormData) {
  const jar = await cookies();
  if (!cookieIsValid(jar.get(ADMIN_COOKIE)?.value)) back({ error: "signed-out" });
  const ref = String(fd.get("ref") ?? "");
  if (!REF.test(ref)) back({ call: "missing" }, "calls");
  // Read before it is deleted, to keep it and to know whether it was paid.
  let before: Booking | null;
  try {
    before = await getBooking(ref, true);
  } catch (err) {
    console.error("[migas] a call could not be read, so it was not removed", ref, err);
    back({ call: "remove-failed", ref }, "calls");
  }
  let paid = Boolean(before?.paidAt);
  if (before) {
    let kept: string;
    try {
      kept = await keepRemoved(before);
    } catch (err) {
      console.error("[migas] a call could not be kept, so it was not removed", ref, err);
      back({ call: "remove-failed", ref }, "calls");
    }
    const removed = await deleteBooking(ref).catch((err) => {
      console.error("[migas] could not remove booking", ref, err);
      return null;
    });
    if (removed === null) {
      // Still on the books, so the copy would list it as removed. Take it back.
      await unkeep(kept).catch((err) => console.error("[migas] a kept copy of a call that was not removed is left over", ref, err));
      back({ call: "remove-failed", ref }, "calls");
    }
    // False means it went between the read and the delete: a second press got there first.
  } else {
    const copy = await removedJustNow(ref, AGAIN_MS);
    if (!copy) back({ call: "missing" }, "calls");
    paid = Boolean(copy.paidAt);
  }
  // Run again on a second press too: it closes whatever the first could not.
  const pages = await closeCheckouts(ref);
  // Paid beats everything: there is money to give back or a call to re-book.
  if (paid || pages.paid) back({ call: "removed-paid", ref }, "calls");
  if (pages.failed) back({ call: "removed-open", ref }, "calls");
  back({ call: "removed", ref }, "calls");
}

/** Up to three months ahead: the list on /admin reads a hundred days of calls. */
const MOVE_REACH_DAYS = 90;

/** The other calls on record that overlap this one, read fresh. It throws when
 *  they cannot be read: a call is not moved onto a time nobody could check. */
async function overlapping(mine: Booking): Promise<Booking[]> {
  const end = mine.startMs + mine.minutes * 60_000;
  return (await upcomingBookings(Date.now(), true, true)).filter(
    (b) => b.ref !== mine.ref && b.startMs < end && mine.startMs < b.startMs + b.minutes * 60_000,
  );
}

const asAttachment = (ref: string, ics: string): Attachment => ({
  filename: `${ref}.ics`,
  content: Buffer.from(ics, "utf8"),
  contentType: `text/calendar; charset=utf-8; method=${/^METHOD:(\w+)/m.exec(ics)?.[1] ?? "PUBLISH"}`,
});

/**
 * Move a call to a new time. The FAQ tells a grower to reply to the
 * confirmation to move a call, and until now the only thing /admin could do
 * after that was remove it, which lost the record, the room's answers and the
 * payment. A call left where it was got its reminder for the old time, and
 * the new time stayed open to anyone else (audit, 2026-11-28).
 *
 * The reference, the answers and the payment stay as they are. The time
 * changes, both reminder marks are cleared so the day-before reminder follows
 * it, and when he asks for it the grower gets the new time with an invite
 * under the same UID and the next SEQUENCE, so their calendar moves the call
 * instead of adding a second one. He gets the same, with the name in it.
 *
 * Any time he types is allowed, inside his hours or not: he has agreed it with
 * the grower, and the page flags a call outside his hours. A time that
 * overlaps another call is refused, checked again after the save the way a
 * booking is (app/actions.ts), so a booking made in the same moment cannot
 * leave two calls on one time.
 */
export async function moveBooking(fd: FormData) {
  if (!(await signedIn())) back({ error: "signed-out-again" });
  const ref = String(fd.get("ref") ?? "");
  if (!REF.test(ref)) back({ call: "missing" }, "calls");
  const date = String(fd.get("date") ?? "").trim();
  const time = String(fd.get("time") ?? "").trim();
  const tell = fd.get("tell") === "yes";
  const typed = { ref, mdate: date, mtime: time, ...(tell ? {} : { mquiet: "1" }) };
  // Back to this call's row, its Move form open again with what was typed.
  const refused: (code: string, more?: Record<string, string>) => never = (code, more = {}) => back({ call: code, ...typed, ...more }, `call-${ref}`);

  if (!onCalendar(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) refused("move-when");
  const slot = `${date}T${time}`;
  const startMs = toInstant(slot).getTime();
  if (startMs <= Date.now()) refused("move-past");
  if (startMs > Date.now() + MOVE_REACH_DAYS * 86_400_000) refused("move-far");

  let was: Booking | null;
  try {
    was = await getBooking(ref, true);
  } catch (err) {
    console.error("[migas] a call could not be read, so it was not moved", ref, err);
    refused("move-failed");
  }
  if (!was) back({ call: "missing" }, "calls");
  if (was.slot === slot) {
    // A second press, after the first had moved it: the first's answer, and no second email.
    if (was.movedAt && Date.now() - was.movedAt < AGAIN_MS) {
      back({ call: "moved", ref, told: !tell ? "no" : mailConfigured() ? "first" : "off" }, `call-${ref}`);
    }
    refused("move-same");
  }
  const { reminderSentAt: _r, ownerRemindedAt: _o, ...rest } = was;
  const moved: Booking = { ...rest, slot, startMs, movedAt: Date.now(), sequence: (was.sequence ?? 0) + 1 };

  let clash: Booking[];
  try {
    clash = await overlapping(moved);
  } catch (err) {
    console.error("[migas] the other calls could not be read, so a call was not moved", ref, err);
    refused("move-unchecked");
  }
  if (clash.length) refused("move-clash", { with: clash[0].ref });
  try {
    await saveBooking(moved);
  } catch (err) {
    console.error("[migas] a moved call could not be saved", ref, err);
    refused("move-failed");
  }
  // Read again after the save. A booking made for that time in the same moment
  // takes itself back when it sees this one; this one does the same.
  let after: Booking[] | null = null;
  try {
    after = await overlapping(moved);
  } catch (err) {
    console.error("[migas] a moved call could not be checked after the save", ref, err);
  }
  if (after === null || after.length) {
    await saveBooking(was).catch((err) => console.error("[migas] a moved call could not be put back; check it on /admin", ref, err));
    refused(after ? "move-clash" : "move-unchecked", after?.[0] ? { with: after[0].ref } : {});
  }

  let told = "no";
  if (tell) told = mailConfigured() ? ((await tellMoved(moved, was)) ? "sent" : "failed") : "off";
  back({ call: "moved", ref, told }, `call-${ref}`);
}

/**
 * The new time, to the grower and to him, each with an invite that replaces the
 * one sent at booking. The grower's copy carries nothing anyone typed into the
 * booking form, as at booking (review, 2026-11-19). True when the grower's went.
 */
async function tellMoved(b: Booking, was: Booking): Promise<boolean> {
  const when = describeSlot(b.slot);
  const invite = (title: string, description: string) =>
    buildIcs({
      uid: `${b.ref.toLowerCase()}@mi-gas.net`,
      localStart: b.slot,
      minutes: b.minutes,
      title,
      description,
      attendeeEmail: b.email,
      sequence: b.sequence,
      location: callLink() ?? undefined,
    });
  // A call moved to less than a day away gets no grower reminder (getsReminder in lib/bookings.ts).
  const reminder = Boolean(process.env.CRON_SECRET) && mailConfigured() && getsReminder(b);
  const grower = await sendMailChecked({
    to: b.email,
    subject: `${SITE.name} - your ${b.sessionName} has moved to ${when} (${b.ref})`,
    text: [
      `Your ${b.sessionName} with ${SITE.name} has moved.`,
      "",
      `New time:  ${when}`,
      `Length:    ${b.minutes} minutes`,
      `Reference: ${b.ref}`,
      "",
      ...callLines(),
      "",
      b.paidAt ? "It is paid." : b.payByCard && payConfigured() ? `Pay for the call here: ${payLink(b)}` : "",
      reminder ? "A reminder goes out the day before." : "",
      "",
      "A new calendar invite is attached. It replaces the one from your booking.",
    ]
      .filter((l, i, all) => l !== "" || all[i - 1] !== "")
      .join("\n"),
    attachments: [asAttachment(b.ref, invite(`${SITE.name} - ${b.sessionName}`, `${b.sessionName}, ${b.minutes} minutes, ${when}\nReference: ${b.ref}`))],
  });
  /* Where the room's answers are: in his booking email, unless that email failed
     to send. Then they were kept on the booking, and his copy here carries them. */
  const kept = b.mailFailed && b.brief ? b.brief : "";
  await sendMailChecked({
    to: notifyTo(SITE.email),
    subject: `[${b.ref}] Moved: ${b.sessionName} - ${b.name} - ${when}`,
    replyTo: b.email,
    text: [
      `${b.name} <${b.email}> ${b.phone}`.trim(),
      `${b.sessionName}, ${b.minutes} minutes`,
      `Was: ${describeSlot(was.slot)}`,
      `Now: ${when}`,
      "",
      grower.ok ? "They were sent the new time and a new invite." : "The email to them did not send. Tell them yourself.",
      "The invite attached moves the call in your calendar.",
      kept
        ? `Your booking email for this call did not send, so the room's answers are below. They are also on your admin page, under the call.\n\n${kept}`
        : "The room's answers are in the booking email.",
    ].join("\n"),
    attachments: [
      asAttachment(
        b.ref,
        invite(
          `${SITE.name} - ${b.sessionName} - ${b.name}`,
          `Moved from ${describeSlot(was.slot)}.\n${b.name} <${b.email}> ${b.phone}\n${kept ? "The room's answers are on your admin page, under the call." : `The room's answers are in the booking email, subject [${b.ref}].`}`,
        ),
      ),
    ],
  });
  return grower.ok;
}
