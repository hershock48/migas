import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, cookieIsValid, pinConfigured, pinIsShort } from "@/lib/admin-auth";
import { DRAFT_FIELD, DRAFT_MAX, MAX_BLOCKS, OPEN_EVERY_DAY, availabilityStatus, getAvailability, type StoredAvailability } from "@/lib/availability";
import { upcomingBookings, type Booking } from "@/lib/bookings";
import { busyFeedStatus } from "@/lib/busy";
import { callLink, callLinkRefused } from "@/lib/call";
import { mailConfigured } from "@/lib/mail";
import { payStatus } from "@/lib/pay";
import { removedCalls } from "@/lib/removed";
import { AVAILABILITY, SITE, money } from "@/lib/site";
import { blocksOn, describeSlot } from "@/lib/slots";
import { addBlock, adminLogin, adminLogout, cancelBooking, moveBooking, openEveryDay, removeBlock, saveAvailabilityAction, sendTestMail } from "./actions";
import { NOTE_COOKIE, dayKey, loadedOf, noteFor } from "./shared";
import ToMessage from "./ToMessage";
import UnsentMessages from "@/components/UnsentMessages";

export const metadata: Metadata = {
  title: "Availability",
  // Its own noindex, deliberately redundant with the site-wide one: the site-wide
  // pair comes off on launch day and this page must stay out of the index after.
  robots: { index: false, follow: false },
};

// Reads cookies and live status on every request; caching an admin page is how an
// operator edits a copy of it.
export const dynamic = "force-dynamic";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The fixed sentences the actions redirect back with. Mapped here rather than
 *  echoing arbitrary query text into the page. */
const MESSAGES: Record<string, string> = {
  "wrong-pin": "That PIN is not it. Try again.",
  locked: "Five wrong PINs from here in a row. Sign-in is paused for fifteen minutes.",
  "locked-all": "Too many wrong PINs have been tried, so sign-in is paused for everyone for up to an hour. A device that is already signed in still works.",
  "signed-out": "You were signed out. Sign in and save again; what you typed is kept.",
  "signed-out-again": "You were signed out, so that was not saved. Sign in and do it again.",
  "half-window": "A window needs both an open and a close time. One of them has only one.",
  "bad-days": "Lead days and days offered both need to be numbers.",
  invalid: "That could not be saved",
};
/** The ones about the weekly-hours form, shown with it. */
const HOURS_ERRORS = new Set(["half-window", "bad-days", "invalid"]);

/** What the "time off" buttons redirect back with. */
const BLOCK_MESSAGES: Record<string, { text: string; bad?: boolean }> = {
  added: { text: "Blocked. That time comes off the booking page within a minute, and a booking for it is refused from now." },
  removed: { text: "Removed. That time is back on the booking page within a minute." },
  open: { text: "Your weekly hours are now 7:00 AM to 10:00 PM, every day. Block off what you can't do below." },
  "no-date": { text: "Pick the date first.", bad: true },
  past: { text: "That date has already passed.", bad: true },
  until: { text: "The last day has to be a date on or after the first one.", bad: true },
  "weekly-until": { text: "A weekly block repeats by itself, so it takes no last day. Leave Last day empty.", bad: true },
  "long-run": { text: "That is more than 60 days. Block up to 60 at a time.", bad: true },
  "too-many": { text: `The list holds up to ${MAX_BLOCKS} blocked times, and this would go past that. Block fewer days, or remove some you no longer need.`, bad: true },
  half: { text: "A blocked time needs both a start and an end. For a whole day, leave both empty.", bad: true },
  "weekly-day": { text: "To take the same weekday off every week, clear that day under Weekly hours.", bad: true },
  invalid: { text: "That could not be saved", bad: true },
};

/** Why Move sent a call back, shown in that call's Move panel. */
const MOVE_MESSAGES: Record<string, string> = {
  "move-when": "Pick a date and a time to move it to.",
  "move-past": "That time has already passed.",
  "move-far": "Pick a time in the next 90 days.",
  "move-same": "That is the time it has now.",
  "move-clash": "That time overlaps another call",
  "move-unchecked": "The other calls could not be checked just now, so it was not moved. Try again in a moment.",
  "move-failed": "It could not be moved just now and is still at its old time. Try again in a moment.",
};

