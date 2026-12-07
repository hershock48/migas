"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { requestBooking } from "@/app/actions";
import { BOOKING_CAPS, EMPTY, PHONE_WRONG, PHOTO_LIMITS, capMessage, phoneLooksReal, type FormState } from "@/lib/forms";
import { scrollBehavior } from "@/lib/scroll";
import { AVAILABILITY, CALL_HOW, INTAKE, MOVE_NOTICE, PATREON, REFUND_RULE, SESSIONS, money } from "@/lib/site";
import type { SlotDay } from "@/lib/slots";

/**
 * The booking flow. This is the thing the client actually asked for — "a calendar like
 * Calendly but make the whole experience better" — so it is worth being precise about
 * what "better" means here, and about what this deliberately is not.
 *
 * WHAT IT DOES THAT AN OFF-THE-SHELF SCHEDULER DOES NOT.
 *
 * It asks the right eight questions. Stage, canopy, media, feed, lights, nutrients,
 * runoff, and what you want out of the call — the questions he would otherwise spend
 * the first twenty minutes of a paid call asking. Every scheduling tool has a text box;
 * none of them knows what to put in it. That list is the product, and it lives in
 * lib/site.ts so he can rewrite it without touching a component.
 *
 * It takes photos, and it makes them work. A picture of the canopy is worth more than
 * any answer above, and a photo off a phone is 3–8 MB — enough to blow the request-body
 * ceiling on a serverless function. So the browser decodes and downscales each one to
 * 1600px before it ever leaves the device (see `downscale`), which turns a 6 MB upload
 * into roughly 400 KB. If the decode fails — HEIC on a browser that cannot read it —
 * the original goes instead and the server rejects it with a sentence a human can act
 * on, rather than a 413.
 *
 * It works with JavaScript off. The steps are real fieldsets in one real form posting
 * to a server action; the wizard is CSS hiding the steps this component is not showing.
 * With no script, a <noscript> stylesheet un-hides all of them and it becomes one long
 * form that submits and validates properly. That ordering matters: the enhancement adds
 * the wizard, it is not what makes the form function.
 *
 * WHAT IT IS NOT, and no amount of care changes this.
 *
 * (Dated. Both paragraphs below were true when written. Since 2026-08-27 lib/busy.ts
 * reads his calendar back and closes taken times, and since 2026-11-04 a card step
 * exists behind STRIPE_SECRET_KEY, off until the processor question in lib/pay.ts is
 * settled. The `cardPayment` prop is how this component knows which world it is in.
 * Since 2026-11-19 two people taking the same 9am in the same instant are caught as
 * well: see the check after the save in requestBooking, app/actions.ts.)
 *
 * It is not a calendar. It does not know what is already booked, it does not sync, and
 * it does not stop two people taking the same 9am four seconds apart. Slots come from a
 * weekly pattern in lib/site.ts. Hand-writing real availability is how you get
 * double-booked, and the seam for a calendar feed is lib/slots.ts.
 *
 * It does not take a card, on purpose. Stripe's published restricted-business list
 * prohibits "Courses and information on cultivating marijuana", and Calendly, Acuity and
 * Setmore all settle through Stripe, Square or PayPal. Until it is known which processor
 * will underwrite him, a checkout built here is work done against a guess.
 *
 * ONE MORE TRAP, WORTH THE PARAGRAPH. None of these inputs uses `required`. A `required`
 * field inside a hidden fieldset cannot be focused, so the browser refuses to submit and
 * reports "An invalid form control is not focusable" to a console nobody has open — the
 * form simply stops working, with no visible reason. Validation is `aria-required` plus a
 * check per step here, and the same rules again on the server, where they are load-bearing.
 */

type Props = {
  days: SlotDay[];
  /** A session slug already chosen on the way in, from `?session=` on the link. The
   *  page checks it against SESSIONS before passing it, so it is a real slug or absent. */
  initialSession?: string;
  /** Whether the card step is switched on (payConfigured in lib/pay.ts). Read on the server
   *  and passed down, so the copy can say what will actually happen instead of
   *  describing both outcomes with an "if" a visitor has no way to resolve. */
  cardPayment?: boolean;
  /** Whether outgoing mail is switched on, so the form only promises an invite
   *  when one will be sent. The reminder is promised after the send, by the
   *  server, because a call booked less than a day ahead gets none. */
  mailOn?: boolean;
};

// "Your room" was cut to "Your ro…" in the stepper on a 320 px phone.
const STEPS = ["Session", "Room", "Time", "Details"];

/** A photo on the form: the file the form will send, its thumbnail, whether this
 *  device could not make it smaller, and the picked original's name, size and
 *  date, so picking the same photo again is noticed. */
type Photo = { file: File; url: string; stuck: boolean; key: string };
const keyOf = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

