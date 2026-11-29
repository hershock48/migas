import { toInstant } from "./ics";
import { AVAILABILITY, SESSIONS } from "./site";

/**
 * Slot generation.
 *
 * WHAT THIS IS. Given weekly windows, it produces the next couple of weeks of
 * bookable times as plain data, so the booking form can render them as real radio
 * inputs on the server. That is the reason to generate them here rather than in the
 * browser: the times exist in the HTML, so the form works with JavaScript switched
 * off, and a screen reader gets the same thing a mouse does.
 *
 * THE SEAM THIS FILE SPENT ITS FIRST WEEKS PROMISING IS NOW FILLED. The header used
 * to say, honestly, that a weekly pattern does not know what is already booked and
 * that a calendar feed belongs here. It does now: `slotGrid` takes a
 * RuntimeAvailability whose windows come from the /admin editor (lib/availability.ts)
 * and whose `busy` intervals come from his own calendar's ICS feed (lib/busy.ts). A
 * slot that collides with a calendar event is either shortened to the session that
 * still fits before it, or dropped. Called with no runtime it behaves exactly as it
 * always did — the static windows, nothing busy — which is what keeps it testable
 * with nothing mocked.
 *
 * WHAT WAS STILL TRUE HERE, AND IS NOT NOW: two people submitting the same time four
 * seconds apart both passed, because the feed only knows about a booking once it is
 * on his calendar. The stored bookings close that (lib/bookings.ts, 2026-11-12), and
 * two submitting in the same instant are caught after the save (requestBooking in
 * app/actions.ts, 2026-11-19).
 *
 * ONE GRID FOR ALL THREE SESSION LENGTHS. Slots step every 30 minutes, and each one
 * carries the longest session that still fits inside its window, so 10:30 in a window
 * that closes at noon offers a 90-minute consult and 11:30 does not. Rendering three
 * separate grids and hiding two of them was the first approach and it triples the DOM
 * to say the same thing.
 *
 * TIMEZONES. Every date is computed in AVAILABILITY.timeZone through Intl rather than
 * from the server's own offset, and every rendered time is labelled with the zone.
 * That pairing is deliberate: silently converting to the visitor's browser timezone is
 * how somebody dials in an hour late, and an hour is more expensive than a label.
 *
 * Days are stepped by anchoring each one at 12:00 UTC. Noon UTC is morning across the
 * Americas and evening across Europe and Asia, so adding 24 hours to it always lands
 * on the next calendar day in the target zone whether or not the clocks changed
 * overnight. Anchoring at midnight is the classic form of this bug.
 */

export type Slot = {
  /** Stable value posted by the form, e.g. "2026-08-12T09:30". Local to timeZone. */
  value: string;
  /** "9:30 AM" */
  time: string;
  /** Longest session, in minutes, that fits between here and the end of the window. */
  maxMinutes: number;
  /** The same moment as epoch ms, so the form can show a visitor outside Eastern
   *  time their own clock without doing timezone arithmetic in the browser. */
  startMs: number;
};

export type SlotDay = {
  /** "2026-08-12" */
  date: string;
  /** "Wed" */
  weekday: string;
  /** "Aug 12" */
  label: string;
  slots: Slot[];
};

/** What slotGrid actually renders from: the stored windows plus the calendar feed.
 *  lib/availability.ts assembles one; the default below reproduces the static build. */
export type RuntimeAvailability = {
  windows: readonly { day: number; from: string; to: string }[];
  /** "YYYY-MM-DD" days removed whole: harvests, holidays, travel. */
  blockedDates: readonly string[];
  leadDays: number;
  horizonDays: number;
  /** Busy intervals from his calendar, as epoch ms. */
  busy: readonly { start: number; end: number }[];
  /** Time he has blocked off by hand on /admin. Wall-clock, in timeZone. */
  blocks?: readonly Block[];
};

/**
 * One stretch he is not available, typed on /admin (2026-11-16: "instead of
 * setting availability, I'm just blocking off windows I'm not available").
 * A date, a from and a to, all wall-clock in AVAILABILITY.timeZone. With
 * `weekly` it repeats on that weekday from the date onward. It is compared to
 * slots as minutes of the same local day, so no timezone arithmetic is needed
 * and a clock change cannot move it.
 */
export type Block = { date: string; from: string; to: string; weekly?: boolean };

const weekdayOf = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/** The blocks that apply on one local date, as minute ranges of that day. */
export function blocksOn(date: string, blocks: readonly Block[] = []): { from: number; to: number }[] {
  const dow = weekdayOf(date);
  return blocks
    .filter((b) => (b.weekly ? date >= b.date && weekdayOf(b.date) === dow : b.date === date))
    .map((b) => ({ from: minutes(b.from), to: minutes(b.to) }));
}