/** "13:30" as "1:30 PM". */
const clock12 = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
const dayLabel = (date: string, opts: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
/** The day after "YYYY-MM-DD". */
const nextDay = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * Why a booked call sits outside the time he offers now, if it does. A day off,
 * a blocked time or new weekly hours take times off the booking page but leave
 * a call already booked in them where it is, and nothing used to say so: he
 * blocked an afternoon, read "Blocked", and the call in it stayed on with no
 * word (audit, 2026-11-28). Compared as minutes of the call's own local day,
 * the way blocksOn compares a slot.
 */
function offTime(b: Booking, a: StoredAvailability): "off" | "hours" | null {
  const [date, time] = b.slot.split("T");
  if (!date || !time) return null;
  const from = minutesOf(time);
  const to = from + b.minutes;
  if (a.blockedDates.includes(date)) return "off";
  if (blocksOn(date, a.blocks ?? []).some((x) => from < x.to && to > x.from)) return "off";
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (!a.windows.some((w) => w.day === weekday && minutesOf(w.from) <= from && to <= minutesOf(w.to))) return "hours";
  return null;
}

/** A phone number as a link the phone can dial: digits and a leading + only, and
 *  only when there are enough digits to be a number. */
const telOf = (phone: string) => {
  const dial = phone.trim().replace(/(?!^\+)[^\d]/g, "");
  return dial.replace(/\D/g, "").length >= 7 ? `tel:${dial}` : null;
};

/* A link in a line of text is about 17px tall. The overlay makes the part a
   finger can hit 33px without moving the text. */
const LINK = "relative text-flare hover:underline after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']";

/** How to reach the grower: their email, and their phone when they gave one. */
function Reach({ b, subject }: { b: Booking; subject?: string }) {
  const tel = telOf(b.phone);
  return (
    <>
      <a href={`mailto:${b.email}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`} className={LINK}>
        {b.email}
      </a>
      {b.phone ? (
        <>
          {" "}or call{" "}
          {tel ? (
            <a href={tel} className={LINK}>
              {b.phone}
            </a>
          ) : (
            b.phone
          )}
        </>
      ) : null}
    </>
  );
}

/* A button that opens a short panel under it, with the real button inside. Two
   presses for anything that cannot be taken back, and no script: <details>
   opens without one. While one is open the others in its row are hidden, so
   the open one and its panel take the row. */
const TWO_STEP = "group open:basis-full [.acts:has(>details[open])>&:not([open])]:hidden";
const SUMMARY_BUTTON =
  "btn-ghost cursor-pointer list-none [&::-webkit-details-marker]:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flare";
const TWO_STEP_BUTTON = `${SUMMARY_BUTTON} !px-4 !py-2`;

/** The form as it was typed, handed back by a rejected save (see actions.ts). Only
 *  the form's own field names are read, and only strings. */
function readDraft(raw: unknown): Record<string, string> | null {
  if (typeof raw !== "string" || !raw || raw.length > DRAFT_MAX) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (DRAFT_FIELD.test(k) && typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return null;
  }
}

/** The `loaded` value a draft brought back from a refused save, if it is well formed. */
function loadedIn(raw: string): string | null {
  try {
    const v = (JSON.parse(raw) as { loaded?: unknown }).loaded;
    return typeof v === "string" && loadedOf(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * His availability, editable by him. The other half of "make it easy for me to
 * adjust my availability" from the 2026-08-27 call; the first half is that the
 * booking grid reads what this page saves (lib/availability.ts).
 *
 * Plain forms posting server actions. An admin surface an owner uses twice a month
 * from a phone in a grow room should not depend on a bundle downloading over
 * facility wifi, and this one does not: the two-press buttons are <details>, and
 * the one script (ToMessage) only moves the view to a message once it is there.
 *
 * THE CALLS COME FIRST (audit, 2026-11-28). On a phone the page opened on the PIN
 * note and five setup tiles, and the calls began a screen and a half down. They
 * are what he opens it for, so they are at the top, and the setup tiles fold
 * into one line once all of them are on.
 */
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : undefined;
  const saved = params.saved === "1";
  const restored = params.restored === "1";
  const rawDraft = typeof params.draft === "string" ? params.draft : "";
  const draft = readDraft(rawDraft);

  const jar = await cookies();
  const authed = cookieIsValid(jar.get(ADMIN_COOKIE)?.value);
  const noteRaw = jar.get(NOTE_COOKIE)?.value;

  if (!pinConfigured()) {
    return (
      <section className="wrap py-24">
        <p className="eyebrow">Admin</p>
        <h1 className="mt-5 text-3xl sm:text-4xl">Not switched on yet</h1>
        <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
          Set MIGAS_ADMIN_PIN in the hosting dashboard and this page becomes the
          availability editor. Until then there is nothing to sign in to.
        </p>
      </section>
    );
  }

  if (!authed) {
    return (
      <section className="wrap py-24">
        <p className="eyebrow">Admin</p>
        <h1 className="mt-5 text-3xl sm:text-4xl">Your availability</h1>
        {error && MESSAGES[error] && !HOURS_ERRORS.has(error) && (
          <p role="alert" className="mt-5 max-w-xl rounded-xl2 border border-alert/50 bg-ink-panel p-4 text-[15px] text-alert">
            {MESSAGES[error]}
          </p>
        )}
        <form action={adminLogin} className="mt-8 flex max-w-sm flex-wrap items-end gap-3">
          {/* What was typed before the sign-in lapsed rides through the sign-in. */}
          {draft && <input type="hidden" name="draft" value={rawDraft} />}
          <label className="flex-1">
            <span className="block text-sm text-muted">PIN</span>
            <input
              type="password"
              name="pin"
              inputMode="numeric"
              autoComplete="current-password"
              className="mt-2 w-full rounded-lg border border-edge bg-ink px-4 py-3 text-bone"
            />
          </label>
          <button type="submit" className="btn-primary">
            Sign in
          </button>
        </form>
      </section>
    );
  }

  const [availability, status, feed, calls, removed] = await Promise.all([
    // Fresh, like the calls below: this is the page he edits from, and another
    // server instance may have saved since this one last looked.
    getAvailability(true),
    availabilityStatus(),
    busyFeedStatus(),
    // Fresh, not the 30-second cache: this is the list he acts on.
    upcomingBookings(Date.now(), true),
    removedCalls(),
  ]);
  const mail = typeof params.mail === "string" ? params.mail : undefined;
  const call = typeof params.call === "string" ? params.call : undefined;
  const callRef = typeof params.ref === "string" && /^MG-[A-F0-9]{6}$/.test(params.ref) ? params.ref : "";
  const told = typeof params.told === "string" ? params.told : "";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: AVAILABILITY.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  const win = (day: number, half: number) =>
    availability.windows.filter((w) => w.day === day)[half];
  /* A field's starting value: what was typed, when a save was just rejected (an
     absent key means he had cleared that field), else what is stored. */
  const start = (name: string, stored: string | number) => (draft ? draft[name] ?? "" : stored);
  /** A weekly-hours field as it is stored, by the form's own name for it. */
  const storedField = (name: string) => {
    const m = /^w(\d)([ab])_(from|to)$/.exec(name);
    const w = m ? win(Number(m[1]), m[2] === "a" ? 0 : 1) : undefined;
    return (m && w?.[m[3] as "from" | "to"]) ?? "";
  };

  // Time off: what he blocked by hand, in date order, each with the key its
  // Remove button posts back. Days in a row are one line with one Remove, both
  // whole days off and the same hours blocked on each day, so a week away is
  // one entry. A line of several days also lists them one by one, because days
  // added in two goes read as one line, and freeing one of them used to mean
  // removing them all (review, 2026-11-28).
  const block = typeof params.block === "string" ? BLOCK_MESSAGES[params.block] : undefined;
  const typed = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const runsOf = (dates: string[]) => {
    const runs: { first: string; last: string; dates: string[] }[] = [];
    for (const d of [...new Set(dates)].sort()) {
      const run = runs[runs.length - 1];
      if (run && nextDay(run.last) === d) {
        run.last = d;
        run.dates.push(d);
      } else runs.push({ first: d, last: d, dates: [d] });
    }
    return runs;
  };
  const short = { weekday: "short", month: "short", day: "numeric" } as const;
  type TimeOff = { key: string; sort: string; when: string; what: string; days?: { key: string; when: string }[] };
  const span = (r: { first: string; last: string }) => `${dayLabel(r.first, short)} to ${dayLabel(r.last, short)}`;
  const byHours = new Map<string, string[]>();
  for (const b of availability.blocks ?? []) if (!b.weekly) byHours.set(`${b.from}|${b.to}`, [...(byHours.get(`${b.from}|${b.to}`) ?? []), b.date]);
  const timeOff: TimeOff[] = [
    ...runsOf(availability.blockedDates).map((r): TimeOff =>
      r.dates.length === 1
        ? { key: `day|${r.first}`, sort: `${r.first}T00:00`, when: dayLabel(r.first, short), what: "All day" }
        : {
            key: `days|${r.first}|${r.last}`,
            sort: `${r.first}T00:00`,
            when: span(r),
            what: `All day, ${r.dates.length} days`,
            days: r.dates.map((d) => ({ key: `day|${d}`, when: dayLabel(d, short) })),
          },
    ),
    ...[...byHours].flatMap(([hours, dates]) => {
      const [from, to] = hours.split("|");
      const what = `${clock12(from)} to ${clock12(to)}`;
      return runsOf(dates).map((r): TimeOff =>
        r.dates.length === 1
          ? { key: `once|${r.first}|${from}|${to}`, sort: `${r.first}T${from}`, when: dayLabel(r.first, short), what }
          : {
              key: `times|${r.first}|${r.last}|${from}|${to}`,
              sort: `${r.first}T${from}`,
              when: span(r),
              what: `${what}, ${r.dates.length} days`,
              days: r.dates.map((d) => ({ key: `once|${d}|${from}|${to}`, when: dayLabel(d, short) })),
            },
      );
    }),
    ...(availability.blocks ?? [])
      .filter((b) => b.weekly)
      .map((b): TimeOff => ({
        key: `weekly|${b.date}|${b.from}|${b.to}`,
        sort: `${b.date}T${b.from}`,
        when: `Every ${dayLabel(b.date, { weekday: "long" })}`,
        what: `${clock12(b.from)} to ${clock12(b.to)}, from ${dayLabel(b.date, { month: "short", day: "numeric" })}`,
      })),
  ].sort((a, b) => (a.sort < b.sort ? -1 : 1));
  const openAllWeek =
    availability.windows.length === 7 &&
    [0, 1, 2, 3, 4, 5, 6].every((d) => availability.windows.some((w) => w.day === d && w.from === OPEN_EVERY_DAY.from && w.to === OPEN_EVERY_DAY.to));

  const smtpOn = mailConfigured();
  const notifyReal = Boolean(
    (process.env.MIGAS_NOTIFY_TO ?? SITE.email) &&
      !(process.env.MIGAS_NOTIFY_TO ?? SITE.email).startsWith("PLACEHOLDER")
  );
  // The day-before reminder needs all three: the hourly job's secret, the stored
  // bookings it reads, and mail to send with.
  const remindersOn = Boolean(process.env.CRON_SECRET) && status.configured && smtpOn;
  const pay = payStatus();
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  // Calls sitting in time he has taken off, or outside his weekly hours: each
  // is flagged on its row, and named under the message that made it so.
  const offCalls = calls.filter((b) => offTime(b, availability) === "off");
  // Not a call he moved there himself: he agreed that time with the grower.
  const outsideCalls = calls.filter((b) => !b.movedAt && offTime(b, availability) === "hours");
  const named = (list: Booking[]) => list.map((b) => `${describeSlot(b.slot)} with ${b.name}`).join("; ");

  const hoursNote = noteFor(noteRaw, "hours");
  const blockNote = noteFor(noteRaw, "block");
  const mailNote = noteFor(noteRaw, "mail")?.replace(/[.\s]+$/, "");
  const statusBox = "mt-4 max-w-xl rounded-xl2 border border-ember/50 bg-ink-panel p-4 text-[15px] leading-relaxed text-bone";
  const alertBox = "mt-4 max-w-xl rounded-xl2 border border-alert/50 bg-ink-panel p-4 text-[15px] leading-relaxed text-alert";

  // What a call button came back with. The name and the way to reach them come
  // from the kept copy of the call, found by its reference, never from the address.
  const gone = callRef ? removed.find((r) => r.ref === callRef) : undefined;
  const goneWho = gone ? (
    <>
      the call with {gone.name}, {describeSlot(gone.slot)}
    </>
  ) : (
    <>that call</>
  );
  const goneTell = gone ? (
    <>
      {" "}
      {gone.name} has not been told. Email <Reach b={gone} subject={`Your call on ${describeSlot(gone.slot)}`} />.
    </>
  ) : null;
  const callNote =
    call === "removed" ? (
      <p role="status" className={statusBox}>
        Removed {goneWho}. Its time is back on the booking page{pay.on ? ", and its link to pay no longer works" : ""}.{goneTell}
      </p>
    ) : call === "removed-paid" ? (
      // The two endings that leave him something to do.
      <p role="alert" className={`${alertBox} !text-bone`}>
        Removed {goneWho}, and its time is back on the booking page. This call had already been paid for by card. Nothing
        was refunded: refund it in Stripe, or re-book the call with the grower.{goneTell}
      </p>
    ) : call === "removed-open" ? (
      <p role="alert" className={`${alertBox} !text-bone`}>
        Removed {goneWho}, and its time is back on the booking page. Its link to pay no longer works, but a payment page
        that was already open could not be closed just now. It closes by itself within an hour. If a payment does come in
        for it, you&rsquo;ll get an email.{goneTell}
      </p>
    ) : call === "missing" ? (
      <p role="alert" className={alertBox}>
        That call was not found. It may already have been removed.
      </p>
    ) : call === "remove-failed" ? (
      <p role="alert" className={alertBox}>
        That call could not be removed just now, so nothing changed. Try again in a moment.
      </p>
    ) : null;

  const tiles = [
    {
      k: "Saving changes",
      ok: status.configured && !status.unreadable,
      yes: status.stored ? "On, and your saved hours are live" : "On, saving for the first time works",
      // A booking is refused while his hours cannot be read (slotCheck), so say so here.
      no: status.unreadable
        ? "Your saved hours can't be read right now, so new bookings are refused until they can. If this lasts more than a few minutes, tell Glazed Web"
        : "Off. Storage isn't connected yet, so changes here can't be saved. Ask Glazed Web to connect it",
    },
    {
      /* Three states, not two. It used to read "Connected, 0 busy blocks" when
         the link was dead, which is the one moment he needs to be told. */
      k: "Your calendar",
      ok: feed.connected && feed.ok,
      yes:
        `Connected${(feed.feeds ?? 1) > 1 ? `, ${feed.feeds} calendars` : ""}. ${plural(feed.blocks, "busy time", "busy times")} in the next three months ${feed.blocks === 1 ? "is" : "are"} off the booking page` +
        (feed.repeating ? `, counting ${plural(feed.repeating, "repeating event", "repeating events")}` : "") +
        (feed.unsupported
          ? `. ${plural(feed.unsupported, "monthly or yearly repeating event", "monthly or yearly repeating events")} can't be read, so take those dates off under Time off`
          : "") +
        (feed.unreadable ? `. ${plural(feed.unreadable, "event", "events")} could not be read` : ""),
      no: feed.connected
        ? (feed.feeds ?? 1) > 1
          ? `Not all of your calendars are answering (${feed.error ?? "no reason given"}). The others still take their busy times off the booking page. Send Glazed Web a fresh link for the one that is not`
          : `Your calendar link isn't answering (${feed.error ?? "no reason given"}), so your busy times are not being taken off the booking page. Send Glazed Web a fresh link`
        : "Not connected. Send Glazed Web your calendar's private iCal link, and the times you're busy will drop off the booking page",
    },
    {
      k: "Outgoing mail",
      ok: smtpOn,
      yes: "On, bookings and invites send",
      no: "Off. Until your mailbox is connected, bookings aren't emailed to anyone",
    },
    {
      k: "Where bookings land",
      ok: notifyReal,
      yes: process.env.MIGAS_NOTIFY_TO ?? SITE.email,
      no: "No address yet. Tell Glazed Web which email should get your bookings",
    },
    {
      k: "Day-before reminder",
      ok: remindersOn,
      yes: "On. You and the grower each get an email the day before a call. The grower gets none for a call booked less than a day ahead",
      no: smtpOn && status.configured ? "Off. Mail is connected; it still needs its timer switched on by Glazed Web" : "Off. It starts once outgoing mail is connected",
    },
    {
      /* One link serves every call (lib/call.ts), so a grower who joins early
         could walk into the call before theirs. The waiting room is what stops that. */
      k: "Video link",
      ok: Boolean(callLink()),
      yes: "On. Every confirmation, invite and reminder carries your video link. Keep the waiting room on in your meeting settings, because one link serves every call",
      no: callLinkRefused()
        ? "A link is set, but it is not a web address that starts with https, so it is not being used. Tell Glazed Web. Until it is fixed, send growers the link yourself"
        : "No link yet. Growers are told the link comes by email before the call, so send it yourself until Glazed Web has your meeting link",
    },
  ];
  /* All six on, and the calendar link carries something: then the tiles are one
     line he can open. Zero busy times usually means the link is to the wrong
     calendar (README, the call of 2026-11-22), so that never folds away. */
  const allOn = tiles.every((t) => t.ok) && feed.blocks > 0;
  const tileList = (
    <dl className="mt-4 grid gap-px overflow-hidden rounded-xl2 border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
      {tiles.map((s) => (
        <div key={s.k} className="bg-ink-panel px-5 py-5">
          <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{s.k}</dt>
          <dd className={`mt-2 text-sm leading-relaxed ${s.ok ? "text-bone" : "text-alert"}`}>
            {s.ok ? s.yes : s.no}
          </dd>
        </div>
      ))}
    </dl>
  );

  return (
    <section className="wrap py-12 sm:py-20">
      <ToMessage at={Date.now()} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="mt-4 text-3xl sm:text-4xl">Your availability</h1>
        </div>
        <form action={adminLogout}>
          <button type="submit" className="btn-ghost">
            Sign out
          </button>
        </form>
      </div>

      {/* ── The calls on the books ── */}
      <section id="calls" className="mt-10 scroll-mt-24">
        <h2 className="text-2xl">Upcoming calls</h2>
        {callNote}
        {!status.configured ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">Calls will be listed here once storage is connected.</p>
        ) : calls.length === 0 ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            None booked. When someone books, the call shows here and its time comes off the booking page.
          </p>
        ) : (
          <>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              Each of these times is off the booking page. Removing a call puts its time back. The grower is not told, so
              let them know yourself.
            </p>
            <ul className="mt-5 divide-y divide-line border-y border-line">
              {calls.map((b) => {
                const off = offTime(b, availability);
                const here = callRef === b.ref;
                const moveNote = here && call ? MOVE_MESSAGES[call] : undefined;
                const clashWith = here && call === "move-clash" && typeof params.with === "string" ? calls.find((c) => c.ref === params.with) : undefined;
                const [slotDate, slotTime] = b.slot.split("T");
                const typedDate = moveNote && /^\d{4}-\d{2}-\d{2}$/.test(typed("mdate")) ? typed("mdate") : slotDate;
                const typedTime = moveNote && /^\d{2}:\d{2}$/.test(typed("mtime")) ? typed("mtime") : slotTime;
                return (
                  /* Keyed on the time too: a moved call is drawn fresh, with its
                     Move panel closed and the new time in its fields. */
                  <li key={`${b.ref}|${b.slot}`} id={`call-${b.ref}`} className="scroll-mt-24 py-4">
                    <p className="font-medium text-bone">{describeSlot(b.slot)}</p>
                    <p className="mt-1 break-words text-sm leading-relaxed text-muted">
                      {b.sessionName}, {money(b.price)} · {b.name} ·{" "}
                      <a href={`mailto:${b.email}`} className={LINK}>
                        {b.email}
                      </a>
                      {b.phone ? (
                        <>
                          {" · "}
                          {telOf(b.phone) ? (
                            <a href={telOf(b.phone)!} className={LINK}>
                              {b.phone}
                            </a>
                          ) : (
                            b.phone
                          )}
                        </>
                      ) : null}{" "}
                      · {b.ref} · {b.paidAt ? "Paid" : "Not paid"}
                    </p>
                    {off === "hours" && b.movedAt ? (
                      // He typed this time himself, after the Move panel said any agreed time will do.
                      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">You moved this call outside your weekly hours.</p>
                    ) : off ? (
                      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-alert">
                        {off === "off" ? <>This call is in time you&rsquo;ve taken off.</> : <>This call is outside your weekly hours.</>} It
                        stays booked unless you move or remove it.
                      </p>
                    ) : null}
                    {here && call === "moved" && (
                      <p role="status" className={statusBox}>
                        Moved to {describeSlot(b.slot)}.{" "}
                        {told === "sent" ? (
                          <>{b.name} has the new time and a new calendar invite, and you have a copy.</>
                        ) : told === "first" ? (
                          // A second press of Move: the first did the move and the email.
                          <>
                            Your first press moved it and emailed {b.name} the new time. If your copy of that email is not in
                            your inbox, tell them yourself: <Reach b={b} />.
                          </>
                        ) : told === "failed" ? (
                          <>
                            The email to {b.name} did not send. Tell them yourself: <Reach b={b} />.
                          </>
                        ) : (
                          <>
                            {b.name} has not been told. Email <Reach b={b} subject={`Your call has moved to ${describeSlot(b.slot)}`} />.
                          </>
                        )}
                        {remindersOn ? " The day-before reminder follows the new time." : ""}
                      </p>
                    )}
                    {/* Only when his email for this booking failed to send. The room's
                        answers normally live in that email and nowhere else. */}
                    {b.mailFailed && b.brief && (
                      <details className="mt-2 rounded-lg border border-alert/50 bg-ink px-4 py-2">
                        <summary className="cursor-pointer py-1.5 text-sm font-semibold text-bone">
                          The email for this booking did not send. Their answers are here. Photos were not kept; ask for them.
                        </summary>
                        <pre className="mt-2 whitespace-pre-wrap break-words pb-2 font-sans text-sm leading-relaxed text-muted">{b.brief}</pre>
                      </details>
                    )}
                    <div className="acts mt-3 flex flex-wrap gap-2">
                      <details className={TWO_STEP} open={Boolean(moveNote)}>
                        <summary className={TWO_STEP_BUTTON}>
                          <span className="group-open:hidden">
                            Move<span className="sr-only"> the call with {b.name}</span>
                          </span>
                          <span className="hidden group-open:inline">Keep the time</span>
                        </summary>
                        <form action={moveBooking} className="mt-3 max-w-xl rounded-xl2 border border-line bg-ink-panel p-4">
                          <input type="hidden" name="ref" value={b.ref} />
                          {moveNote && (
                            <p role="alert" className="mb-3 text-[15px] leading-relaxed text-alert">
                              {moveNote}
                              {call === "move-clash" ? (clashWith ? `: ${describeSlot(clashWith.slot)} with ${clashWith.name}. Pick another.` : ". Pick another.") : ""}
                            </p>
                          )}
                          <p className="text-sm leading-relaxed text-bone">Move the call with {b.name} to:</p>
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <label>
                              <span className="block text-sm text-muted">Date</span>
                              <input type="date" name="date" required min={today} defaultValue={typedDate} className="mt-2 w-full min-w-0 rounded-lg border border-edge bg-ink px-3 py-2.5 text-bone" />
                            </label>
                            <label>
                              <span className="block text-sm text-muted">Time, {AVAILABILITY.timeZoneLabel}</span>
                              <input type="time" name="time" required defaultValue={typedTime} className="mt-2 w-full min-w-0 rounded-lg border border-edge bg-ink px-3 py-2.5 text-bone" />
                            </label>
                          </div>
                          {smtpOn && (
                            <label className="mt-4 flex items-start gap-3 text-sm leading-relaxed text-bone">
                              <input type="checkbox" name="tell" value="yes" defaultChecked={!(moveNote && typed("mquiet") === "1")} className="mt-0.5 h-6 w-6 shrink-0 accent-ember" />
                              Email {b.name} the new time with a new calendar invite. You get a copy.
                            </label>
                          )}
                          <p className="mt-3 text-sm leading-relaxed text-muted">
                            It keeps its reference{b.paidAt ? " and its payment" : ""}.
                            {remindersOn ? " The day-before reminder follows the new time." : ""} Use the time you agreed with
                            them, inside your hours or not.
                          </p>
                          <button type="submit" className="btn-primary mt-4">
                            Move the call
                          </button>
                        </form>
                      </details>
                      <details className={TWO_STEP}>
                        <summary className={TWO_STEP_BUTTON}>
                          <span className="group-open:hidden">
                            Remove<span className="sr-only"> the call with {b.name}</span>
                          </span>
                          <span className="hidden group-open:inline">Keep the call</span>
                        </summary>
                        <form action={cancelBooking} className="mt-3 max-w-xl rounded-xl2 border border-alert/50 bg-ink-panel p-4">
                          <input type="hidden" name="ref" value={b.ref} />
                          <p className="text-[15px] leading-relaxed text-bone">
                            Remove the call with {b.name}, {describeSlot(b.slot)}? Its time goes back on the booking page.{" "}
                            {b.name} is not told, so let them know yourself.
                          </p>
                          {b.paidAt && (
                            <p className="mt-2 text-[15px] leading-relaxed text-bone">
                              They have paid by card. Removing the call does not refund it; refund it in Stripe.
                            </p>
                          )}
                          <button
                            type="submit"
                            className="btn-ghost mt-4 border-alert/60 text-alert hover:border-alert hover:text-alert"
                            aria-label={`Yes, remove the call ${b.ref}, ${describeSlot(b.slot)}`}
                          >
                            Yes, remove this call
                          </button>
                        </form>
                      </details>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {/* The calls he removed, kept with the way to reach each grower (lib/removed.ts). */}
        {removed.length > 0 && (
          <details className="group mt-6" open={Boolean(gone)}>
            <summary className="flex cursor-pointer list-none items-center gap-2 py-1.5 text-sm font-semibold text-bone [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="text-flare transition-transform group-open:rotate-90">
                &#8250;
              </span>
              Removed in the last 30 days ({removed.length})
            </summary>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {removed.map((r) => (
                <li key={r.ref} className="py-3 text-sm leading-relaxed">
                  <p className="text-bone">
                    {describeSlot(r.slot)}
                    <span className="text-muted">
                      {" "}
                      · removed{" "}
                      {new Intl.DateTimeFormat("en-US", { timeZone: AVAILABILITY.timeZone, month: "short", day: "numeric" }).format(r.removedAt)}
                    </span>
                  </p>
                  <p className="mt-1 break-words text-muted">
                    {r.sessionName} · {r.name} · <Reach b={r} /> · {r.ref}
                    {r.paidAt ? " · Paid" : ""}
                  </p>
                  {r.mailFailed && r.brief && (
                    <details className="mt-2">
                      <summary className="cursor-pointer py-1.5 text-sm text-bone">Their answers, kept because the booking email did not send</summary>
                      <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-muted">{r.brief}</pre>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <UnsentMessages />

      {/* ── Setup: what the machinery around the page is doing ──
          Written for the owner, who reads this page. The settings behind each, for
          whoever runs the hosting: a Blob store on the Vercel project
          (BLOB_READ_WRITE_TOKEN), MIGAS_BUSY_ICS_URL, SMTP_HOST and friends,
          MIGAS_NOTIFY_TO. They used to be named in the red text itself. */}
      <section id="setup" className="mt-14 scroll-mt-24">
        <h2 className="text-2xl">Setup</h2>
        {pinIsShort() && (
          <p className="mt-4 max-w-2xl rounded-lg border border-alert/50 bg-ink px-4 py-3 text-sm leading-relaxed text-bone" role="status">
            Your PIN is shorter than six characters. This page lists your callers&rsquo; names, emails and phone numbers,
            and a short PIN can be guessed in about a week even with wrong tries limited. Ask Glazed Web to set a longer one.
          </p>
        )}
        {allOn ? (
          <details className="group mt-2">
            <summary className="flex cursor-pointer list-none items-start gap-2 py-2 text-sm leading-relaxed text-bone [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="text-flare transition-transform group-open:rotate-90">
                &#8250;
              </span>
              <span>
                Everything is on, and your calendar has {plural(feed.blocks, "busy time", "busy times")} in the next three
                months. <span className="text-flare group-open:hidden">Show</span>
              </span>
            </summary>
            {tileList}
          </details>
        ) : (
          tileList
        )}

        {/* ── Card payment, only once a key exists ──
            With no key this is the invoice path and there is nothing to say. With
            a key, he set it himself, so he is told whether the card step is really
            on, in which mode, and what it is still waiting for if it is not. */}
        {pay.keySet && (
          <p
            role="status"
            className={`mt-6 max-w-2xl rounded-lg border bg-ink px-4 py-3 text-sm leading-relaxed ${pay.on && pay.mode === "live" ? "border-line text-bone" : "border-alert/50 text-bone"}`}
          >
            {pay.on
              ? pay.mode === "live"
                ? "Card payment is on. A booking gets a link to pay, and the call shows as Paid here once the money is in."
                : "Card payment is on with a test key. Bookings get a link to pay, but no real card is charged. Set the live key when you are ready."
              : `A Stripe key is set, but card payment is off because it still needs ${pay.missing.join(" and ")}. Until then bookings go out with an invoice, as before.`}
          </p>
        )}

        {/* ── Mail, checked: the tile above only knows mail is set up ── */}
        {smtpOn && notifyReal && (
          <form action={sendTestMail} className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="submit" className="btn-ghost">
              Send a test email
            </button>
            <p className="text-sm text-muted">It goes to {process.env.MIGAS_NOTIFY_TO ?? SITE.email}, the way a booking would.</p>
          </form>
        )}
        {mail === "sent" && (
          <p role="status" className={statusBox}>
            Test email sent. Check the inbox, and the spam folder if it isn&rsquo;t there in a minute.
          </p>
        )}
        {mail === "failed" && (
          <p role="alert" className={alertBox}>
            {mailNote ? (
              <>The test email did not send. The mail server said: {mailNote}. Send that line to Glazed Web.</>
            ) : (
              <>The test email did not send. Try it again, and if it fails again, tell Glazed Web.</>
            )}
          </p>
        )}
      </section>

      {/* ── Time off: the part he manages day to day ──
          His note of 2026-11-16: open 7 AM to 10 PM, and block off the windows he
          is not available, instead of setting availability. One button sets the
          hours; after that this list is the whole job. */}
      <section id="blocks" className="mt-12 scroll-mt-24">
        <h2 className="text-2xl">Time off</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          {openAllWeek
            ? "You're open 7:00 AM to 10:00 PM every day. Block the times you can't take a call and they come off the booking page."
            : "Block a time you can't take a call and it comes off the booking page, inside whatever weekly hours are set below."}{" "}
          Times are {AVAILABILITY.timeZoneLabel}.
        </p>
        {block && (
          <div
            role={block.bad ? "alert" : "status"}
            className={`mt-4 max-w-xl rounded-xl2 border bg-ink-panel p-4 text-[15px] leading-relaxed ${block.bad ? "border-alert/50 text-alert" : "border-ember/50 text-bone"}`}
          >
            <p>
              {block.text}
              {params.block === "invalid" ? (blockNote ? `: ${blockNote}` : ".") : ""}
            </p>
            {params.block === "added" && offCalls.length > 0 && (
              <p className="mt-2 text-alert">
                {offCalls.length === 1 ? "A call is" : `${offCalls.length} calls are`} still booked in time you&rsquo;ve taken off:{" "}
                {named(offCalls)}. Move or remove {offCalls.length === 1 ? "it" : "them"} under Upcoming calls if you can&rsquo;t
                take {offCalls.length === 1 ? "it" : "them"}.
              </p>
            )}
          </div>
        )}

        {timeOff.length > 0 && (
          <ul className="mt-5 max-w-2xl divide-y divide-line border-y border-line">
            {timeOff.map((t) => (
              <li key={t.key} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3">
                <p className="min-w-0 flex-1 basis-56 text-[15px]">
                  <span className="font-medium text-bone">{t.when}</span>
                  <span className="text-muted"> · {t.what}</span>
                </p>
                <form action={removeBlock}>
                  <input type="hidden" name="key" value={t.key} />
                  <button type="submit" className="btn-ghost !px-4 !py-2" aria-label={`Remove the time off: ${t.when}, ${t.what}`}>
                    Remove
                  </button>
                </form>
                {t.days && (
                  <details className="group basis-full">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-2 py-1.5 text-sm text-flare [&::-webkit-details-marker]:hidden">
                      <span aria-hidden className="transition-transform group-open:rotate-90">
                        &#8250;
                      </span>
                      Remove one day instead
                    </summary>
                    <ul className="mb-1 mt-1 divide-y divide-line pl-5">
                      {t.days.map((d) => (
                        <li key={d.key} className="flex items-center justify-between gap-4 py-2 text-[15px] text-bone">
                          {d.when}
                          <form action={removeBlock}>
                            <input type="hidden" name="key" value={d.key} />
                            <button type="submit" className="btn-ghost !px-4 !py-2" aria-label={`Remove the time off on ${d.when} only`}>
                              Remove
                            </button>
                          </form>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* The one place days off are added. A last day takes a run of them, a
            trip or a harvest, in one go. */}
        <form key={timeOff.map((t) => t.key).join(",")} action={addBlock} className="mt-6 grid max-w-2xl gap-x-4 gap-y-3 sm:grid-cols-[1.3fr_1fr_1fr] sm:items-end">
          <label>
            <span className="block text-sm text-muted">Date</span>
            <input type="date" name="date" required min={today} defaultValue={typed("bdate")} className="mt-2 w-full min-w-0 rounded-lg border border-edge bg-ink px-3 py-2.5 text-bone" />
          </label>
          <label>
            <span className="block text-sm text-muted">From</span>
            <input type="time" name="from" defaultValue={typed("bfrom")} className="mt-2 w-full min-w-0 rounded-lg border border-edge bg-ink px-3 py-2.5 text-bone" />
          </label>
          <label>
            <span className="block text-sm text-muted">To</span>
            <input type="time" name="to" defaultValue={typed("bto")} className="mt-2 w-full min-w-0 rounded-lg border border-edge bg-ink px-3 py-2.5 text-bone" />
          </label>
          <label>
            <span className="block text-sm text-muted">Last day, for several in a row</span>
            <input type="date" name="until" min={today} defaultValue={typed("buntil")} className="mt-2 w-full min-w-0 rounded-lg border border-edge bg-ink px-3 py-2.5 text-bone" />
          </label>
          <label className="flex items-center gap-3 text-sm text-bone sm:col-span-2 sm:pb-3">
            <input type="checkbox" name="weekly" value="yes" defaultChecked={typed("bweekly") === "1"} className="h-6 w-6 accent-ember" />
            Every week on this day
          </label>
          <p className="text-sm text-muted sm:col-span-2">Leave From and To empty to take whole days off.</p>
          <button type="submit" className="btn-primary sm:justify-self-end">
            Block this time
          </button>
        </form>

        {/* Two presses: it rewrites all seven days of the weekly hours at once. */}
        {!openAllWeek && (
          <div className="mt-8 flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-6 [&:has(details[open])>p]:hidden">
            <details className="group open:basis-full">
              <summary className={SUMMARY_BUTTON}>
                <span className="group-open:hidden">Open 7 AM to 10 PM, every day</span>
                <span className="hidden group-open:inline">Keep my hours</span>
              </summary>
              <form action={openEveryDay} className="mt-3 rounded-xl2 border border-line bg-ink-panel p-4">
                <p className="text-[15px] leading-relaxed text-bone">
                  This replaces the weekly hours below with 7:00 AM to 10:00 PM on all seven days. Your time off stays as it is.
                </p>
                <button type="submit" className="btn-primary mt-4">
                  Yes, open 7 AM to 10 PM
                </button>
              </form>
            </details>
            <p className="min-w-0 flex-1 basis-64 text-sm text-muted">
              Sets the weekly hours below to 7:00 AM to 10:00 PM, all seven days. Your time off stays as it is.
            </p>
          </div>
        )}
      </section>

      {/* Keyed on what is stored. A press on "Open 7 AM to 10 PM" lands back on this
          page without a full load, and React keeps an input it has already shown:
          the new hours were in the HTML and the old ones stayed on screen (seen
          2026-11-16, Monday still reading 9 to 12 after the press). A new key
          rebuilds the form from what is stored. Time off is not in the key, so
          blocking a day does not wipe hours typed here and not yet saved. */}
      <form
        id="hours"
        key={JSON.stringify([availability.windows, availability.leadDays, availability.horizonDays, rawDraft])}
        action={saveAvailabilityAction}
        className="mt-12 scroll-mt-24"
      >
        <h2 className="text-2xl">Weekly hours</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Times are {AVAILABILITY.timeZoneLabel}, up to two windows a day, each an open
          time and a close time. Leave a day empty and it is off. Calls are offered inside these windows in{" "}
          {AVAILABILITY.stepMinutes}-minute steps.
        </p>
        {saved && (
          <div role="status" className={statusBox}>
            <p>Saved. The booking page offers the new times from its next load.</p>
            {outsideCalls.length > 0 && (
              <p className="mt-2 text-alert">
                {outsideCalls.length === 1 ? "A call is" : `${outsideCalls.length} calls are`} still booked outside these hours:{" "}
                {named(outsideCalls)}. Move or remove {outsideCalls.length === 1 ? "it" : "them"} under Upcoming calls if you
                can&rsquo;t take {outsideCalls.length === 1 ? "it" : "them"}.
              </p>
            )}
          </div>
        )}
        {restored && draft && !error && (
          <p role="status" className={statusBox}>
            You&rsquo;re signed in again, and what you typed is back in the form. It isn&rsquo;t saved yet.
          </p>
        )}
        {error && HOURS_ERRORS.has(error) && (
          <p role="alert" className={alertBox}>
            {MESSAGES[error]}
            {error === "invalid" ? (hoursNote ? `: ${hoursNote}` : ".") : ""}
            {draft ? " What you typed is still in the form below." : ""}
          </p>
        )}
        {/* What each day was when this form was first drawn. A save writes only
            the days changed here, so a tab left open cannot undo hours saved
            elsewhere. Back from a refused save, it is what that form carried,
            not the hours stored by then: those would make every day changed
            elsewhere look like an edit made here. */}
        <input
          type="hidden"
          name="loaded"
          value={
            (draft && loadedIn(rawDraft)) ??
            JSON.stringify({ d: DAY_NAMES.map((_, day) => dayKey(storedField, day)), l: String(availability.leadDays), h: String(availability.horizonDays) })
          }
        />

        {/* A list that stacks, not a table. At 390px the table scrolled sideways: the
            Close column was cut off mid-field and the second window was off screen
            with nothing to say it was there (seen 2026-11-12), on the page he uses
            from a phone. Each day is now two short rows on a phone and one row from
            640px, under the same five headings as before. On a phone each row reads
            "First 9:00 AM to 12:00 PM": the headings are hidden there, and two bare
            times said nothing about which one opens. Under 360px the clock icon
            goes, so the AM and PM fit; tapping the field opens the picker there. */}
        <div className="mt-6">
          <div
            aria-hidden
            className="hidden grid-cols-[7.5rem_repeat(4,minmax(0,1fr))] gap-x-4 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted sm:grid"
          >
            <span>Day</span>
            <span>Open</span>
            <span>Close</span>
            <span>Second open</span>
            <span>Second close</span>
          </div>
          {DAY_NAMES.map((name, day) => (
            <div
              key={name}
              role="group"
              aria-label={name}
              className="grid gap-x-4 gap-y-2 border-t border-line py-3 text-sm sm:grid-cols-[7.5rem_repeat(4,minmax(0,1fr))] sm:items-center"
            >
              <p aria-hidden className="font-medium text-bone">
                {name}
              </p>
              {([0, 1] as const).map((half) => {
                const w = win(day, half);
                const prefix = `w${day}${half === 0 ? "a" : "b"}`;
                const which = half === 0 ? "first" : "second";
                return (
                  <div
                    key={prefix}
                    className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 max-[359px]:grid-cols-[2.6rem_minmax(0,1fr)_auto_minmax(0,1fr)] max-[359px]:gap-1.5 sm:contents"
                  >
                    <span aria-hidden className="text-xs text-muted sm:hidden">
                      {half === 0 ? "First" : "Second"}
                    </span>
                    <input
                      type="time"
                      name={`${prefix}_from`}
                      defaultValue={start(`${prefix}_from`, w?.from ?? "")}
                      aria-label={`${name}, ${which} window opens`}
                      className="w-full min-w-0 rounded-lg border border-edge bg-ink px-2 py-2 text-bone max-[359px]:px-1.5 max-[359px]:[&::-webkit-calendar-picker-indicator]:hidden sm:px-3"
                    />
                    {/* sm:hidden, always: from 640px the wrapper is sm:contents, and a
                        visible span would become a stray cell in the table. */}
                    <span aria-hidden className="text-xs text-muted sm:hidden">
                      to
                    </span>
                    <input
                      type="time"
                      name={`${prefix}_to`}
                      defaultValue={start(`${prefix}_to`, w?.to ?? "")}
                      aria-label={`${name}, ${which} window closes`}
                      className="w-full min-w-0 rounded-lg border border-edge bg-ink px-2 py-2 text-bone max-[359px]:px-1.5 max-[359px]:[&::-webkit-calendar-picker-indicator]:hidden sm:px-3"
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="mt-10 grid max-w-2xl gap-8 sm:grid-cols-2">
          <div className="grid content-start gap-6 sm:col-span-2 sm:grid-cols-2">
            <label>
              <span className="block text-lg text-bone">Lead time, days</span>
              <span className="mt-1 block text-sm text-muted">
                Nothing bookable sooner than this, so intake and photos land first. 0 is today, 1 is tomorrow, 2 is the day after.
              </span>
              <input
                type="number"
                name="leadDays"
                min={0}
                max={30}
                defaultValue={start("leadDays", availability.leadDays)}
                className="mt-3 w-28 rounded-lg border border-edge bg-ink px-4 py-3 text-bone"
              />
            </label>
            <label>
              <span className="block text-lg text-bone">Days offered</span>
              <span className="mt-1 block text-sm text-muted">
                How far ahead the grid reaches. Two weeks looks booked without looking absent.
              </span>
              <input
                type="number"
                name="horizonDays"
                min={1}
                max={60}
                defaultValue={start("horizonDays", availability.horizonDays)}
                className="mt-3 w-28 rounded-lg border border-edge bg-ink px-4 py-3 text-bone"
              />
            </label>
          </div>
        </div>

        <button type="submit" className="btn-primary mt-10">
          Save availability
        </button>
      </form>
    </section>
  );
}