export default function Booking({ days, initialSession, cardPayment = false, mailOn = false }: Props) {
  /* SENT BY HAND, NOT BY THE FORM: see onSubmit. `posted` is the answer to a
     native post, which only happens with no script; `sent` is the answer to a
     send made by onSubmit. Everything below reads `state`, the one that exists. */
  const [posted, action] = useActionState(requestBooking, EMPTY);
  const [sent, setSent] = useState<FormState | null>(null);
  const state = sent ?? posted;
  const [sending, setSending] = useState(false);
  /* How many sends in a row got no answer at all: the connection dropped, or
     the server failed before it could reply. The form and every answer stay. */
  const [lost, setLost] = useState(0);
  /* The last send was answered, but another send of this booking was being
     saved at the same moment (FormState.unsure). Handled like a lost answer,
     with its own sentence. */
  const [unsure, setUnsure] = useState(false);
  /* One id for this booking, made at its first send and kept until it is done,
     so a send repeated after a lost answer is recognised (requestBooking). It
     is kept in the draft too, or a reload made the next send a new booking. */
  const attemptRef = useRef("");
  /* Set before the send starts. `sending` only changes at the next render, so
     two presses in one moment both posted (review, 2026-11-28). */
  const sendingRef = useRef(false);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLParagraphElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  /* A SESSION PICKED ON THE WAY IN IS KEPT. Every "Book Half hour" and "Book Full hour"
     button on the site linked to plain /consulting#book, so the choice the visitor had
     just made was dropped on arrival and step 1 asked them to make it again, with
     nothing selected. Now the link carries the slug, the radio renders checked (on the
     server too, so this holds with no script), and the wizard opens on the room
     questions with a summary line that says what was picked and offers Change. */
  const [step, setStep] = useState(initialSession && !state.values ? 1 : 0);
  const [session, setSession] = useState(state.values?.session ?? initialSession ?? "");
  const [slot, setSlot] = useState(state.values?.slot ?? "");
  const [activeDay, setActiveDay] = useState(0);
  const [photos, setPhotos] = useState<Photo[]>([]);
  /* Which photos a pick over the limit left out. Said, not done silently. */
  const [photoNote, setPhotoNote] = useState("");
  /* Whether this browser can rewrite the file input (DataTransfer). Found after
     mount; without it a pick replaces the last one, as it always did. */
  const [canEditPhotos, setCanEditPhotos] = useState(false);
  /* The visitor's own timezone, read after mount so the server's HTML and the
     first render agree. */
  const [zone, setZone] = useState("");
  /* Answers brought back from this tab's draft after the page was left. */
  const [restored, setRestored] = useState<"" | "typed" | "photos">("");
  /* One error map, written by three things: the step check, the server, and the visitor
     fixing a field. It has to be one map — the first version merged a client map over a
     server map, and a server error the visitor had already corrected had nothing to clear
     it, so it sat under a filled-in field indefinitely.

     SEEDED FROM THE SERVER, which is what makes the no-JavaScript path actually work
     rather than merely submit. The server's messages used to arrive only through the
     effect below, and effects do not run without a script — so with JS off a rejected
     submit rendered every input's `defaultValue` back correctly and not one error
     message, nor a single aria-invalid. The visitor got "Something above needs fixing"
     and no indication of what or where. Worst case was the slot message, whose own
     comment in actions.ts says it exists specifically for the no-JS path: unreachable
     by the only visitor it was written for. MiniForm reads state.errors during render
     and was right all along. The effect stays for subsequent submits with JS on, where
     the component never remounts. */
  const [errors, setErrors] = useState<Record<string, string>>(state.errors ?? {});
  const [resizing, setResizing] = useState(false);
  const [touched, setTouched] = useState(false);

  /* The values the history and draft handlers read when they fire, which is
     after the render that set up their closure. */
  const live = useRef({ step, session, slot, photos, done: false, lost, unsure });
  live.current = { step, session, slot, photos, done: state.status === "done", lost, unsure };

  /* A link that names a session while the wizard is already open (the price
     cards, the header) changes the session and nothing else. The wizard used
     to be keyed on the session by the page, so any such link, and the header's
     "Book a call", which names none, threw away every answer and photo, and
     after a booking erased the confirmation with its reference. */
  useEffect(() => {
    if (initialSession && SESSIONS.some((s) => s.slug === initialSession)) setSession(initialSession);
  }, [initialSession]);

  const chosen = SESSIONS.find((s) => s.slug === session);

  /* Clear a field's error the moment it is touched, rather than at the next Continue.
     Delegated to the form so it covers every input, select and textarea inside it —
     including the ones the intake generates from data, which no per-field handler would
     stay in step with. React's change events bubble, so one listener is enough. */
  function clearOn(e: React.SyntheticEvent) {
    const t = e.target as HTMLInputElement | null;
    const key = t?.name;
    if (!key) return;
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const { [key]: _gone, ...rest } = prev;
      return rest;
    });
    keepDraft();
  }

  /* A slot is only offerable if the chosen session fits in the remainder of its window.
     Nothing is disabled until a session is picked, so the grid never looks broken. */
  const fits = (max: number) => !chosen || max >= chosen.minutes;

  const openCount = useMemo(
    () => days.reduce((n, d) => n + d.slots.filter((s) => fits(s.maxMinutes)).length, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, chosen?.minutes]
  );

  /* The first time that fits, said on step 1. A count of open times sat above
     the form on every step ("72 times open") and read as an empty diary; this
     answers the question the count was standing in for. */
  const firstOpen = useMemo(() => {
    for (const d of days) {
      const s = d.slots.find((x) => fits(x.maxMinutes));
      if (s) return readable(s.value, days);
    }
    return "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, chosen?.minutes]);

  /* THE VISITOR'S OWN CLOCK, BESIDE EACH TIME, when it reads differently. The FAQ
     says calls run outside Michigan, and a grower in California had to convert
     every time in their head. Eastern stays the time the page states and labels;
     this is a labelled second reading, never a silent conversion. Compared by
     clock reading, not zone name: New York and Toronto show nothing extra. */
  const yours = useMemo(() => {
    const at = new Map<string, string>();
    let name = "";
    if (!zone) return { at, name };
    try {
      const clock = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" });
      const date = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" });
      for (const d of days) {
        for (const s of d.slots) {
          if (typeof s.startMs !== "number") continue;
          // Newer browsers put a narrow space before AM and PM.
          const time = clock.format(s.startMs).replace(/\s+/g, " ");
          const p = Object.fromEntries(date.formatToParts(s.startMs).map((x) => [x.type, x.value]));
          const sameDay = `${p.year}-${p.month}-${p.day}` === d.date;
          if (sameDay && time === s.time) continue;
          at.set(s.value, sameDay ? time : `${p.weekday} ${time}`);
        }
      }
      if (at.size) {
        for (const timeZoneName of ["longGeneric", "long"] as const) {
          try {
            name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName }).formatToParts(Date.now()).find((x) => x.type === "timeZoneName")?.value ?? "";
          } catch {
            name = "";
          }
          if (name) break;
        }
      }
    } catch {
      at.clear();
    }
    return { at, name: name || zone };
  }, [days, zone]);

  /* Move focus with the step, or a keyboard visitor stays parked on a button that just
     vanished. Only after the first interaction, so landing on the page does not yank
     the viewport. */
  useEffect(() => {
    if (!touched) return;
    headingRef.current?.focus();
    formRef.current?.scrollIntoView({ block: "start", behavior: scrollBehavior() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  /* Focus as well as scroll: the panel mounts with its text already inside, and a live
     region that arrives that way is not announced. Focus is what gets it read. */
  useEffect(() => {
    if (state.status !== "done") return;
    dropDraft();
    doneRef.current?.focus({ preventScroll: true });
    doneRef.current?.scrollIntoView({ block: "start", behavior: scrollBehavior() });
  }, [state.status]);

  /* The day on show must have a time that fits. After the calendar is drawn
     again a day can be gone, and the first day can hold only half hours while
     a full hour is chosen: either way the visitor was looking at nothing, or
     at a grid of greyed-out times. */
  useEffect(() => {
    const opens = (i: number) => !!days[i]?.slots.some((s) => fits(s.maxMinutes));
    if (opens(activeDay)) return;
    const first = days.findIndex((_, i) => opens(i));
    if (first >= 0) setActiveDay(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, chosen?.minutes]);

  /* Thumbnails are freed when they are removed, and the rest when the form goes.
     Freeing every old one whenever the list changed broke the ones still shown,
     once a second pick could add to the first. */
  useEffect(() => () => live.current.photos.forEach((p) => URL.revokeObjectURL(p.url)), []);

  /* ── Back and Forward, and answers that outlive the page ─────────────────

     THE PHONE'S BACK GESTURE LEFT THE PAGE. The steps added no history entry,
     so Back on step 2 went to whatever page came before, and Forward brought
     the wizard back on step 1 with every answer gone (audit, 2026-11-28). Now
     each Continue adds an entry carrying its step, Back and Forward move
     between steps, and the in-page Back walks the same history, so the two
     never disagree. Each entry also records the step the wizard opened on
     (bkBase), because below that there is no entry of ours and going back
     would leave the page.

     Next keeps its own state in each entry: its pushState copies that in, and
     a router refresh rewrites the entry without ours, which the [days] effect
     puts back. Typed answers, the session and the time are kept in this tab's
     sessionStorage as they change, and come back if the page is left and
     returned to. Photos cannot be kept, and the note says so. */
  const baseRef = useRef(step);
  /* An in-page step back on its way through history: the step it is going to. */
  const pendingRef = useRef<number | null>(null);

  function writeEntry(push: boolean, at: number) {
    try {
      /* Next's own state is kept in the entry. This runs before Next wraps
         history.replaceState (a child's effect runs before its parent's), and an
         entry without Next's state makes Back reload the whole page. */
      const data = { ...(window.history.state as object | null), bkStep: at, bkBase: baseRef.current };
      if (push) window.history.pushState(data, "");
      else window.history.replaceState(data, "");
    } catch {
      // A browser that refuses history writes still moves between steps.
    }
  }

  /* Arriving on a step from history, and moving focus to it. After the visitor's
     own Back or Forward, drop the leaving step's errors as goTo does; a move this
     code started has already set the errors it wants shown. */
  function arrive(at: number, byVisitor: boolean) {
    const target = Math.max(0, Math.min(at, STEPS.length - 1));
    if (target === live.current.step) return;
    setTouched(true);
    if (byVisitor) setErrors(withStepErrors(live.current.step, {}));
    setStep(target);
  }

  /** Any move to another step that is not Continue: Back, the stepper, Change,
   *  or a refused send. Backwards goes through history; forwards adds entries. */
  function goToStep(target: number) {
    const from = live.current.step;
    if (target === from) return;
    if (target > from) {
      for (let s = from + 1; s <= target; s++) writeEntry(true, s);
      setStep(target);
      return;
    }
    const onOurs = (window.history.state as { bkStep?: unknown } | null)?.bkStep === from;
    if (onOurs && from > baseRef.current) {
      pendingRef.current = target;
      window.history.back();
      return;
    }
    // The step the wizard opened on: nothing of ours is behind it, so move in place.
    baseRef.current = Math.min(baseRef.current, target);
    writeEntry(false, target);
    setStep(target);
  }

  useEffect(() => {
    let canEdit = false;
    try {
      canEdit = Boolean(new DataTransfer());
    } catch {
      canEdit = false;
    }
    setCanEditPhotos(canEdit);
    try {
      setZone(Intl.DateTimeFormat().resolvedOptions().timeZone || "");
    } catch {
      setZone("");
    }

    /* Photos the browser put back on the input by itself, coming back to the
       page. The form showed none and said to add them again, then sent them
       past its own checks (review, 2026-11-28). They are taken in like a pick. */
    const input = photoInputRef.current;
    const back = Array.from(input?.files ?? []);
    if (input && back.length) void takePhotos(input, back, canEdit);

    // Bring back this tab's answers, unless the server has just rendered its own.
    let at = live.current.step;
    let base = at;
    const draft = posted.values || posted.status === "done" ? null : readDraft();
    if (draft && formRef.current) {
      let typed = false;
      for (const [name, value] of Object.entries(draft.fields)) {
        const el = formRef.current.elements.namedItem(name);
        if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) continue;
        if (el instanceof HTMLSelectElement && !Array.from(el.options).some((o) => o.value === value)) continue;
        el.value = value;
        typed = true;
      }
      // A session named on the link that brought them here wins over the draft's.
      const kept = SESSIONS.some((s) => s.slug === draft.session) ? draft.session : "";
      const picked = initialSession ?? kept;
      if (picked) setSession(picked);
      const minutes = SESSIONS.find((s) => s.slug === picked)?.minutes ?? 0;
      // A time that is no longer offered, or too short for the session, is dropped.
      const dayOf = days.findIndex((d) => d.slots.some((s) => s.value === draft.slot && s.maxMinutes >= minutes));
      if (dayOf >= 0) {
        setSlot(draft.slot);
        setActiveDay(dayOf);
      }
      if (typed || (kept && !initialSession) || dayOf >= 0) setRestored(draft.photos > 0 && !back.length ? "photos" : "typed");
      /* A send with no answer is still the same booking after a reload. Without
         its id the next send booked a second call (review, 2026-11-28). With it,
         the next send is a retry and finds the first one if it arrived. */
      if (draft.attempt) attemptRef.current = draft.attempt;
      if (draft.lost > 0) {
        setLost(draft.lost);
        setUnsure(draft.unsure);
      }
      // Back on the step its history entry names, but never past a step that has lost its answer.
      const h = window.history.state as { bkStep?: unknown; bkBase?: unknown } | null;
      if (typeof h?.bkStep === "number") {
        const named = Math.max(0, Math.min(h.bkStep, STEPS.length - 1));
        at = !picked ? 0 : dayOf < 0 ? Math.min(named, 2) : named;
        base = typeof h.bkBase === "number" ? Math.min(h.bkBase, at) : at;
      }
    }
    baseRef.current = base;
    writeEntry(false, at);
    if (at !== live.current.step) setStep(at);

    const onPop = (e: PopStateEvent) => {
      const s = (e.state as { bkStep?: unknown } | null)?.bkStep;
      const b = (e.state as { bkBase?: unknown } | null)?.bkBase;
      if (live.current.done) {
        // The form is gone. Back leaves the page instead of stepping through
        // entries that now show nothing different.
        if (typeof s === "number" && typeof b === "number") window.history.go(b - s - 1);
        return;
      }
      const pending = pendingRef.current;
      if (pending !== null) {
        // Walk on past entries that are not ours, and past steps after the one asked for.
        if (typeof s !== "number" || (s > pending && s > baseRef.current)) {
          window.history.back();
          return;
        }
        pendingRef.current = null;
        if (s > pending) {
          // The step the wizard opened on, and the step asked for is before it.
          baseRef.current = pending;
          writeEntry(false, pending);
          arrive(pending, false);
          return;
        }
        arrive(s, false);
        return;
      }
      if (typeof s === "number") arrive(s, true);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* A router refresh (a refused time redraws the calendar) rewrites the current
     history entry without our step. Put it back. */
  useEffect(() => {
    const h = window.history.state as { bkStep?: unknown } | null;
    if (typeof h?.bkStep !== "number") writeEntry(false, live.current.step);
  }, [days]);

  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* A send still on its way counts as lost here: a phone that drops the page
     before the answer comes back brings it back with the next send a retry. */
  function saveDraft() {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    const form = formRef.current;
    if (!form || live.current.done) return;
    const fields: Record<string, string> = {};
    for (const el of Array.from(form.elements) as HTMLInputElement[]) {
      if (!el.name || el.name === "_trap" || ["file", "radio", "hidden", "submit", "button"].includes(el.type)) continue;
      if (el.value) fields[el.name] = el.value;
    }
    const inFlight = sendingRef.current;
    writeDraft({
      session: live.current.session,
      slot: live.current.slot,
      fields,
      photos: live.current.photos.length,
      attempt: attemptRef.current,
      lost: live.current.lost + (inFlight ? 1 : 0),
      unsure: !inFlight && live.current.unsure,
    });
  }
  function keepDraft() {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(saveDraft, 250);
  }
  useEffect(() => {
    keepDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, slot, photos.length]);

  /* A rejected submit lands the visitor on the step that has the problem rather than
     leaving a red message four screens away from the field it belongs to. After the
     effect above that writes the first history entry, so the move is recorded. */
  useEffect(() => {
    if (state.status !== "error" || !state.errors) return;
    const found = state.errors;
    setErrors(found);
    const keys = Object.keys(found);
    if (!keys.length) return;
    setTouched(true);
    const first = Math.min(...keys.map(owner));
    /* A refusal about the step on screen (an address with two calls booked, on
       the last step) moved nothing: the field and its message sat above the
       screen and focus stayed where it was (review, 2026-11-28). The field is
       brought into view and focused, so its message is read with it. */
    if (first === live.current.step) focusField(fieldsOf(first).find((k) => found[k]) ?? keys.find((k) => owner(k) === first)!);
    else goToStep(first);
    /* The time went while they were filling this in. Unpick it and draw the
       calendar again from the server, so the time that was just refused is
       not still on offer, and not still selected for Continue to wave through. */
    if (state.errors.slot && /no longer open/.test(state.errors.slot)) {
      setSlot("");
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  /* ── Photos ──────────────────────────────────────────────────────────────── */

  /* A SECOND PICK ADDS TO THE FIRST. Each pick replaced the last, so a grower
     taking photos in the room, one camera shot per pick, could attach only the
     last one, and a pick of six kept four without a word (audit, 2026-11-28).
     The kept files are written back to the input, which is still what the form
     sends, so this stays progressive. */
  function onPickPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    void takePhotos(e.currentTarget, Array.from(e.currentTarget.files ?? []), canEditPhotos);
  }

  /* How many picks are still being made smaller. A pick adds to the list as it
     is when that pick is done, not as it was when it began: a pick made while
     another was still shrinking wrote back the older list, and the other pick's
     photos vanished without a word (review, 2026-11-28). */
  const picking = useRef(0);

  /** The list on show, set here at once: the next pick to finish, or a Remove,
   *  may come before the render that carries it. */
  function showPhotos(next: Photo[]) {
    live.current.photos = next;
    setPhotos(next);
  }

  /** Photos onto the form: a pick, or files the browser put back on the input. */
  async function takePhotos(input: HTMLInputElement, picked: File[], adding: boolean) {
    setPhotoNote("");
    if (!picked.length) {
      // Some browsers empty the input when the picker is cancelled. Put back what was there.
      const kept = live.current.photos;
      if (!kept.length || !putOnInput(input, kept.map((p) => p.file))) {
        kept.forEach((p) => URL.revokeObjectURL(p.url));
        showPhotos([]);
        setErrors(({ photos: _gone, ...rest }) => rest);
      }
      return;
    }
    /* EVERY EXIT FROM HERE HAS TO CLEAR `resizing`, because the submit button is disabled
       while it is true. Without the finally, one throw in this function left "Resizing…"
       on screen and the button dead for the rest of the visit — the form could not be
       submitted at all, and reloading loses everything typed. Two real ways to throw:
       DataTransfer does not exist on older iOS Safari and `input.files` is not settable
       there, and a corrupt or unsupported image can fail mid-downscale. Neither is worth
       a dead form, and neither actually needs to stop the submit: the originals are
       already on the file input, so the post still carries them and the server rejects
       anything oversized with a message the visitor can read. */
    picking.current += 1;
    setResizing(true);
    try {
      // A photo already on the form, picked again, is not made smaller again.
      const shown = live.current.photos;
      const wanted = adding ? picked.filter((f) => !shown.some((p) => p.key === keyOf(f))) : picked;
      const fresh: { from: File; photo: Photo }[] = [];
      for (const f of wanted.slice(0, PHOTO_LIMITS.count)) {
        // Per file, so one image that will not decode does not cost the others theirs.
        let out = f;
        try {
          out = await downscale(f);
        } catch {
          out = f;
        }
        fresh.push({ from: f, photo: { file: out, url: URL.createObjectURL(out), stuck: out === f && f.size >= 900_000, key: keyOf(f) } });
      }
      // The list as it is now. Another pick may have finished meanwhile, or a photo been removed.
      const kept = adding ? live.current.photos : [];
      const again = adding ? picked.filter((f) => kept.some((p) => p.key === keyOf(f))).map((f) => f.name) : [];
      const adds = fresh.filter((x) => !kept.some((p) => p.key === x.photo.key));
      const taken = adds.slice(0, Math.max(0, PHOTO_LIMITS.count - kept.length));
      const left = [...adds.slice(taken.length).map((x) => x.from), ...wanted.slice(PHOTO_LIMITS.count)].map((f) => f.name);
      fresh.filter((x) => !taken.includes(x)).forEach((x) => URL.revokeObjectURL(x.photo.url));
      const merged = [...kept, ...taken.map((x) => x.photo)];
      let next: Photo[];
      if (putOnInput(input, merged.map((p) => p.file))) {
        next = merged;
        if (!adding) live.current.photos.forEach((p) => URL.revokeObjectURL(p.url));
        setPhotoNote(
          [
            again.length ? `${listOf(again)} ${again.length === 1 ? "is" : "are"} on the form already.` : "",
            left.length ? `The form takes ${PHOTO_LIMITS.count} photos, so ${listOf(left)} ${left.length === 1 ? "was" : "were"} left out.` : "",
          ].filter(Boolean).join(" ")
        );
      } else {
        // No DataTransfer here. The input keeps what the browser put on it, all of it.
        live.current.photos.forEach((p) => URL.revokeObjectURL(p.url));
        taken.forEach((x) => URL.revokeObjectURL(x.photo.url));
        next = Array.from(input.files ?? []).map((f) => ({ file: f, url: URL.createObjectURL(f), stuck: f.size >= 900_000, key: keyOf(f) }));
      }
      showPhotos(next);
      const problem = photoProblem(next);
      setErrors(({ photos: _gone, ...rest }) => (problem ? { ...rest, photos: problem } : rest));
    } finally {
      picking.current -= 1;
      if (picking.current === 0) setResizing(false);
    }
  }

  function removePhoto(url: string) {
    const input = photoInputRef.current;
    const list = live.current.photos;
    const gone = list.find((p) => p.url === url);
    const next = list.filter((p) => p !== gone);
    if (!input || !gone || !putOnInput(input, next.map((p) => p.file))) return;
    URL.revokeObjectURL(gone.url);
    showPhotos(next);
    setPhotoNote("");
    const problem = photoProblem(next);
    setErrors(({ photos: _gone, ...rest }) => (problem ? { ...rest, photos: problem } : rest));
    input.focus();
  }

  /* What the form will send is what is on the input, and a browser can fill that
     by itself when the page is returned to. So the checks read the input, with
     what is known about each photo from when it was taken in. */
  function sentPhotos(): Photo[] {
    const files = Array.from(photoInputRef.current?.files ?? []);
    return files.map((f) => live.current.photos.find((p) => keyOf(p.file) === keyOf(f)) ?? { file: f, url: "", stuck: f.size >= 900_000, key: keyOf(f) });
  }

  /* ── Step gating ─────────────────────────────────────────────────────────── */

  function validate(which: number): Record<string, string> {
    const fd = new FormData(formRef.current!);
    const get = (k: string) => String(fd.get(k) ?? "").trim();
    const bad: Record<string, string> = {};
    if (which === 0 && !get("session")) bad.session = "Pick a session type.";
    if (which === 1) {
      for (const q of INTAKE) {
        const v = get(q.id);
        const cap = q.type === "textarea" ? BOOKING_CAPS.text : BOOKING_CAPS.line;
        if (q.required && !v) bad[q.id] = REQUIRED;
        else if (v.length > cap) bad[q.id] = capMessage(cap);
      }
      // While a pick is still shrinking, the input holds the originals for a moment.
      const problem = photoProblem(picking.current > 0 ? live.current.photos : sentPhotos());
      if (problem) bad.photos = problem;
    }
    if (which === 2 && !get("slot")) bad.slot = "Pick a time.";
    if (which === 3) {
      // Lengths first, so a pasted page never reaches the patterns.
      if (get("name").length > BOOKING_CAPS.name) bad.name = capMessage(BOOKING_CAPS.name);
      else if (get("name").length < 2) bad.name = "Your name, so we know who we are talking to.";
      if (get("email").length > BOOKING_CAPS.email) bad.email = capMessage(BOOKING_CAPS.email);
      else if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(get("email")))
        bad.email = "An email address we can send the invite to.";
      if (get("phone").length > BOOKING_CAPS.phone) bad.phone = capMessage(BOOKING_CAPS.phone);
      else if (get("phone") && !phoneLooksReal(get("phone"))) bad.phone = PHONE_WRONG;
      for (const k of ["company", "heard"] as const) if (get(k).length > BOOKING_CAPS[k]) bad[k] = capMessage(BOOKING_CAPS[k]);
    }
    return bad;
  }

  /* REPLACING THE MAP THREW AWAY THE ONLY MESSAGE THAT MATTERED. `setErrors(bad)` on every
     Continue wiped the whole map, and `validate` cannot reproduce two of the server's
     errors: the photo size check (it never looks at files) and slotIsBookable. So the
     sequence was: submit, server rejects a 6MB photo, the effect drops the visitor on step
     2 and shows "…too large. Keep photos under 3 MB each.", the visitor reads it and
     presses Continue — and the message disappears at the exact moment they act on it,
     because validate(1) returned {}. They walk to the end and get rejected identically.
     A blanket merge is not the fix either; the comment on the state above records why.
     Instead each step drops exactly the keys it actually re-checks and leaves the rest,
     so a corrected field clears itself and a server error the client cannot re-derive
     survives until the server says otherwise. */
  const checkedBy = (which: number): string[] =>
    which === 0 ? ["session"]
    : which === 1 ? INTAKE.map((q) => q.id)
    : which === 2 ? ["slot"]
    : ["name", "email", "phone", "company", "heard"];

  const withStepErrors = (which: number, bad: Record<string, string>) =>
    (prev: Record<string, string>) => {
      const own = new Set(checkedBy(which));
      const kept = Object.fromEntries(Object.entries(prev).filter(([k]) => !own.has(k)));
      return { ...kept, ...bad };
    };

  /* Bring a field with a problem into view and give it focus. On a phone the room
     step is eleven fields tall: a skipped one sat above the screen, focus stayed on
     the button, and Continue looked dead. */
  function focusField(key: string) {
    requestAnimationFrame(() => {
      const form = formRef.current;
      const el =
        (key === "slot" ? form?.querySelector<HTMLElement>('fieldset.bk-day:not(.bk-hide) input[name="slot"]:not([disabled])') : null) ??
        form?.querySelector<HTMLElement>(`[name="${key}"]:not([disabled])`);
      if (!el) return;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "center", behavior: scrollBehavior() });
    });
  }

  function next() {
    setTouched(true);
    const bad = validate(step);
    setErrors(withStepErrors(step, bad));
    if (Object.keys(bad).length) {
      focusField(Object.keys(bad)[0]);
      return;
    }
    const to = Math.min(step + 1, STEPS.length - 1);
    writeEntry(true, to);
    setStep(to);
    setRestored("");
  }

  function back() {
    goTo(step - 1);
  }

  /* Back to any finished step, from the stepper or a Change link. Changing the session
     from step 4 used to take three Backs and three Continues. Only backwards: a step
     ahead has not been checked yet, and Continue is what checks it. */
  function goTo(target: number) {
    if (target < 0 || target >= step) return;
    setTouched(true);
    // Only the step being left, so stepping back does not also erase the server's word on
    // photos or a slot that is no longer bookable.
    setErrors(withStepErrors(step, {}));
    goToStep(target);
  }

  /* THE HIDDEN SUBMIT BUTTON IS STILL THE FORM'S DEFAULT BUTTON. `.bk-hide` is display:
     none, and per the HTML implicit-submission rules a default button that is merely
     hidden — as opposed to disabled — is still clicked when Enter is pressed in a field.
     Confirmed in a browser: typing into "Lights" on step 2 of 4 and pressing Enter fired
     a real POST and came back with ten validation errors. The recoverable case is that;
     the one that is not recoverable is a form already filled in correctly, where Enter
     pressed while re-editing an earlier step sends the booking — two emails and a
     calendar invite — carrying the half-typed value the visitor was in the middle of.
     Enter on a non-final step means "next", so that is what it does now. TEXTAREA keeps
     its newline, and BUTTON keeps its own activation. */
  function onKeyDown(e: React.KeyboardEvent<HTMLFormElement>) {
    if (e.key !== "Enter" || step === STEPS.length - 1) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "TEXTAREA" || tag === "BUTTON") return;
    e.preventDefault();
    next();
  }

  /* The last step's fields were never checked before the round trip: validate(3) existed
     but nothing called it, because Continue is the only caller and it stops rendering on
     the last step. It also held the corrected first-person wording while the server kept
     the old "he" copy. Every step is checked now, because the photos and the time can
     change after their step was passed (a draft brought back, a time redrawn). */
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    /* SENT BY HAND, NOT BY THE FORM. React 19 resets a form after every action
       it runs through <form action>, including one the server refused. The
       text boxes came back, because they are re-fed from state.values. The
       five dropdowns went back to "Choose one" and the photos were dropped,
       while the recap still said "2 photos attached". So a visitor told "that
       time is no longer open" picked another time, was sent back to re-answer
       the room, and finally booked with no photos. Seen in a browser,
       2026-11-19. Calling the action ourselves leaves the form alone. With no
       script this handler never runs and the form posts natively, as before.

       AND A SEND THAT GETS NO ANSWER KEEPS THE FORM. The action used to run
       through useActionState, which throws a failed send into the error page:
       a dropped signal, or photos this device could not shrink taking the post
       over the size limit, replaced the form with "That did not work", and Try
       again brought it back empty (audit, 2026-11-28). Now the send is awaited
       here, a failure leaves every answer where it is with a sentence and the
       button to send again, and the photos are checked against the limits
       before anything is sent. */
    e.preventDefault();
    if (sendingRef.current) return;
    const all = [0, 1, 2, 3].map(validate);
    const first = all.findIndex((bad) => Object.keys(bad).length > 0);
    if (first >= 0) {
      setTouched(true);
      setErrors((prev) => all.reduce((acc, bad, i) => withStepErrors(i, bad)(acc), prev));
      if (first < step) goToStep(first);
      else focusField(Object.keys(all[first])[0]);
      return;
    }
    const fd = new FormData(e.currentTarget);
    if (!attemptRef.current) attemptRef.current = newAttemptId();
    fd.set("attempt", attemptRef.current);
    // After a send with no answer, the booking may be on record already.
    if (lost > 0) fd.set("retry", "1");
    sendingRef.current = true;
    setSending(true);
    saveDraft();
    try {
      const answer = await requestBooking(EMPTY, fd);
      if (answer.unsure) {
        setLost((n) => n + 1);
        setUnsure(true);
      } else {
        setLost(0);
        setUnsure(false);
        setSent(answer);
      }
    } catch {
      setLost((n) => n + 1);
      setUnsure(false);
    } finally {
      sendingRef.current = false;
      setSending(false);
      // After the render that carries the answer.
      keepDraft();
    }
  }

  /* ONE MESSAGE PER STEP, NAMING WHAT IS MISSING. Continue on an empty room step
     put eight alerts on screen at once, each "Needed before the call." and none
     saying which field (audit, 2026-11-28). Now each field's own message is tied
     to it and read when it takes focus, and one live line at the top of the step
     counts the problems and names them, each a link to the field. On the two
     steps with one question, that line is the question's own message.

     One problem that is not a missing answer is said in its own words: "One
     answer needs fixing" did not say that the photos were too large, and it was
     the only thing read out when that message appeared (review, 2026-11-28).
     Links rather than buttons, so they still go to the field with no script. */
  function summaryFor(which: number) {
    const keys = fieldsOf(which).filter((k) => errors[k]);
    if (!keys.length) return null;
    const missing = keys.every((k) => errors[k] === REQUIRED);
    const n = keys.length;
    return (
      <>
        {n === 1 && !missing ? (
          <p className="text-alert">{errors[keys[0]]}</p>
        ) : (
          <p className="font-semibold text-alert">
            {missing
              ? n === 1 ? "One answer is missing." : `${n} answers are missing.`
              : `${n} answers need fixing.`}
          </p>
        )}
        <ul className="mt-1 flex flex-wrap gap-x-4">
          {keys.map((k) => (
            <li key={k}>
              <a
                href={`#${idOf(k)}`}
                onClick={(e) => {
                  e.preventDefault();
                  focusField(k);
                }}
                className="inline-block py-1 text-bone underline decoration-alert/60 underline-offset-4 hover:text-flare"
              >
                {labelOf(k)}
              </a>
            </li>
          ))}
        </ul>
      </>
    );
  }

  /* ── Confirmation ────────────────────────────────────────────────────────── */

  if (state.status === "done") {
    return (
      <div ref={doneRef} tabIndex={-1} className="card p-8 sm:p-10" aria-live="polite">
        <p className="eyebrow">Request sent</p>
        <h3 className="mt-4 text-3xl">Thanks, we&rsquo;ve got it</h3>
        <p className="mt-4 max-w-xl leading-relaxed text-muted">
          {state.again
            ? "This booking reached us the first time you sent it, so it was not booked twice. Here is what was booked."
            : state.delivered && !state.delivered.toOwner
              ? "Here is what you sent. One part of this did not go as it should; see the note below the reference."
              : state.payUrl
                ? "We'll read your profile and photos before the call. Pay below before the call."
                : "We'll read your profile and photos before the call. We'll confirm the time by email and send the invoice with it."}
          {state.reminder && state.delivered?.toOwner ? " A reminder goes out the day before." : ""}
        </p>
        {state.payUrl && (
          <a href={state.payUrl} className="btn-primary mt-6">
            Pay for the call
          </a>
        )}
        {state.summary && state.summary.length > 0 && (
          <dl className="mt-8 divide-y divide-line border-y border-line">
            {state.summary.map((line) => (
              <div key={line} className="flex gap-3 py-3.5 text-[15px]">
                <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-ember" />
                <dd className="text-bone">{line}</dd>
              </div>
            ))}
          </dl>
        )}
        {state.reference && (
          <p className="mt-6 text-sm text-muted">
            Reference <span className="font-display font-bold text-bone">{state.reference}</span>
            {/* The rule for moving a call was only in a closed FAQ answer below the form.
                It names the confirmation email, so it is only said when one went out. */}
            {state.delivered?.toVisitor
              ? `. To move the call, reply to your confirmation email. ${MOVE_NOTICE}`
              : ". Quote it if you need to move the call."}
          </p>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          {state.ics && (
            /* The invite is already in this response as a data: URL, so there is nothing to
               fetch and nothing hosting it. This is the feature people rent a scheduling
               service for, and it is a text format from 1998 — see lib/ics.ts. */
            <a href={state.ics} download="mi-gas-consult.ics" className="btn-primary">
              Add to calendar
            </a>
          )}
          {/* External on purpose: the guides came off this site (owner call, 2026-08-27)
              and the reading now lives on his Patreon. */}
          <a href={PATREON.url} className="btn-ghost">
            Read on Patreon while you wait
          </a>
        </div>
        {/* Only claimed when it happened. See FormState.delivered in lib/forms.ts: this
            sentence used to render unconditionally, which made it a promise the build
            could not keep with SMTP unset. */}
        {state.delivered?.toVisitor && (
          <p className="mt-4 text-xs text-muted">
            A copy of the invite is on its way to your inbox too.
          </p>
        )}
        {/* Says his inbox, NOT "nothing was emailed". The two flags fail apart: with SMTP
            configured but MIGAS_NOTIFY_TO unset, the visitor's own confirmation goes out
            while the owner's does not, and a blanket "nothing was emailed" then sits
            directly under a line promising an email. Verified in all three states. */}
        {state.delivered && !state.delivered.toOwner && (
          <p className="mt-4 rounded-lg border border-line bg-ink px-4 py-3 text-sm text-bone" role="status">
            {/* Two different failures. "Not switched on" used to be said for both,
                so a mail server that was down for an hour told the visitor the
                site had no email at all. */}
            {state.mailOn
              ? state.recorded
                ? "Your time is held and your answers are saved with it, but our own notice of this booking did not send. If you have not heard from us within a day, send us a message with the reference above."
                : "This did not reach us: our mail did not send and the booking could not be saved. Send us a message with the reference above."
              : state.recorded
                ? "Your booking is saved, but email isn't switched on for this site yet, so no confirmation was sent. Keep the reference above."
                : "Email isn't switched on for this site yet, so this request hasn't reached us. Keep the reference above."}
          </p>
        )}
      </div>
    );
  }

  /* ── The form ────────────────────────────────────────────────────────────── */

  /* Said on step 1 and on step 3. On step 3 alone it came after eight required
     room questions, so a visitor learned nothing was open only after answering them. */
  const noTimes = openCount === 0 && (
    <p className="mt-6 rounded-lg border border-line bg-ink px-4 py-3 text-sm text-bone">
      No times are open{chosen ? ` for a ${chosen.name.toLowerCase()}` : ""} right now.{" "}
      <a href="/connect" className="font-semibold text-flare hover:underline">
        Send us a message
      </a>{" "}
      and we&rsquo;ll find one.
    </p>
  );
  const cells = weekCells(days);

  return (
    <>
      {/* With no JavaScript the wizard does not exist, so every step is shown at once and
          the step controls are removed. This is the only place in the build where CSS
          decides behaviour, and it is here because the alternative — hiding steps in JS
          after mount — flashes the whole form on every page load. */}
      <noscript>
        <style>{`
          .bk-step, .bk-send, .bk-day, .bk-nojs { display: block !important; }
          .bk-nav, .bk-progress, .bk-recap { display: none !important; }
        `}</style>
      </noscript>

      <form
        ref={formRef}
        action={action}
        noValidate
        onInput={clearOn}
        onChange={clearOn}
        onKeyDown={onKeyDown}
        onSubmit={onSubmit}
        className={`card scroll-mt-24 p-5 sm:p-9 ${touched ? "bk-anim" : ""}`}
      >
        {/* Bots fill everything. Humans never see this. */}
        <div aria-hidden className="absolute h-0 w-0 overflow-hidden">
          <label htmlFor="bk-trap">Leave blank</label>
          <input id="bk-trap" type="text" name="_trap" tabIndex={-1} autoComplete="off" />
        </div>

        <div className="bk-progress">
          <p
            ref={headingRef}
            tabIndex={-1}
            className="eyebrow outline-none"
            aria-live="polite"
          >
            Step {step + 1} of {STEPS.length} &middot; {STEPS[step]}
          </p>
          {/* The four steps by name, so what is left is visible before it arrives, and the
              finished ones are buttons. A bar with no labels said how far along the visitor
              was and not what came next. */}
          <ol className="mt-3 grid grid-cols-4 gap-1.5">
            {STEPS.map((name, i) => {
              const bar = (
                /* The fill runs across as each step is reached, rather than the bar
                   changing color in place. */
                <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-line">
                  <span
                    className={`block h-full origin-left rounded-full bg-ember transition-transform duration-500 ease-out ${i <= step ? "scale-x-100" : "scale-x-0"}`}
                  />
                </span>
              );
              return (
                <li key={name} aria-current={i === step ? "step" : undefined}>
                  {/* leading-tight, not truncate: a label that does not fit wraps
                      instead of losing its end. */}
                  {i < step ? (
                    <button type="button" onClick={() => goTo(i)} className="group block w-full pb-1 text-left">
                      {bar}
                      <span className="mt-2 block text-xs leading-tight text-muted group-hover:text-flare">
                        <span className="sr-only">Back to </span>
                        {name}
                      </span>
                    </button>
                  ) : (
                    <>
                      {bar}
                      <span className={`mt-2 block text-xs leading-tight ${i === step ? "font-semibold text-bone" : "text-muted"}`}>
                        {name}
                      </span>
                    </>
                  )}
                </li>
              );
            })}
          </ol>
          {restored && (
            <p role="status" className="mt-4 text-sm text-muted">
              We kept what you typed.{restored === "photos" ? " Add your photos again." : ""}
            </p>
          )}
          {/* What was picked, while the visitor is in the middle steps. Step 4 has the full
              recap, so this stops there. It matters most when the session came in on the
              link and step 1 was never seen. */}
          {chosen && step > 0 && step < STEPS.length - 1 && (
            <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-ink px-4 py-2.5 text-sm">
              <span className="text-muted">Booking</span>
              <span className="font-semibold text-bone">
                {chosen.name}, {money(chosen.price)}
              </span>
              <button type="button" onClick={() => goTo(0)} className="ml-auto py-1 font-semibold text-flare hover:underline">
                Change<span className="sr-only"> session</span>
              </button>
            </p>
          )}
        </div>

        {/* ── 1. Session ─────────────────────────────────────────────────── */}
        <fieldset className={`bk-step mt-8 ${step === 0 ? "" : "bk-hide"}`}>
          <legend className="font-display text-xl font-semibold tracking-tight text-bone">How much time do you need?</legend>
          <p className="mt-2 text-sm text-muted">
            A half hour or a full hour.{" "}
            {cardPayment ? "You pay when you book." : "We send the invoice when we confirm the time."}
          </p>
          {firstOpen && <p className="mt-1 text-sm text-muted">The first open time is {firstOpen}.</p>}
          {noTimes}
          {/* Here, above the first card, which is where Continue takes the visitor. It
              sat under the second card, below the fold on a phone. */}
          <StepAlert id="bk-session-error" msg={errors.session} />
          <div className="mt-6 grid gap-3">
            {SESSIONS.map((s) => (
              // The selected ring comes from :has(:checked), not from React state. Both
              // agree while the script is running; only CSS is still right when it is not,
              // because a native radio click checks the input either way.
              //
              // The whole card is the label, so a tap anywhere selects it, but the radio's
              // NAME is just the session and price (aria-labelledby) and the rest is its
              // description. Everything inside a label otherwise becomes the name, and a
              // screen reader would read three sentences and a list as a button label.
              <label
                key={s.slug}
                className="flex cursor-pointer gap-3 rounded-xl2 border border-edge p-4 transition-colors hover:border-bone/40 has-[:checked]:border-flare has-[:checked]:bg-ember/[0.07] sm:gap-4 sm:p-5"
              >
                <input
                  type="radio"
                  name="session"
                  value={s.slug}
                  aria-labelledby={`bk-${s.slug}-name`}
                  aria-describedby={`bk-${s.slug}-desc${errors.session ? " bk-session-error" : ""}`}
                  checked={session === s.slug}
                  onChange={() => {
                    setSession(s.slug);
                    setErrors({});
                    // A slot that no longer fits the new length has to go, or the recap
                    // shows a time the server will reject.
                    const held = days.flatMap((d) => d.slots).find((x) => x.value === slot);
                    if (held && held.maxMinutes < s.minutes) setSlot("");
                  }}
                  className="mt-1 h-5 w-5 shrink-0 accent-ember"
                />
                <span className="min-w-0 flex-1">
                  <span id={`bk-${s.slug}-name`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="font-display text-lg font-bold text-bone">{s.name}</span>
                    <span className="text-sm text-muted">
                      {s.minutes} min &middot;{" "}
                      <span className="font-semibold text-flare">{money(s.price)}</span>
                    </span>
                  </span>
                  <span id={`bk-${s.slug}-desc`} className="block">
                    <span className="mt-2 block text-sm leading-relaxed text-bone/85">{s.forWho}</span>
                    {/* What a session includes. These lived on separate price cards above the
                        form on /consulting, which asked the visitor to choose once on the
                        cards and again here. Spans rather than a list: a label may only hold
                        phrasing content. */}
                    <span className="mt-3 block space-y-1 border-t border-line pt-3">
                      {s.includes.map((x) => (
                        <span key={x} className="flex gap-2 text-[13px] leading-relaxed text-muted">
                          <span aria-hidden className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-ember" />
                          {x}
                        </span>
                      ))}
                    </span>
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {/* ── 2. The room ────────────────────────────────────────────────── */}
        <fieldset className={`bk-step mt-8 ${step === 1 ? "" : "bk-hide"}`}>
          <legend className="font-display text-xl font-semibold tracking-tight text-bone">Tell us about the room</legend>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            This is the part we read before we talk.
          </p>
          <StepSummary>{summaryFor(1)}</StepSummary>

          {/* Three rows of this grid per question (subgrid), as in MiniForm: the
              controls of a pair share a row however long either label or hint runs. */}
          <div className="mt-6 grid sm:grid-cols-2 sm:gap-x-5">
            {INTAKE.map((q) => {
              const wide = q.type === "textarea";
              /* A worked example longer than the field is a hint under the label, not a
                 placeholder. Placeholders were cut off mid-word in a half-width field ("e.g.
                 8 × 720W LED, or 12 × 1000W I") and vanish at the first keystroke, which is
                 when somebody checking the format needs them. */
              const hint = "hint" in q ? q.hint : undefined;
              const described =
                [hint && `${q.id}-hint`, errors[q.id] && `${q.id}-error`].filter(Boolean).join(" ") || undefined;
              return (
                <div key={q.id} className={`row-span-3 grid grid-rows-subgrid pb-5 last:pb-0 ${wide ? "sm:col-span-2" : ""}`}>
                  <div className="self-end">
                    <label htmlFor={q.id} className="block text-sm font-semibold text-bone">
                      {q.label}
                      {!q.required && <span className="ml-2 font-normal text-muted">optional</span>}
                    </label>
                    {hint && (
                      <p id={`${q.id}-hint`} className="mt-1 text-[13px] leading-snug text-muted">
                        {hint}
                      </p>
                    )}
                  </div>
                  {q.type === "select" ? (
                    <select
                      id={q.id}
                      name={q.id}
                      defaultValue={state.values?.[q.id] ?? ""}
                      aria-required={q.required}
                      aria-invalid={!!errors[q.id]}
                      aria-describedby={described}
                      className="field mt-2"
                    >
                      <option value="">Choose one</option>
                      {(q.options as readonly string[]).map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : q.type === "textarea" ? (
                    /* No maxLength: it would cut a pasted answer short without a word.
                       The step check says so instead. */
                    <textarea
                      id={q.id}
                      name={q.id}
                      rows={4}
                      placeholder={"placeholder" in q ? q.placeholder : undefined}
                      defaultValue={state.values?.[q.id] ?? ""}
                      aria-required={q.required}
                      aria-invalid={!!errors[q.id]}
                      aria-describedby={described}
                      className="field mt-2 resize-y"
                    />
                  ) : (
                    <input
                      id={q.id}
                      name={q.id}
                      type="text"
                      maxLength={BOOKING_CAPS.line}
                      placeholder={"placeholder" in q ? q.placeholder : undefined}
                      defaultValue={state.values?.[q.id] ?? ""}
                      aria-required={q.required}
                      aria-invalid={!!errors[q.id]}
                      aria-describedby={described}
                      className="field mt-2"
                    />
                  )}
                  <Err id={`${q.id}-error`} msg={errors[q.id]} />
                </div>
              );
            })}
          </div>

          {/* Photos. The single highest-value field on the form. */}
          <div className="mt-8 rounded-xl2 border border-dashed border-edge p-5">
            <label htmlFor="photos" className="block text-sm font-semibold text-bone">
              Photos of the room
              <span className="ml-2 font-normal text-muted">strongly recommended</span>
            </label>
            <p id="photos-hint" className="mt-2 text-sm leading-relaxed text-muted">
              Up to {PHOTO_LIMITS.count}: a wide shot of the canopy, close-ups of whatever is
              wrong, and your reservoir or controller if it&rsquo;s a feed problem. You can add
              them one at a time. Photos are shrunk on your phone before they upload, so they
              won&rsquo;t take long.
            </p>
            <input
              ref={photoInputRef}
              id="photos"
              name="photos"
              type="file"
              accept="image/*"
              multiple
              onChange={onPickPhotos}
              aria-invalid={!!errors.photos}
              aria-describedby={`photos-hint${errors.photos ? " photos-error" : ""}`}
              className="mt-4 block w-full text-sm text-muted file:mr-4 file:cursor-pointer file:rounded-full file:border-0 file:bg-ember file:px-4 file:py-2 file:text-sm file:font-semibold file:text-ink hover:file:bg-ember-hot"
            />
            {resizing && <p className="mt-3 text-sm text-alert">Resizing&hellip;</p>}
            {photos.length > 0 && (
              <>
                <p role="status" className="mt-4 text-sm text-bone">
                  {photos.length} of {PHOTO_LIMITS.count} photos
                </p>
                <ul className="mt-3 flex flex-wrap gap-3">
                  {photos.map((p) => (
                    // 80 px on a phone, so two sit side by side at 320 instead of one.
                    <li key={p.url} className="w-20 sm:w-24">
                      {/* Deliberately a plain img: a blob: URL from this device is not
                          something next/image can optimise, and routing it through the
                          optimiser would fail. */}
                      <img
                        src={p.url}
                        alt=""
                        className="h-20 w-20 rounded-lg border border-line object-cover sm:h-24 sm:w-24"
                      />
                      <p className="mt-1 truncate text-[11px] text-muted" title={p.file.name}>
                        {Math.round(p.file.size / 1024)} KB
                      </p>
                      {canEditPhotos && (
                        <button
                          type="button"
                          onClick={() => removePhoto(p.url)}
                          aria-label={`Remove ${p.file.name}`}
                          className="mt-1.5 w-full rounded-md border border-edge py-1.5 text-xs text-bone hover:border-flare hover:text-flare"
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {photoNote && (
              <p role="status" className="mt-3 text-sm text-bone">
                {photoNote}
              </p>
            )}
            <Err id="photos-error" msg={errors.photos} />
          </div>
        </fieldset>

        {/* ── 3. Time ────────────────────────────────────────────────────── */}
        <fieldset className={`bk-step mt-8 ${step === 2 ? "" : "bk-hide"}`}>
          <legend className="font-display text-xl font-semibold tracking-tight text-bone">Pick a time</legend>
          {/* One timezone, labeled, rather than converted to the visitor's: a call missed by
              an hour costs more than reading a label does. That reasoning used to be printed
              here for the visitor too. They need the timezone, not the argument for it. */}
          <p className="mt-2 text-sm leading-relaxed text-muted">
            All times are {AVAILABILITY.timeZoneLabel}.
            {chosen && (
              <>
                {" "}
                Showing what fits a {chosen.minutes}-minute session.
              </>
            )}
            {yours.at.size > 0 && <> Each one also shows the time where you are, in {yours.name}.</>}
          </p>
          {/* Above the days, where the step opens: under them it sat below a long grid. */}
          <StepAlert id="bk-slot-error" msg={errors.slot} />

          {noTimes}
          {/* THE DAYS, AS WEEKS. They were a sideways strip that showed four of eight days
              on a phone with nothing to say there were more (audit, 2026-11-28). A week
              per row shows every day at once, at any reach. Each day is a radio in one
              group, so it is one Tab stop and the arrow keys move between days, like the
              times below; it was eight Tab stops before the first time. `form` names no
              form, so the day is never sent with the booking. Placed by the date string,
              never the visitor's clock. With no script, bk-nav removes it and every day's
              times show. */}
          {cells.length > 0 && (
            <div className="bk-nav mt-6 max-w-sm">
              <p id="bk-day-range" className="text-xs text-muted">
                {days[0].label} to {days[days.length - 1].label}
              </p>
              <div className="mt-2 grid grid-cols-7 gap-1 text-center" aria-hidden>
                {["S", "M", "T", "W", "T", "F", "S"].map((w, i) => (
                  <span key={i} className="text-[11px] font-semibold uppercase text-muted">
                    {w}
                  </span>
                ))}
              </div>
              <div role="radiogroup" aria-label="Day" aria-describedby="bk-day-range" className="mt-1 grid grid-cols-7 gap-1 text-center">
                {cells.map((c) => {
                  if (!c.inRange) return <span key={c.date} aria-hidden />;
                  const d = days[c.index];
                  const tag = c.monthTag && <span className="block text-[9px] font-semibold uppercase leading-none tracking-[0.08em]">{c.monthTag}</span>;
                  if (!d) {
                    return (
                      <span key={c.date} aria-hidden className="flex h-11 flex-col items-center justify-center text-sm text-muted/40">
                        {tag}
                        {c.dayOfMonth}
                      </span>
                    );
                  }
                  const open = d.slots.filter((s) => fits(s.maxMinutes)).length;
                  return (
                    <label key={d.date} className="block">
                      <input
                        type="radio"
                        name="bk-day"
                        form="bk-day-off"
                        aria-label={`${d.weekday}, ${d.label}`}
                        checked={activeDay === c.index}
                        disabled={open === 0}
                        onChange={() => setActiveDay(c.index)}
                        className="peer sr-only"
                      />
                      <span className="flex h-11 cursor-pointer flex-col items-center justify-center rounded-lg border border-line text-bone transition-colors hover:border-edge peer-checked:border-flare peer-checked:bg-ember/15 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-flare peer-disabled:cursor-not-allowed peer-disabled:border-line/60 peer-disabled:text-muted/40 peer-disabled:hover:border-line/60">
                        {tag}
                        <span className="font-display text-sm font-bold">{c.dayOfMonth}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 grid gap-6">
            {days.map((d, i) => (
              <fieldset key={d.date} className={`bk-day ${i === activeDay ? "" : "bk-hide"}`}>
                <legend className="text-sm font-semibold text-bone">
                  {d.weekday}, {d.label}
                </legend>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {d.slots.map((s) => {
                    const ok = fits(s.maxMinutes);
                    const mine = yours.at.get(s.value);
                    return (
                      <label key={s.value} className="block">
                        <input
                          type="radio"
                          name="slot"
                          value={s.value}
                          /* `ok &&` matters on the no-JS re-render. A slot restored from
                             state.values that is too short for the session renders both
                             checked AND disabled — it paints as selected through
                             peer-checked, but a disabled control is left out of FormData,
                             so the next submit says only "Pick a time" about a time that
                             looks picked. Showing nothing selected is the honest state. */
                          checked={ok && slot === s.value}
                          disabled={!ok}
                          aria-describedby={errors.slot ? "bk-slot-error" : undefined}
                          onChange={() => {
                            setSlot(s.value);
                            setErrors(({ slot: _gone, ...rest }) => rest);
                          }}
                          className="peer sr-only"
                        />
                        {/* The input is visually hidden but still focusable, so the focus
                            ring has to be drawn on something visible — otherwise a keyboard
                            visitor arrows through 72 times with no indication of where they
                            are. peer-checked also means the selected state survives with no
                            JavaScript, where React state cannot. */}
                        <span
                          className={`block rounded-lg border px-3 py-2.5 text-center text-sm transition-colors peer-checked:border-flare peer-checked:bg-ember/15 peer-checked:text-bone peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-flare ${
                            ok
                              ? "cursor-pointer border-line text-bone hover:border-edge"
                              : "cursor-not-allowed border-line/60 text-muted/40"
                          }`}
                        >
                          {s.time}
                          {mine && <span className="mt-0.5 block text-[11px] text-muted">{mine} your time</span>}
                          {!ok && <span className="sr-only"> (too short for this session)</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        </fieldset>

        {/* ── 4. Details ─────────────────────────────────────────────────── */}
        <fieldset className={`bk-step mt-8 ${step === 3 ? "" : "bk-hide"}`}>
          <legend className="font-display text-xl font-semibold tracking-tight text-bone">Where do we send the invite?</legend>
          <StepSummary>{summaryFor(3)}</StepSummary>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <Field id="name" label="Name" autoComplete="name" maxLength={BOOKING_CAPS.name} state={state} error={errors.name} required />
            <Field id="email" label="Email" type="email" autoComplete="email" maxLength={BOOKING_CAPS.email} state={state} error={errors.email} required />
            <Field id="phone" label="Phone" type="tel" autoComplete="tel" maxLength={BOOKING_CAPS.phone} state={state} error={errors.phone} />
            <Field id="company" label="Operation or license name" autoComplete="organization" maxLength={BOOKING_CAPS.company} state={state} error={errors.company} />
            <div className="sm:col-span-2">
              <Field id="heard" label="How did you find us?" maxLength={BOOKING_CAPS.heard} state={state} error={errors.heard} />
            </div>
          </div>

          <div className="bk-recap mt-8 rounded-xl2 border border-line bg-ink p-5">
            <p className="eyebrow">What you are booking</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li className="text-bone">
                {chosen ? `${chosen.name}, ${chosen.minutes} minutes, ${money(chosen.price)}` : "No session picked yet"}
              </li>
              <li className="text-bone">{slot ? readable(slot, days) : "No time picked yet"}</li>
              {slot && yours.at.get(slot) && (
                <li className="text-muted">
                  That is {yours.at.get(slot)} where you are ({yours.name}).
                </li>
              )}
              <li className="text-muted">
                {photos.length > 0
                  ? `${photos.length} photo${photos.length === 1 ? "" : "s"} attached`
                  : "No photos attached"}
              </li>
            </ul>
          </div>
        </fieldset>

        {/* Step controls. Removed entirely when there is no script to run them. The last
            step has its own row below, with Back beside the submit: on its own line here,
            Back sat alone above a full-width button and read as the main action. */}
        {step < STEPS.length - 1 && (
          <div className="bk-nav mt-8 flex flex-wrap items-center gap-3">
            {step > 0 && (
              <button type="button" onClick={back} className="btn-ghost">
                Back
              </button>
            )}
            {/* Full width on a phone, like Send on the last step: it was a small button
                at the left edge, away from the thumb. */}
            <button type="button" onClick={next} className="btn-primary flex-1 sm:flex-none">
              Continue
            </button>
          </div>
        )}

        <div className={`bk-send mt-8 ${step === STEPS.length - 1 ? "" : "bk-hide"}`}>
          {lost > 0 && (
            <div role="alert" className="mb-6 max-w-xl rounded-lg border border-alert/50 bg-ink px-4 py-3 text-sm leading-relaxed text-bone">
              {/* An answer that came back unsure (FormState.unsure) is not a lost one, so
                  it does not say no answer came back. The next send is a retry either way. */}
              <p>
                {unsure
                  ? "Your booking may have reached us the first time you sent it, so this send was not booked."
                  : "No answer came back after you pressed send, so we can’t tell whether your booking reached us."}{" "}
                Everything you entered is still here.
              </p>
              <p className="mt-2">
                {unsure
                  ? "Send it again and we’ll show you what was booked. It won’t be booked twice."
                  : "Check your connection, then send it again. If the first one did reach us, it won’t be booked twice."}
                {lost > 1 && (
                  <>
                    {" "}
                    If it keeps failing,{" "}
                    <a href="/connect" className="font-semibold text-flare hover:underline">
                      send us a message
                    </a>
                    .
                  </>
                )}
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {/* bk-nav, so the no-script stylesheet removes it with the other step controls:
                with every step on one page there is nothing to go back to. */}
            <button type="button" onClick={back} className="bk-nav btn-ghost">
              Back
            </button>
            <button type="submit" disabled={sending || resizing} className="btn-primary flex-1 disabled:opacity-60 sm:flex-none">
              {sending ? "Sending…" : lost > 0 ? "Send again" : "Send booking request"}
            </button>
          </div>
          <p className="mt-4 max-w-xl text-xs leading-relaxed text-muted">
            {/* The reminder is promised after the send, by the server: a call booked less than a day ahead gets none. */}
            {mailOn ? "We email you a calendar invite as soon as you send this. " : ""}
            {/* "To hold the time" came off the card line: an unpaid booking holds its time too. */}
            {cardPayment ? "You pay on the next screen." : "We send the invoice when we confirm the time, and you pay it before the call."}
            {mailOn ? ` To move the call, reply to your confirmation email. ${MOVE_NOTICE}` : ""}
            {/* His two rules of 2026-12-07, said before the send: video, and no refunds. */}
            {` ${CALL_HOW} ${REFUND_RULE}`}
          </p>
        </div>

        {/* For the form with no script, which is one long page: the steps' own lines
            say what is wrong when the script runs. */}
        {state.status === "error" && (
          <p role="alert" className="bk-nojs mt-6 hidden text-sm text-alert">
            Something above needs fixing before this can send.
          </p>
        )}
      </form>
    </>
  );
}

/* ── Bits ──────────────────────────────────────────────────────────────────── */

const REQUIRED = "Needed before the call.";

/** The step a field belongs to. */
const owner = (k: string) =>
  k === "session" ? 0 : INTAKE.some((q) => q.id === k) || k === "photos" ? 1 : k === "slot" ? 2 : 3;

/** A step's fields with a summary line, in the order they appear. */
const fieldsOf = (which: number): string[] =>
  which === 1 ? [...INTAKE.map((q) => q.id), "photos"] : which === 3 ? ["name", "email", "phone", "company", "heard"] : [];

const DETAIL_LABELS: Record<string, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  company: "Operation or license name",
  heard: "How did you find us?",
  photos: "Photos of the room",
};
const labelOf = (k: string) => INTAKE.find((q) => q.id === k)?.label ?? DETAIL_LABELS[k] ?? k;
/** A field's element id: the details step's carry a bk- prefix (see Field). */
const idOf = (k: string) => (owner(k) === 3 ? `bk-${k}` : k);

/* A field's own message. Not an alert: eight of them fired at once. It is tied
   to its field with aria-describedby and read when the field takes focus; the
   step's line above announces. */
function Err({ msg, id }: { msg?: string; id?: string }) {
  if (!msg) return null;
  return (
    <p id={id} className="mt-2 text-sm text-alert">
      {msg}
    </p>
  );
}

/** The one live line on a step with one question. Only in the page while there
 *  is something to say: an alert is announced when it is added with its text,
 *  and an empty one would be the first match for anything that waits on one. */
function StepAlert({ id, msg }: { id: string; msg?: string }) {
  if (!msg) return null;
  return (
    <p id={id} role="alert" className="mt-3 text-sm text-alert">
      {msg}
    </p>
  );
}

/** The one live line on a step with several questions. */
function StepSummary({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div role="alert" aria-atomic="true" className="mt-5 rounded-lg border border-alert/50 bg-ink px-4 py-3 text-sm">
      {children}
    </div>
  );
}

function Field({
  id,
  label,
  type = "text",
  autoComplete,
  maxLength,
  state,
  error,
  required = false,
}: {
  id: string;
  label: string;
  type?: string;
  autoComplete?: string;
  maxLength?: number;
  state: { values?: Record<string, string> };
  error?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label htmlFor={`bk-${id}`} className="block text-sm font-semibold text-bone">
        {label}
        {!required && <span className="ml-2 font-normal text-muted">optional</span>}
      </label>
      <input
        id={`bk-${id}`}
        name={id}
        type={type}
        autoComplete={autoComplete}
        maxLength={maxLength}
        defaultValue={state.values?.[id] ?? ""}
        aria-required={required}
        aria-invalid={!!error}
        aria-describedby={error ? `bk-${id}-error` : undefined}
        className="field mt-2"
      />
      <Err id={`bk-${id}-error`} msg={error} />
    </div>
  );
}

/** The recap line. Reads the day labels already on the page rather than re-deriving a
 *  date in the browser, which is one fewer place a timezone can be got wrong. */
function readable(value: string, days: SlotDay[]) {
  for (const d of days) {
    const hit = d.slots.find((s) => s.value === value);
    if (hit) return `${d.weekday}, ${d.label} at ${hit.time} ${AVAILABILITY.timeZoneLabel}`;
  }
  return value;
}

const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * The day grid's cells, Sunday to Saturday, from the week of the first day on offer
 * to the week of the last. Worked out from the "YYYY-MM-DD" strings with UTC
 * arithmetic, so the visitor's own clock and timezone never move a day. `index` is
 * the day's place in `days`, or -1 for a date in reach with nothing on offer.
 */
function weekCells(days: SlotDay[]) {
  if (!days.length) return [];
  const at = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  const first = at(days[0].date);
  const last = at(days[days.length - 1].date);
  const index = new Map(days.map((d, i) => [d.date, i]));
  const cells: { date: string; inRange: boolean; index: number; dayOfMonth: number; monthTag: string }[] = [];
  for (let t = first - new Date(first).getUTCDay() * DAY; t <= last + (6 - new Date(last).getUTCDay()) * DAY; t += DAY) {
    const d = new Date(t);
    const date = d.toISOString().slice(0, 10);
    const inRange = t >= first && t <= last;
    cells.push({
      date,
      inRange,
      index: index.get(date) ?? -1,
      dayOfMonth: d.getUTCDate(),
      // The month, on the first day shown and on each 1st.
      monthTag: inRange && (t === first || d.getUTCDate() === 1) ? MONTHS[d.getUTCMonth()] : "",
    });
  }
  return cells;
}

const mb = (n: number) => `${(n / 1_000_000).toFixed(1)} MB`;

/** "a", "a and b", "a, b and c". */
function listOf(names: string[]) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * What stops these photos from sending, as a sentence, or "" when nothing does. The
 * server says the same after the fact, but a post over the request limit never reaches
 * it: two 2.6 MB iPhone photos this device could not shrink came back as a server error
 * and the whole form was lost (audit, 2026-11-28). So the limits are checked here first,
 * naming the photos that could not be made smaller.
 */
function photoProblem(list: Photo[]): string {
  if (list.length > PHOTO_LIMITS.count) {
    return `The form takes ${PHOTO_LIMITS.count} photos. Pick ${PHOTO_LIMITS.count} or fewer.`;
  }
  const big = list.find((p) => p.file.size > PHOTO_LIMITS.bytesEach);
  if (big) {
    return `${big.file.name} is too large to send (${mb(big.file.size)}), and this device couldn't make it smaller. Remove it, or pick a different photo.`;
  }
  const total = list.reduce((n, p) => n + p.file.size, 0);
  if (total <= PHOTO_LIMITS.bytesTotal) return "";
  const stuck = list.filter((p) => p.stuck).map((p) => p.file.name);
  return (
    `Together these photos come to ${mb(total)}, and the form can send ${mb(PHOTO_LIMITS.bytesTotal)}. ` +
    (stuck.length ? `This device couldn't make ${listOf(stuck)} smaller. ` : "") +
    "Remove one, or pick smaller ones."
  );
}

/** Put these files on the input, which is what the form sends. False when this
 *  browser cannot (no DataTransfer, or `files` not settable). */
function putOnInput(input: HTMLInputElement, files: File[]): boolean {
  try {
    const dt = new DataTransfer();
    for (const f of files) dt.items.add(f);
    input.files = dt.files;
    return true;
  } catch {
    return false;
  }
}

/** A random id for one booking. crypto.randomUUID needs a secure page; the
 *  fallback only has to be unlikely to repeat. */
function newAttemptId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/* The draft: this tab's typed answers, the session and the time. Never the photos.
   And the booking's id with the sends that got no answer, so a reload after a
   lost answer still sends a retry. A draft written before those were kept reads
   as no id and nothing lost, which is how it behaved. */
const DRAFT_KEY = "mg-booking-draft";
type Draft = { session: string; slot: string; fields: Record<string, string>; photos: number; attempt: string; lost: number; unsure: boolean };

function readDraft(): Draft | null {
  try {
    const d = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) ?? "null");
    if (!d || d.v !== 1 || typeof d.fields !== "object" || d.fields === null) return null;
    const fields = Object.fromEntries(Object.entries(d.fields).filter((e): e is [string, string] => typeof e[1] === "string"));
    // The same shape requestBooking accepts.
    const attempt = typeof d.attempt === "string" && /^[A-Za-z0-9-]{16,64}$/.test(d.attempt) ? d.attempt : "";
    const lost = attempt ? Math.max(0, Math.min(Math.floor(Number(d.lost) || 0), 9)) : 0;
    return { session: String(d.session ?? ""), slot: String(d.slot ?? ""), fields, photos: Number(d.photos) || 0, attempt, lost, unsure: lost > 0 && d.unsure === true };
  } catch {
    return null;
  }
}

function writeDraft(d: Draft) {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, ...d }));
  } catch {
    // Private windows and full storage: the answers stay on the page, just not beyond it.
  }
}

function dropDraft() {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // As above.
  }
}

/**
 * Downscale on the device, before upload.
 *
 * A phone photo of a canopy is 3–8 MB and a serverless request body caps out around
 * 4.5 MB, so four photos straight off a camera roll cannot physically be posted. 1600px
 * on the long edge at JPEG 0.82 is roughly 400 KB and still shows a leaf margin clearly
 * enough to read a deficiency, which is the actual requirement.
 *
 * Every failure path returns the original file rather than throwing: an iPhone HEIC on a
 * browser that cannot decode it, a canvas that will not allocate, an image with no
 * intrinsic size. The server then rejects the oversized original with a sentence the
 * visitor can act on, which is a far better outcome than a form that swallows the click.
 */
async function downscale(file: File, maxEdge = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    // Already small enough, and re-encoding would only lose detail.
    if (scale === 1 && file.size < 900_000) {
      bitmap.close?.();
      return file;
    }
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((res) =>
      canvas.toBlob((b) => res(b), "image/jpeg", quality)
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  }
}