const STATIC_RUNTIME: RuntimeAvailability = {
  windows: AVAILABILITY.windows,
  blockedDates: [],
  leadDays: AVAILABILITY.leadDays,
  horizonDays: AVAILABILITY.horizonDays,
  busy: [],
};

const DAY_MS = 86_400_000;

/** Every session length the site offers, longest first. */
const LENGTHS = [...new Set(SESSIONS.map((s) => s.minutes))].sort((a, b) => b - a);

const parts = (d: Date) => {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: AVAILABILITY.timeZone,
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const out: Record<string, string> = {};
  for (const p of f.formatToParts(d)) if (p.type !== "literal") out[p.type] = p.value;
  return out;
};

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
};

const MONTHS: Record<string, string> = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const pad = (n: number) => String(n).padStart(2, "0");

const clock = (mins: number) => {
  const h24 = Math.floor(mins / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${pad(mins % 60)} ${h24 < 12 ? "AM" : "PM"}`;
};

/**
 * The next AVAILABILITY.horizonDays of open times, skipping the lead-time days and any
 * day with no window. `now` is an argument rather than a call to the clock so this is
 * testable. This used to claim "which is the only reason a test for it exists" — there is
 * no test, and no test runner in the repo. The seam is still worth having: passing a fixed
 * `now` is how the staleness of a cached page was measured rather than argued about.
 *
 * THE FIRST DAY IS TODAY'S DATE IN AVAILABILITY.timeZone, plus leadDays. It used to
 * come from the UTC date, which rolls over at 7 PM in Michigan (8 PM in summer). From
 * then until midnight the grid lost its first day, so a time picked from a page loaded
 * at 6:50 PM was refused as "no longer open" when sent at 7:02 (audit, 2026-11-28).
 * Lead time now counts calendar days where he is: 0 is today, 1 is tomorrow.
 */
export function slotGrid(
  now: Date = new Date(),
  runtime: RuntimeAvailability = STATIC_RUNTIME
): SlotDay[] {
  const days: SlotDay[] = [];
  const today = parts(now);
  // Noon UTC on the first offered day. See the header comment for why noon.
  const firstNoon = Date.UTC(Number(today.year), Number(MONTHS[today.month]) - 1, Number(today.day), 12) + runtime.leadDays * DAY_MS;

  // A busy interval blocks a length when the two overlap at all. `start < b.end`
  // rather than <=, so a call may begin the minute a calendar event ends.
  const collides = (startMs: number, endMs: number) =>
    runtime.busy.some((b) => startMs < b.end && endMs > b.start);

  for (let i = 0; i < runtime.horizonDays; i++) {
    const p = parts(new Date(firstNoon + i * DAY_MS));
    const windows = runtime.windows.filter((w) => w.day === WEEKDAY_INDEX[p.weekday]);
    if (windows.length === 0) continue;

    const date = `${p.year}-${MONTHS[p.month]}-${pad(Number(p.day))}`;
    if (runtime.blockedDates.includes(date)) continue;
    // A call may start the minute a block ends, same rule as a calendar event.
    const off = blocksOn(date, runtime.blocks);
    const blocked = (from: number, to: number) => off.some((b) => from < b.to && to > b.from);

    const slots: Slot[] = [];
    for (const w of windows) {
      const close = minutes(w.to);
      for (let t = minutes(w.from); t + LENGTHS[LENGTHS.length - 1] <= close; t += AVAILABILITY.stepMinutes) {
        const value = `${date}T${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
        const startMs = toInstant(value).getTime();
        // A time that has already started is not a time. With a lead of zero
        // days the grid's first day is today, and it used to offer, and accept,
        // this morning's times in the afternoon (review, 2026-11-19).
        if (startMs <= now.getTime()) continue;
        const maxMinutes = LENGTHS.find(
          (m) =>
            t + m <= close &&
            !blocked(t, t + m) &&
            (!runtime.busy.length || !collides(startMs, startMs + m * 60_000))
        );
        if (!maxMinutes) continue;
        slots.push({ value, time: clock(t), maxMinutes, startMs });
      }
    }
    if (slots.length === 0) continue;
    days.push({ date, weekday: p.weekday, label: `${p.month} ${p.day}`, slots });
  }

  return days;
}

/**
 * "Wed, Aug 12 at 9:30 AM Eastern (Michigan)" — one formatter, shared by the form, the
 * confirmation and the notification, so the three can never disagree about when the
 * call is.
 */
export function describeSlot(value: string): string {
  const [date, time] = value.split("T");
  if (!date || !time) return value;
  const [y, m, d] = date.split("-").map(Number);
  const p = parts(new Date(Date.UTC(y, m - 1, d, 12)));
  return `${p.weekday}, ${p.month} ${p.day} at ${clock(minutes(time))} ${AVAILABILITY.timeZoneLabel}`;
}
