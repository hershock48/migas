import { NextResponse } from "next/server";
import { bookedAt, bookingsStarting, getBooking, getsReminder, saveBooking, type Booking } from "@/lib/bookings";
import { notifyTo, sendMail } from "@/lib/mail";
import { payConfigured, payLink } from "@/lib/pay";
import { describeSlot } from "@/lib/slots";
import { callLines, callLink } from "@/lib/call";
import { AVAILABILITY, SITE } from "@/lib/site";

/** "Today", "Tomorrow" or the weekday, for a call's local date. His subject said
 *  "Tomorrow" for every call, a call later the same day included. */
function dayWord(slot: string, now: number): string {
  const date = slot.slice(0, 10);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: AVAILABILITY.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const [y, m, d] = today.split("-").map(Number);
  if (date === today) return "Today";
  if (date === new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)) return "Tomorrow";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

/**
 * The reminder before the call. Vercel's scheduler calls this every hour
 * (vercel.json) with the CRON_SECRET it was given; anything else is refused.
 * Every booking that starts in the next 24 hours and has not been reminded
 * gets one email to the grower and one to him, then is marked so it never
 * gets a second. The grower's goes only for a call booked a day or more ahead.
 *
 * Why email and the calendar, and not a text: the .ics invite that went out
 * at booking already puts the call on the grower's phone with the phone's
 * own alert, and that is the "phone" reminder in his email. A text message
 * needs a messaging provider and a number to send from, which is a cost and
 * a contract he has not chosen. The seam for it is this file.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not for you." }, { status: 401 });
  }
  const now = Date.now();
  /* Either copy still owed. It used to look only at the grower's, so if theirs
     went and his failed, he was never reminded. Neither goes in the hour after
     the booking was made or moved (bookedAt), and the grower's only for a call
     booked a day or more ahead (getsReminder): with a lead time of 0 or 1 day it
     used to follow the confirmation within the hour. A copy not owed is skipped,
     not marked, so a skip adds no write that could race the Paid mark. */
  const settled = (b: Booking) => now - bookedAt(b) >= 3_600_000;
  const growerOwed = (b: Booking) => !b.reminderSentAt && getsReminder(b) && settled(b);
  const ownerOwed = (b: Booking) => !b.ownerRemindedAt && settled(b);
  const due = (await bookingsStarting(now, now + 24 * 3_600_000)).filter((b) => growerOwed(b) || ownerOwed(b));
  const sent: string[] = [];
  for (const b of due) {
    const when = describeSlot(b.slot);
    const toGrower = growerOwed(b) && (await sendMail({
      to: b.email,
      subject: `${SITE.name} - your ${b.sessionName} is ${when} (${b.ref})`,
      text: [
        `A reminder: your ${b.sessionName} with ${SITE.name} is ${when}.`,
        "",
        `Length:    ${b.minutes} minutes`,
        `Reference: ${b.ref}`,
        "",
        ...callLines(),
        "",
        // The pay link is worked out here, not read off the booking. It used to
        // be a Stripe address saved at booking, which Stripe had ended a day
        // later, long before this email went out.
        b.paidAt ? "Paid." : b.payByCard && payConfigured() ? `Pay before the call: ${payLink(b)}` : "The invoice is sent separately, before the call.",
        "",
        "Reply to this email if you need to move it.",
      ].join("\n"),
    }));
    /* His note goes once, tracked on its own. It used to go on every run until the
       grower's copy succeeded, so one bouncing address meant an email to him every
       hour for a day. */
    const toOwner =
      ownerOwed(b) &&
      (await sendMail({
        to: notifyTo(SITE.email),
        subject: `[${b.ref}] ${dayWord(b.slot, now)}: ${b.sessionName} - ${b.name} - ${when}`,
        replyTo: b.email,
        text: `${b.name} <${b.email}> ${b.phone}\n${b.sessionName}, ${b.minutes} minutes, ${when}\n${b.paidAt ? "Paid." : "Not paid yet."}${callLink() ? `\nVideo link: ${callLink()}` : "\nNo video link is set, so send them one."}`,
      }));
    if (toGrower || toOwner) {
      /* Read again before writing back. The record above was read at the start
         of the run, and a call he moved or removed on /admin while this was
         sending would be put back as it was. Moved, it keeps its cleared marks
         and is reminded for the new time; removed, it stays removed. */
      const fresh = await getBooking(b.ref).catch(() => null);
      if (fresh && fresh.startMs === b.startMs) {
        await saveBooking({
          ...fresh,
          ...(toGrower ? { reminderSentAt: Date.now() } : {}),
          ...(toOwner ? { ownerRemindedAt: Date.now() } : {}),
        });
      }
    }
    if (toGrower) sent.push(b.ref);
  }
  return NextResponse.json({ checked: due.length, sent });
}
