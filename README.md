# MI Gas

A Next.js rebuild of [mi-gas.net](https://mi-gas.net) around the thing he actually asked
for: *"Need to streamline my consulting calls and have a calendar like Calendly but make
the whole experience better. Actually more of a revamp."*

**Status: he is in.** The owner call of 2026-08-27 turned the pitch into a build and set
the direction the site now follows: no merch, no guide selling (the Patreon is advertised
instead), consulting at his stated $250 an hour, a new co-management offer in his own
terms, and a booking flow whose availability he can edit himself at `/admin` and which
reads his own calendar back to close the double-booking gap.

**It is live at https://mi-gas.net since 2026-12-08.** Until then it was a test copy at
migas.glazedweb.com/demo, kept out of search, with the August proposal at that host's
root. [The move to mi-gas.net](#the-move-to-mi-gasnet-2026-12-08) says what changed in
the code and at the domain, and how to go back.

---

## Nothing here is rented

There is no SaaS in this build. Not a scheduling service, not a hosted email API, not an
object store, not an analytics script, not a font served from someone else's CDN at runtime.
That is a deliberate constraint, and it is the reason a few things are written out longhand
below instead of installed.

| The thing a site like this usually rents | What it does here |
| --- | --- |
| Calendly / Acuity, ~$16–$50/mo | Slots from windows he edits at `/admin`, stored as one JSON document, rendered as real radio inputs (`lib/slots.ts`, `lib/availability.ts`) |
| Live availability sync | His own calendar's private iCal address, read back by `lib/busy.ts`: an event on his calendar removes the slots it covers |
| Calendar invites | `lib/ics.ts` — RFC 5545 is a text format from 1998 and about eighty lines of it |
| Hosted email API | Plain SMTP through a mailbox he already pays for, via `nodemailer` (MIT) |
| Object storage for uploads | Photos ride along as MIME attachments on the brief. Nothing to host, nothing to expire |
| Web fonts | `next/font` downloads Archivo and Inter **at build time** and serves them from his own domain. No runtime request to Google, no cost, ever |
| A stock hero image | The sun is drawn in CSS (`components/Sun.tsx`). No photograph, no licence question, no kilobytes |
| Analytics / chat widget / cookie banner | None. There is nothing to consent to |

The full runtime dependency list is `next`, `react`, `react-dom`, `nodemailer`, and
`@vercel/blob`. Everything else is a build tool. The Blob store deserves its sentence:
it is Vercel's own storage riding on the hosting he already has, holding one small JSON
document of availability, inside the free allowance by orders of magnitude. It is the
one place this build stores anything, and if the token is unset the site serves the
defaults in `lib/site.ts` and says so on `/admin` rather than erroring.

The one thing that is not free is hosting, which is his existing choice, and Vercel's free
tier covers a site this size.

## What this does that the current site does not

| | Now | Here |
| --- | --- | --- |
| Booking a consult | Instagram DM | Session length → room intake → photos → time → a written brief, the photos and a calendar invite in his inbox before the call |
| Calendar | none | An `.ics` to both sides, his calendar read back so booked times drop off the grid, and his hours editable at `/admin` |
| Consulting price | Never published | $250 an hour, his number from the 2026-08-27 call, one constant |
| Co-management | Nowhere | Its own page, in his own terms: per-light pricing, the sensor requirement, the head-grower condition, and an application at `#apply` that collects the room (capture, not wall: disqualifying answers still send, flagged in his ticket) |
| The visitor who will not do an intake | Lost | Three fields at `/consulting#call`: name, one of phone or email, and we call them |
| The Patreon | A bare link | One section with the checkable numbers off his public page and a seam for his dashboard data |
| Contact | Instagram DM only, no email anywhere | A question form with a topic, plus the email constant wired everywhere it appears |
| Reviews | Six PNG screenshots | Text, indexable and readable by a screen reader |
| Page titles | Three of four are unedited platform defaults (`Store 1 — MI Gas`) | Written per page, brand appended once |
| Structured data | None | `ProfessionalService` and two `Service` nodes, placeholder fields omitted rather than invented |
| Dead product URLs | Roughly twice as many URLs as products | A 404 that routes — which now also catches this build's own retired `/guides` and `/shop` |

## The booking flow

`components/Booking.tsx`, `app/actions.ts`, `lib/slots.ts`, `lib/availability.ts`,
`lib/busy.ts`, `lib/ics.ts`, and the admin at `app/admin/`.

**What makes it better than a scheduler:**

- **It asks the right eight questions.** Stage, canopy, media, feed, lights, nutrients,
  runoff, and what you want out of the call. Every scheduling tool has a free-text box; none
  of them knows what to put in it. That list is the product and it lives in `lib/site.ts` so
  he can rewrite it without touching a component.
- **Photos work off a phone.** A canopy photo is 3–8 MB and a serverless request body caps
  out around 4.5 MB, so four straight off a camera roll physically cannot be posted. The
  browser decodes and downscales each to 1600px before it leaves the device. Measured:
  7.23 MB of source photos → 1.21 MB posted. They then arrive as attachments on the brief,
  renamed `photo-1.jpg`, so his inbox is not full of `IMG_4821.jpg` from four growers.
- **It sends a real calendar invite**, to him and to the grower, with a 30-minute alarm.
- **Slot lengths are honest.** One 30-minute grid, each slot carrying the longest session
  that still fits its window, so a 90-minute consult is not offered at 11:30 in a window
  that closes at noon.
- **One timezone, labelled.** Times are Eastern and say so. Since 2026-11-28 a visitor
  whose clock reads differently also sees their own time under each slot and in the
  recap, marked "your time". Nothing is converted silently. A call missed by an hour
  costs more than a label.
- **It works with JavaScript off.** The steps are real fieldsets in one real form posting to
  a server action. With no script a `<noscript>` stylesheet un-hides every step and it
  becomes one long form that still validates and still submits. Verified: an empty submit
  returns 12 server-side messages, a slot too short for the chosen session is rejected with
  a sentence explaining why, and the answers come back filled in rather than wiped.

**The availability loop, closed on 2026-08-27.** The seam this section used to describe
is filled:

- **He edits his own hours at `/admin`** — weekly windows, days off, lead time and
  horizon — behind a PIN (`MIGAS_ADMIN_PIN`), saved as one JSON document in the
  project's Blob store, no commit needed. The page is plain forms posting server
  actions, so it works from a phone in a grow room with no JavaScript downloaded.
- **Time off, by blocking it (2026-11-16).** His note: "instead of setting
  availability, I'm just blocking off windows I'm not available and outside of
  that I'm open from 7 am to 10 pm". `/admin` has a Time off section: a date, a
  from and a to block a stretch of a day, both times empty block the whole day,
  and "Every week on this day" repeats it. Each block lists with a Remove
  button. "Open 7 AM to 10 PM, every day" sets the weekly hours to match. It
  asks first, because it replaces all seven days. The shipped default hours are
  NOT changed to 7 to 10: he wrote "I
  might", and fifteen open hours a day before he has blocked anything would put
  strangers on his Sunday night. A block is compared to slots as minutes of the
  same local day (`blocksOn` in `lib/slots.ts`), so no timezone arithmetic is
  involved. Checked on a production build against a local stand-in for the Blob
  API: a 1 to 3 PM block removed 1:00 through 2:30 and cut 12:30 down to a half
  hour; a weekly Friday block applied to both Fridays in reach; a whole day
  dropped out; a booked call closed its time; Remove reopened each one.
- **How the hours are stored changed the same day, after a review.** Adding a
  block reads the stored document, adds a line and writes it back. Three ways
  that could lose his hours were found and closed. Each server instance kept
  its own 60-second copy, so a change could be built on a stale one: every
  change now reads the store first. A read that FAILED was taken for "nothing
  saved" and the defaults were written back over his real hours: a change is
  now refused with a sentence when the read fails. And an overwritten public
  file can be served stale by the CDN: a save now writes a new file,
  `config/availability.<time>.json`, the newest is found through the store's
  listing, and the three newest are kept. The SDK's cache bypass is for
  private stores only, which is why it is not used. Separately, the storage
  SDK retries a failing request for about seventeen minutes; `lib/blob.ts`
  caps that at a few seconds so the booking and admin pages fail open in time.
  Rehearsed against a stand-in answering 500. Not rehearsed against the real
  store: that it lists a new file the moment it is written is assumed here,
  not tested.
- **His calendar removes taken times.** `MIGAS_BUSY_ICS_URL` points at the private
  iCal address of his own calendar. Every event on it removes or shortens the slots it
  covers, and the loop closes through the invite: a confirmed booking lands on his
  calendar, the feed carries it, the slot is gone for the next visitor. Recurring
  events are deliberately not expanded (counted and logged instead) — recurring
  commitments belong in the windows, the feed exists for one-off collisions. Every
  feed failure is open: unset, unreachable or unparseable, the grid renders from the
  windows alone and the form stays up.
- **Two bookings in the same moment.** This said two visitors submitting the same
  moment before the first booking reaches his calendar both pass. Since the review of
  2026-11-19 each booking is read back against the others straight after it is saved,
  and one that overlaps another takes itself off the books before anything is sent
  (`requestBooking` in `app/actions.ts`). Since 2026-11-28 the same read checks the
  booking limits and finds a second send of the same booking.

**What it deliberately is not:**

- **It takes no card.** Not laziness — unresolved. Stripe's published restricted-business
  list prohibits *"Courses and information on cultivating marijuana"*, and Calendly, Acuity
  and Setmore all settle through Stripe, Square or PayPal. Which processor will underwrite
  him is a question for him and his bank, and a checkout built against the wrong answer is
  work done twice. First question on that path: what settles his existing Squarespace
  store sales today, and does it know what it is settling?

## The agreement and the build page live on the studio site

**Nothing about the deal lives in this repo.** The `migas` row in
`glazedweb/lib/customOrders.js` renders two pages, and the proposal closes on the second:

- `glazedweb.com/agreement/migas`: the published glazedweb Client Agreement v1.1 by
  reference, Exhibit A (scope, $1,000 half and half, $150 a month, the edit allowance and
  hourly rate, which are house numbers until he confirms them), part 3 for the mailbox
  login, the private calendar address, what a grower sends through the intake, his hours
  document, no card taken and no legal advice on licence wording, and the clickwrap.
- `glazedweb.com/build/migas`: "Your build", the page after yes. Where things stand, the
  list of what only he can supply with a reason each (the client-facing half of the
  checklist below, ticked by us in the registry as things arrive), the steps in order,
  and his links. It is the proposal's one action, "Launch", and it stays current until
  the site is on mi-gas.net. Standard: `glaze/launch-page.md` in the glazedweb repo.

**The wording pass is in the scope, on purpose.** On September 3 the owner said there is
"a lot of wording that would need to be adjusted on that section and others" and that he
would dive in with us. The registry records that pass, section by section with him, as
part of the build fee: not an edit against the monthly allowance, not billed by the hour.
It is also a step on the build page. The copy itself waits for him.

**This repo carried its own `/agreement` from September 3 to September 10, 2026**
(Anchor's clickwrap ported, `lib/agreement.ts`, a server action emailing the record).
It was retired to keep one home for the deal; `next.config.ts` 308s `/agreement` to the
studio page so any old link, including the proposal as it was texted around between
those dates, still lands. If a number changes, it changes in the registry row and in the
paper draft in the studio's private contracts folder, in the same commit; the proposal
repeats the build fee and the monthly in prose and is a surface that cannot read either.

## The home page, in his four sections (2026-11-04)

Jake's email of 2026-11-04 set the shape of the site in four sections, and
`app/page.tsx` follows it in his order and stops where he stopped:

1. **Intro.** The sun, his canopy, and a statement that says rooms like that
   are a program and there are three ways to get it: learn it, ask about your
   own, or run yours with us. The three buttons are the three sections below.
2. **Patreon and Instagram.** Both clickable. Four Instagram tiles and four
   Patreon tiles, two by two, a line each on what they are for. `INSTAGRAM_POSTS`
   and `PATREON_POSTS` in `lib/site.ts`. **PLACEHOLDER: he has not named the
   four posts of each.** Until he does, the Instagram tiles are three of his own
   room photographs linking to the profile plus one tile that asks for the
   fourth, and the Patreon tiles are his four guide topics linking to the page.
3. **Schedule a consulting call.** Fill in the facility profile, pick a time,
   pay. **Prices changed:** a half hour at $250, a full hour at $400, his
   numbers from the email, written in `SESSIONS` rather than derived. The
   90-minute facility call is gone. The intake gained three facility-profile
   questions at the top (rooms and lights, sensors, HVAC).
4. **Co-management.** The KPIs it is judged on, the results so far, the
   service, a real screenshot of the Remote Grow Solutions platform
   (`public/assets/rgs/`, captured from the live demo), and the price
   breakdown in the proposal's own shape. **Pricing changed:** the per-light
   range from August is retired everywhere (home, `/co-management`, the
   one-pager). Co-management now runs on the platform and is priced by its
   four tiers, which are his numbers from his November planning notes and
   live in `COMANAGEMENT.tiers`. The same four are in the platform's
   `lib/pricing.ts`; change both together. Remote Grow Solutions is a product
   within MI Gas; the platform has its own repo (`RemoteGrowSolutions`).

The reviews page and the closing band that used to end the home page are
reachable from the nav and the footer. They are not on the home page.

## Co-management is hidden for the launch (2026-11-19)

Jake, by text: "lmk what i need to do on my end w the calendar
scheduling/payments to finalize the website and launch. Then we can just hide
the 3rd section (co-management and software) until its ready." The site
launches on the Patreon and the consulting calls.

One switch does it: `COMANAGEMENT_LIVE` in `lib/site.ts`, now `false`.

- The home page has two ways in and ends after the call. Section 4 and the
  software block are not rendered.
- The header, the footer and the 404 page drop the Co-Management link.
- The sentences that mentioned it are reworded (the site blurb, the full
  hour's "for who", one consulting FAQ answer, the Connect form's hint), the
  consulting FAQ loses "What does co-management need from my room?", and the
  page descriptions and structured data no longer name it.
- `/co-management` and its one-pager still open by their address, unlinked and
  `noindex` (`app/co-management/layout.tsx`), so he can read them while they
  are finished. That page still shows its PLACEHOLDER answers. If it should
  not be reachable at all, call `notFound()` in that layout.

Nothing was deleted. Set the switch to `true` and all of it returns.

Checked on a production build with a scripted browser at 390 and 1440: no
visible text, link, title, description or structured data on `/`,
`/consulting`, `/connect`, `/reviews` or the 404 page mentions it (51 checks),
plus the audit and 320 and 768 for sideways scroll.

## Review of 2026-11-19, and what it changed

Kevin asked for the site, the admin and everything else in this repo to be
double checked before launch. Two read-only review sessions read the whole
repo with no conclusions handed to them, one on the server and booking logic
and one on everything a visitor touches. A scripted browser drove a local
production build with every dormant part switched on against local stand-ins:
storage, an SMTP server that keeps what it is sent, a calendar feed, the
reminder job and signed payment notices. The core flow was sound: a booking,
both emails, the photo, a correct invite, two visitors racing for one time,
a full booking with scripts off, and every forged or malformed submit refused.

These were wrong, and are fixed.

**Security**

- **The admin PIN could be guessed by machine.** The cookie was a fixed,
  public recipe (a hash of the PIN), so the cookie for every possible PIN
  could be worked out at home and tried against `/admin`, which had no delay
  and no counter. Fifty guesses answered in 0.15 seconds on the build. The
  page behind it lists callers' names, emails and phone numbers. The cookie
  is now keyed with a secret only the server holds (`lib/admin-auth.ts`), and
  wrong PINs are counted and locked (`lib/throttle.ts`): five from one place
  in fifteen minutes, thirty from anywhere in an hour. Everyone is signed out
  once by this change. **A four-digit PIN is still only about a week of
  guessing at thirty an hour; the admin page says so when the PIN is short.**
- **Nothing limited the forms.** A script could book every open time and have
  his mailbox send a confirmation to any address. Bookings are now limited to
  two per address, four per place per day and eight an hour overall, counted
  from the stored bookings. The three message forms allow five an hour from
  one place.
- **The grower's confirmation carried whatever the sender typed.** Its invite
  held the typed name and the whole intake. A booking made with somebody
  else's address sent that person the sender's text from his mailbox. The
  grower's invite and email now carry nothing typed into the form.
- **A photo was whatever it claimed to be.** A program renamed `canopy.jpg`
  was accepted and emailed on, and the attachment kept the sender's file
  ending. The type and name now come from the file's own first bytes.
- **Calendar invites:** a lone carriage return in a typed name passed into
  the invite raw. All control characters are handled now.
- **Headers:** the site sent none. It now sends `nosniff`, a referrer policy
  and `X-Frame-Options: SAMEORIGIN`. Two more were added on 2026-11-30 (see that round).
- **Email addresses** are held to letters, digits and `. _ % + -`, and
  nodemailer moved from 9.0.5 to 10.6.0, clearing its open advisories.

**Bookings that could go wrong**

- **A refused booking lost the dropdown answers and the photos.** React 19
  resets a form after every action run through `<form action>`, including a
  refused one. The recap still said "2 photos attached". Seen in a browser.
  Both forms are now submitted by hand, which leaves them alone; with no
  script they post natively as before.
- **A refused time stayed on the calendar, still selected.** It is unpicked
  and the calendar is fetched again.
- **A booking that could not be saved was confirmed anyway**, with both
  emails, and held no time. It is refused now, as is a booking when the
  stored bookings cannot be read to check the time.
- **If his email failed to send, the intake was gone.** It is kept on the
  stored booking and shown on `/admin` under the call. The visitor used to be
  told the site had no email at all; they are told what happened.
- **A lead time of zero offered this morning's times in the afternoon**, and
  a cleared lead-time box saved as zero without a word. Neither now.
- **The calendar feed reader** dropped events whose timezone name is quoted
  and contains a colon (how Exchange writes it) without counting them,
  ignored `DURATION` and `RDATE`, and took 4.5 seconds on a long-running
  calendar. All fixed; a daily event running since 2000 now reads in a tenth
  of a second, and what cannot be read is counted on `/admin`.
- **Stored bookings were read one at a time with no time limit.** Twenty at a
  time now, each with a limit, and one bad record costs only itself.
- **Payment notices:** a checkout whose money has not arrived is no longer
  marked paid, and a payment for a booking the site has no record of now
  emails him instead of being dropped.
- **The reminder** never reached him if only his copy failed. It does now.

**What a visitor saw**

- On `/consulting` the short form's Name, Phone and Email shared their ids
  with the booking form, so its labels pointed at the wrong boxes.
- The header's "Book a call" threw away a half-filled booking, and after a
  booking erased the confirmation.
- Continue on a long step gave no sign of which field stopped it.
- The page promised an invite on both calendars and a reminder whether or not
  either was switched on. It now says only what that deployment will do.
- `?paid=` with any well-formed reference thanked the visitor for paying.
- There was no error page; a thrown error showed the framework's own.

**Card payment** (found in the review, fixed later the same day)

The review left card payment marked "not ready to switch on". These are the
three reasons it gave, and what was done about each. `lib/pay.ts` has the long
version.

- **The pay link died after a day.** One Stripe Checkout Session was made at
  booking and its address stored as the pay link. Stripe ends a session after
  24 hours at most and nothing made another, so the link in the confirmation
  email and in the day-before reminder was dead for any call booked more than
  a day ahead. The pay link is now an address on this site,
  `/api/pay?ref=MG-XXXXXX&k=...`, that does not expire. Opening it looks the
  booking up, refuses if it is gone or paid, and sends the grower on to a
  payment page that lasts an hour: the one already open, or a new one. The
  confirmation screen, both emails and the "not completed" banner all carry
  it, and the banner has a button instead of sending people to their inbox.
  The `k` is a keyed hash of the reference, so references cannot be walked to
  reach somebody else's payment page, and it is not the hash in the stored
  record's address.
- **A removed call could still be paid for.** Removing a call on `/admin` now
  deletes the record first, which makes the pay link refuse from that moment,
  and then closes any Stripe payment page still open for it. If the call was
  already paid, or a page could not be closed, `/admin` says so. A removal
  that lands while a payment page is being made is caught too.
- **Two visitors could both be confirmed for one time**, and both sent a link
  to pay for it, if they pressed the button in the same instant. A booking is
  now read back against the others straight after it is saved and before
  anything is sent. If another overlaps it, it takes itself off the books.
- Two smaller things came with these. Card payment now needs the webhook
  secret as well as the key before it turns on, because without it the site
  is never told a call was paid and would ask a paid grower to pay again. And
  a second, different payment for a call that is already paid emails him.

**Left as they are, knowingly**

- **Card payment has never been run against Stripe itself.** No Stripe key,
  test or live, was available, so it was checked against a local stand-in
  (`tools/stripe-standin.mjs`, 74 checks in a browser, see Verifying). The
  stand-in keeps Stripe's rules as documented, but it is not Stripe. Before a
  live key is set, set a Stripe **test** key and the webhook, book a call and
  pay for it once. And the processor question in `lib/pay.ts` is still open.
- Two visitors who press the button in the very same instant can both be
  refused, with a sentence saying so, and the time is open again for either.
  Never both confirmed.
- Removing a paid call does not refund it. `/admin` tells him to.
- The pay link keeps working after the call's time has passed, until the
  booking is paid or removed, so a grower can still pay late.
- Booking records are never overwritten (2026-11-28). An overwritten file could
  be served from the CDN's old copy for up to a minute. After a move it showed
  the old time and left the new time open to book, and a payment notice or the
  reminder run could write the old record back. Each save now writes a new file
  under `booking-saves/`, readers take the newest from the store's listing, and
  each save sweeps the older ones, as the hours document does. The copy under
  `bookings/` is still written first, for a rollback (see The audit of
  2026-11-28). Two writers can still clash in the moment between one reading a
  record and writing it back, and then one change can be lost. Stripe keeps the
  payment either way, and the pay link asks Stripe. This assumes the store lists
  a file as soon as it is written.
- An unpaid booking holds its time until he removes it.
- Past bookings are never deleted from storage, so callers' names, emails and
  phones stay there with no end date. Whether to prune them is his call.
- Removed calls are kept under `removed/` with no end date, like past bookings.
  `/admin` lists the last 30 days. Whether to prune them is his call too.
- **The notes to Jake are off the public pages** (Kevin, later the same day).
  They were: the "One thing to confirm" box and two "Draft: needs your answer"
  FAQ entries on `/consulting`, the card on `/connect` saying there is no email
  address, and all of `/reviews` (three "To supply" cards and a "Note for MI
  Gas"). Now an unanswered FAQ question is not shown, the Email card appears
  only once `SITE.email` is real, and `/reviews` is a 404 with no footer link
  until `REVIEWS` holds a real quote. Nothing was answered for him: the
  questions are still marked PLACEHOLDER in `lib/site.ts` and are on his list.
  The hidden `/co-management` page loses its three draft answers the same way.
- Every page shares the home page's link card (`og:title`, `og:url`).
- An upload over the 4.5 MB request limit with scripts off gets an empty
  response. With scripts on the browser shrinks photos first.
- `npm audit` still lists postcss inside Next, which only runs at build time
  on this repo's own CSS, and wants Next 16 to clear.
- `npm run lint` has never been configured and only prints a setup prompt.

## The call of 2026-11-22: what Jake answered

Kevin went through the launch list with him by phone. From the transcript:

| Asked | Answered |
| --- | --- |
| His hours | Set and saved on `/admin`, by him. |
| His calendar link | He turned on Public Calendar for a calendar on his iPhone and sent Kevin the link. **Which calendar is not certain.** His phone lists iCloud, Exchange and two email accounts, and the Public Calendar switch exists only on iCloud calendars, where his is named Home. If his appointments live under an email account, the link he sent is an empty calendar. The admin's calendar tile shows how many busy times the link carries; zero means the wrong one. |
| Who sends the confirmations | His own address. He believed it is hosted by Microsoft, and DNS confirms it: the domain's mail goes to Microsoft 365 and its DNS is at GoDaddy. See the note under this table. |
| Where bookings land, and the contact address | His personal address, "everything revolves around that". Both agreed a mailbox on the site's own domain would be better once the domain is sorted, so it is NOT on the public page yet. |
| Invoice or card | **Card, through Stripe.** Card and Apple Pay matter most; PayPal and Cash App if they are easy. |
| The domain | `mi-gas.net` is at Squarespace (its nameservers say so), under an old work email he cannot open. He started Squarespace's identity check on the call and wants to keep trying. He spelled it "migas.net" while searching GoDaddy, which is a different, parked domain: that is why GoDaddy found nothing. A new domain is the fallback. |
| Half hour \$250, full hour \$400 | Confirmed. |
| The lines under each session | Read to him. No answer is audible on the recording. |
| Moving a call | The 24-hour draft was put to him and he agreed. Published, without the draft's second sentence. **Replaced 2026-12-07:** any open time, no notice, and no refunds. |
| Is what they tell him confidential | Not answered on the call. He raised that he may run an AI note-taker. **Answered 2026-11-27 through Kevin: yes, it is confidential.** The question is on the consulting page with a plain yes. It does not mention a note-taker; if he uses one, the answer needs a sentence saying so. The co-management page's version of the question is still a placeholder, on a hidden page. |
| The four Instagram and four Patreon posts | He texted the eight links during the call and they went in on 2026-11-23 (`INSTAGRAM_POSTS`, `PATREON_POSTS`). The four Instagram pictures are still owed. |

**Microsoft mail has a deadline.** Sending through a Microsoft 365 mailbox with
a password (which is what plain SMTP is) still works for existing accounts,
but Microsoft switches it off by default at the end of December 2026 and has
said it will name a final removal date in 2027. A Google mailbox with an app
password, or a mailbox on the new domain at a host that keeps plain SMTP,
avoids building on something that is being withdrawn.

**What changed in the code for this:** `MIGAS_BUSY_ICS_URL` takes several
links (`lib/busy.ts`), each read on its own so one that fails does not drop
the others, and the reschedule answer is live.

## The address to send him, and the logo (2026-11-27)

**History as of 2026-12-08.** The site's address is `https://mi-gas.net`, the proposal
is out of the repo, and `components/HomeLink.tsx` is a plain link to `/`. What follows
is how it stood while the site was a test copy.

`https://migas.glazedweb.com` on its own is the **proposal** from August, with
the old prices in it. The site is `https://migas.glazedweb.com/demo`. Give out
the second one. `/consulting`, `/connect` and `/admin` open the site at either
spelling.

Checking the links before they went to him found that the logo on every page
pointed at `/`, so one tap on it from inside the site opened the proposal, and
every page logged a 404 for the logo's prefetch. Home links now go through
`components/HomeLink.tsx`, which sends them to `/demo` on that host and to `/`
anywhere else. The whole split comes out on cutover day (see Going live), and
the proposal can come down sooner by deleting the `rewrites()` block.

## His wording notes of 2026-11-27 (applied 2026-11-28)

Eight changes from his shared note, in his words. On the home page: the hero
eyebrow is "Optimizing commercial cultivation since 2012", the hero paragraph
is "Thousands of lights and hundreds of thousands of square feet of canopy
under management.", the Instagram and Patreon section is headed "Where it all
started", the Instagram paragraph is his three sentences on documented runs,
and Patreon's other authors are "hand-selected, world-class operators". In
`lib/site.ts`: the call topic is "Improving cultivation practices", the
half-hour is for "a decision keeping you up at night", and **no session
promises anything "written"**: both say "Call notes that detail the solutions
and recommendations".

Four calls made on top of his words, each small:

- The hero button that jumps to that section still says "Learn it". He
  changed the heading; the button sits beside two others named for what you do.
- "cost of goods etc." became "and cost of goods".
- "hand selected world class" got its hyphens and a comma.
- The third step on the consulting page said "You get next steps in writing".
  It would have contradicted the new session lines, so it now says "You get
  the call notes". "One follow-up question thread" on the full hour is unchanged.

The numbers in the hero ("since 2012", "thousands of lights") are his claims
and nobody here has checked them.

## The audit of 2026-11-28, and what it changed

On 2026-11-28 the site, the admin page and the way records are stored were read end
to end and what was wrong was written down. The fixes were made in four groups (the
pages, the booking form, messages and payments, and the admin page), each on its own
branch and reviewed by a second session, then merged and checked together.

**For a visitor**

- The sun and the fire on the home page run on loops, so a small round button in a
  corner of the sun pauses them. The browser keeps the choice under `mg-motion`, and a
  script in the head of `app/layout.tsx` applies it before the first paint. Under the
  system's reduced-motion setting nothing moves and the button is hidden.
- The header is sticky and 68px tall. Anything the browser scrolls to, such as an
  anchor or a field a form sends you back to, stops 88px from the top, and tabbing
  through the header no longer moves the page. This is `scroll-margin-top` on the
  page's contents, with `scroll-padding-top` only while a field in the page has focus
  (`app/globals.css`). Do not put `scroll-padding-top` back on `html`.
- Pages carry less JavaScript, and `/consulting` is under 150KB. No client component
  imports `lib/site.ts` except the booking form: the header gets its links from
  `app/layout.tsx`, and the home link reads `lib/pitch.ts`. Photos are AVIF where the
  browser takes it, all at next/image's default quality of 75, the one quality
  `next.config.ts` allows.
- The booking form sends the booking itself. A send that gets no answer keeps every
  answer on screen with a sentence and a Send again button, and the next send is
  marked a retry. If the first one arrived, the page shows that booking and books
  nothing new. Two saves of one booking are treated like two visitors taking one
  time, so a booking is never on record twice.
- After the save the bookings are read again and the three limits are checked
  counting this booking, so bookings sent together can no longer pass them. Every box
  has a length cap on the server, and a typed phone needs 7 to 15 digits. If his saved
  hours cannot be read, a booking is refused with a sentence to try again.
- Each Continue is a history entry, so a phone's Back moves to the previous step, and
  the answers, the session and the time come back if the page is left. A second photo
  pick adds to the first, up to four. The days are a week grid. Each step has one
  message naming what needs an answer, and a refusal from the server takes the
  visitor to the field it is about.
- A visitor whose clock reads differently also sees their own time under each slot and
  in the recap, marked "your time". The first bookable day turns over at midnight in
  Michigan, so a lead time of 0 is today and 1 is tomorrow. A cancelled date in his
  calendar feed, written with a quoted Exchange zone name, now frees its time.
- A call-back request or a question that reached neither his inbox nor the store stays
  in the form as typed, with a sentence by the button and a link to his Instagram. The
  message forms cap their fields as the booking form does.
- After paying, the grower gets an email saying the payment was received, as the page
  they come back to promises.
- The grower's day-before reminder goes only for a call booked a day or more ahead, and
  neither reminder goes in the first hour after a call is booked or moved. The home
  page no longer promises a reminder, because the lead time is set on `/admin` after
  the page is built. The confirmation still says when one is coming.
- On the test address the header marks the page you are on under `/demo` too. It
  marked nothing on `/demo/consulting`.

**For Jake, on `/admin`**

- The page opens on Upcoming calls. Phone numbers are `tel:` links and addresses are
  `mailto:` links. The PIN note, the five status tiles, the card-payment note and the
  test email are under Setup, and the tiles fold into one line once all five are on
  and the calendar link carries busy times. The header has no Book a call on `/admin`.
- Move sits beside Remove. He types the time agreed with the grower, inside his hours
  or not, and a time on top of another call is refused. The call keeps its reference
  and its payment, the day-before reminder follows the new time, and if he ticks the
  box the grower gets the new time with an invite that replaces the first one.
- Removing a call takes two presses and shows no browser dialog. A copy of the record
  is kept first, so the message after a removal names the grower with their email and
  phone, and the page lists calls removed in the last 30 days. A second press of
  Remove or Move that lands after the first has done the work gets the first press's
  answer.
- Days off are added only under Time off, with a Last day for several in a row. A run
  reads as one line, and "Remove one day instead" frees one day of it. Blocking time
  that holds a booked call names the call.
- A weekly-hours save writes only the days changed in that form, so a tab left open on
  the laptop cannot undo hours saved on the phone.
- Messages that did not reach his inbox are listed after Upcoming calls, with the
  person's phone and email and what they wrote. An application also shows the
  reference the applicant was given. He replies himself and presses Done, then Remove
  it. The site keeps no other copy.
- Wrong PINs are counted before the PIN is compared, so tries sent at the same moment
  cannot slip past the lock together. The address bar carries fixed codes only, and
  the reason a save failed travels in a short-lived cookie.
- The reminder tile says the grower gets none for a call booked less than a day ahead.
  The storage tile says when his saved hours cannot be read, since bookings are
  refused until they can be.

**How records are kept now**

- **Bookings.** Every save writes the record twice. It goes first over
  `bookings/<ref>-<hex>.json`, the one name the code from before 2026-11-28 reads, and
  then into a new file, `booking-saves/<ref>-<time>-<hex>.json`. Readers ask the store's
  listing which of a booking's files is newest and read that one, so a moved call or a
  Paid mark reads back at once. An overwritten file could be served from the CDN's old
  copy for up to a minute. Each save sweeps the older saves and never deletes the copy
  at the name of the day in `bookings/`. A record saved before this change has only
  that copy, and its next save adds the first new file, so nothing has to be run by
  hand.
- **Rolling back.** The new files are kept outside `bookings/` because the earlier code
  reads every file there as a booking of its own. A second file there would list the
  call twice on `/admin`, send its reminder twice and outlive that code's Remove. A
  booking counts as on record while its copy under `bookings/` is there, so a call the
  earlier code removed after a rollback stays removed when this code comes back.
  Removing a call here deletes every file it has. Rehearsed on 2026-11-28 against the
  local stand-ins: bookings made on the earlier build were moved, paid and reminded on
  this one, read back by the earlier build in their latest state and listed once each,
  changed there, and read again here.
- **The storage token.** Bookings and payment pages are found by listing the store, so
  a new `BLOB_READ_WRITE_TOKEN` no longer hides them. The copy under `bookings/` is
  written under the token of the day, and a copy left under an earlier token's name is
  swept by the next save. Each new booking keeps its pay key on its record, so its link
  keeps working after a token change. It is the key the earlier code works out, so the
  links keep working after a rollback as well. A booking made before 2026-11-28 has no
  stored key. If the token changes, the pay link in its confirmation email stops
  working, and the day-before reminder carries one that works.
- **Messages.** A call-back request, a question or a co-management application is
  written to `messages/` before it is mailed to him. When the email goes, the stored
  copy is deleted. When it does not, the copy stays until he presses Done on `/admin`,
  and the visitor is told the message arrived. A failed send writes who it was to, the
  subject and the text to the log.
- **Removed calls.** Each is kept under `removed/<ref>-<random>.json`, written once and
  never changed. Only `/admin` reads that folder.
- **Receipts.** The webhook notes each paid payment page as an empty file,
  `receipts/<ref>-<session id>.json`, so a notice Stripe sends twice mails each of them
  once. Nothing sweeps these files.

Checked on the merged code against the local stand-ins with `tools/pay-check.mjs`, 78
checks, and a browser walk of every page at 390, 320 and 1440 pixels.

## The round of 2026-11-30: headers, the size limit, the error log

Three things the audit's last pass listed for this site.

- **Headers.** Every response announced `X-Powered-By: Next.js`, on `/admin`
  too. That is off. Two headers join the three from the review of 2026-11-19.
  `Content-Security-Policy` carries only the directives that cannot break a
  script or a form: `frame-ancestors 'self'`, `base-uri 'self'`,
  `form-action 'self'` and `object-src 'none'`. There is no `script-src`,
  because Next writes inline scripts and a nonce would make every page dynamic.
  `form-action 'self'` holds because every form posts to this site and the way
  to the payment page is a link (`/api/pay`). A form that posts or redirects to
  another site would need that site added. `Permissions-Policy` turns off the
  microphone, location and the motion sensors, and keeps the camera for the
  booking form's photos. Payment is left alone, for an Apple Pay button later.
  The `X-Robots-Tag` stays until launch day, as before.
- **The size limit.** Server actions took "4.5mb", which is 4,718,592 bytes.
  The hosting turns a request away at about 4.5 MB, so between the two the
  laptop accepted what the live site would refuse. It is now 4,450,000 bytes.
  The booking form already holds its photos to 4,000,000 together.
- **The error log.** `instrumentation.ts` writes one line for every request
  the server fails on: the error's code, name and message (cut to 300
  characters), the route, whether it was a page, a form action or a route
  handler, and the path. It never writes the query string, since a pay link
  carries its key there, or anything a visitor typed. `app/global-error.tsx`
  is the page shown if the layout itself fails, where the framework's blank
  screen showed before. Nothing sends an alert. The hosting's runtime log is
  where to look, and it is kept briefly.

Checked on the laptop: `tools/pay-check.mjs` passed 78 of 78 on this code. The
headers were read on `/`, `/consulting`, `/admin` and a missing page. In a
browser at 390, five pages scrolled top to bottom, a message was sent from
`/connect` and the admin sign-in was used, and the browser reported no policy
violation. Not checked: the card step against Stripe itself under these
headers.

**`npm run lint` works again.** It called `next lint`, which Next 16 no longer
ships, so it had been failing. It now runs ESLint on React's two hook rules
over every component and fails on a warning (`eslint.config.mjs` says why it
is that small). The eight suppressed dependency warnings, seven in the booking
form and one in the small forms, were
each read on the first run: all deliberate. Three comments that switched off a
rule from `next lint`'s own set are plain comments now. ESLint and its two
helpers are development dependencies only.

`.env.example` now lists `MIGAS_ADMIN_SECRET`, which the table under
Environment had and the example file did not.

## His answers of 2026-12-07

Kevin sent him the list of what had changed and what was needed. His reply,
relayed by Kevin the same day, and what each answer changed:

| Asked | Answered | What changed |
| --- | --- | --- |
| The address for bookings | He gave one, at his own domain. Its mail is Microsoft 365. | Nothing in the repo. It goes in `MIGAS_NOTIFY_TO`, which Kevin sets. He gave it "for bookings", so it is not on the public page and `SITE.email` is still a placeholder. Sending is a separate question: see the Microsoft note under the call of 2026-11-22. |
| How a call happens | "lets do video call thats schedyled, that way its not who calls who, but either person can hop in first and have the option for cameras off if they just want it to be a call." Zoom "probably", or Teams. | `lib/call.ts` and `MIGAS_CALL_LINK`. See below. |
| Moving to mi-gas.net | Yes. He has his Squarespace account, where the domain is. | Nothing yet. "Going live" below is the list. |
| Refunds and moving a call | "No refunds but ability to reschedule anytime w no limitations as long aas the calendar is free." | `MOVE_NOTICE` and `REFUND_RULE` in `lib/site.ts`. The 24 hours' notice of 2026-11-22 is gone. |
| Notes from the call | Not settled: "still need to figure out the best way to have notes taken from audio of call and shared to both sides and ensured confidential." | Nothing. The confidentiality answer in the FAQ does not mention a recording, and must before one is made. |

**The video link.** The call is by video, from one link, set in
`MIGAS_CALL_LINK`. It is the join address of a meeting room that stays open,
so it works with Zoom, Teams or Meet and does not wait on which he picks. With
it set, the grower's confirmation, the calendar invite (as the event's place
and in its notes), the day-before reminder and the moved-call email all carry
it, and so do his own copies. The confirmation screen says the call is by
video and where the link is, and never shows the link. No public page carries
it. Unset, everything says the call is by video and that the link comes by
email before the call, his copy of each booking tells him to send one, and
`/admin` shows the setting as missing. A value that is not an https address is
not sent to anyone, and `/admin` says a link is set and is not being used.

One link serves every call, and anyone who books is sent it. A grower who
joins early could walk into the call before theirs. So the room needs its
waiting room on, and the `/admin` tile says so. That costs him "either person
can hop in first": the grower can arrive first, and waits to be let in. A link
of its own per booking would give him both, and needs the meeting service's
API. It is not built.

**Replies reach him.** The grower's emails say "reply to this email" to move a
call. They are sent from whatever mailbox sends the site's mail, which need
not be one he reads. A mail with no reply address of its own now gets
`MIGAS_NOTIFY_TO` as its Reply-To (`lib/mail.ts`).

**The terms are said before the send.** The last step of the booking form
says the call is by video, that any open time works for a move, and that
calls are not refunded. The FAQ has an answer for each, and the confirmation
email repeats the two rules.

Checked on the laptop: one booking with the link set and one without, their
emails and invites read through the mail stand-in (26 checks), and
`tools/pay-check.mjs` at 78 of 78. A second look the same day sent the
day-before reminder and a moved call with the link set, and booked once with a
link that is not https (16 more checks). The stand-in now keeps a message's reply
address and the text of its invite. Not checked: a real meeting link in a real
calendar app.

Open with him: which service, whether a call missed without a word can still
be moved, and the notes.

## The move to mi-gas.net (2026-12-08)

Jake, 2026-12-07: "Lets move the site on to: mi-gas.net". He invited Kevin to the
Squarespace account that holds the domain.

**What changed in the code**, in one commit so that none of it is live without the rest:

- `SITE.url` is `https://mi-gas.net`. The canonical link, `og:url`, `og:image`, the ids
  in the structured data, the Stripe return addresses and the pay link in emails all
  read it.
- The `X-Robots-Tag: noindex` header and the `robots` line in `app/layout.tsx` are gone.
  `/admin`, `/co-management` while it is hidden, and the two `/og-card` canvases keep
  their own noindex.
- Every page has its own canonical address and its own `og:url`. Both are `"./"` in
  `app/layout.tsx`, which Next resolves to the page being served. Before this, every
  page's `og:url` was the home page.
- `app/sitemap.ts` lists the pages the header links to, and `robots.txt` names it.
- The August proposal (`public/pitch/migas`), the `rewrites()` block that put the site
  under `/demo`, and `lib/pitch.ts` are deleted.
- `migas.glazedweb.com` sends every page to the same page on mi-gas.net, with `/demo`
  taken off the front. `/api` is not redirected there, so a pay link in an email already
  sent still works on the old host.
- His old Squarespace addresses go somewhere real. They were read from that site's own
  sitemap: `/home` to `/`, `/contact` to `/connect`, `/shop`, `/shop/...` and `/cart` to
  `/`, `/flower-guide` to the Patreon section of the home page. `/reviews` has the same
  name here.

**What the old site still had, checked before the move.** Its Shop listed thirteen
products, every one marked sold out, and the order list for products was empty. Its
guide store (`/flower-guide`: four guides at $200 and a package at $500) had an
add-to-cart button that worked. The account shows two guide orders ever, both on
2023-12-13, both for $0.00, both his own tests. So the move takes nothing away from a
paying customer. The guide videos and PDFs live in the Squarespace site, about two of
its ten hours of video storage, and they go when that plan is cancelled. He should
download them first.

**The domain.** mi-gas.net is registered at Squarespace and its DNS is there too. It
had no mail records and no TXT records, so nothing but the website depended on it. In
the Vercel project the apex is the site and `www` is a 308 to it. The records were
changed on 2026-12-08 in the Squarespace panel (Domains, mi-gas.net, DNS), signed in as
Kevin, whom Jake had invited. The panel asks for a Google sign-in check before it lets a
record be edited. These are the three, as Vercel gave them, each with a 30 minute TTL:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | `216.150.1.1` |
| A | `@` | `216.150.16.1` |
| CNAME | `www` | `065acc19a5c24d9e.vercel-dns-017.com` |

They replaced the preset Squarespace calls "Squarespace Defaults" (four A records,
`198.185.159.144`, `198.185.159.145`, `198.49.23.144` and `198.49.23.145`, and a `www`
CNAME to `ext-sq.squarespace.com`). The panel offers "Replace preset" when the first
new record is saved, and that removes all five. To go back, delete the three and add
that preset again from "Add preset". The preset called "Squarespace Domain Connect"
was left alone. The registration stays at Squarespace and has to keep
renewing. The website plan there is a separate bill and can be cancelled once the
guides are saved.

The domain's nameserver list is odd and it is fine. The registry lists eight, four
`nsone.net` and four `squarespacedns.com`, and Squarespace's panel calls that "custom
nameservers". All eight answer from the same zone (same SOA, same serial), so a record
changed in the panel is served by all of them. That was checked after the change: each
of the eight was asked directly and each gave the new records within a minute.

**Checks.** `launch-check.mjs` in the session's scratch folder, 66 of 66 on a local
build: canonical, `og:url` and `og:image` on four pages, no noindex left on them, the
five pages that keep theirs, robots and sitemap, the proposal gone, his six old
addresses, and ten addresses on the test host. `tools/pay-check.mjs`, 78 of 78. Then
`live-check.mjs` against the real addresses once Vercel had issued the certificate, 59
of 59: the same checks over https, each page's link-preview picture loading from
mi-gas.net, `www` and plain http both landing on `https://mi-gas.net`, and the test
host sending its pages across. Not checked: how the site looks to Google, which takes
days. A booking was made on the live address once mail was on; see below.

Mail, the reminder's timer, his calendar and Google Search Console were all done the
same day; see below.

### His calendar, the same day

`MIGAS_BUSY_ICS_URL` is set in Vercel, entered by Kevin. It is the public link of the
iCloud calendar named Home on Jake's iPhone, which is his own and not his employer's. He
turned his work calendar down because it goes if the job does. The link is nowhere in
this repo. To end it he turns Public Calendar off on his phone.

Checked: the link answers as a calendar, and `/admin` says "Connected. 0 busy times in
the next three months are off the booking page". The feed has no event from today on,
so there was nothing to take off. `/admin` also says two events that repeat monthly or
yearly cannot be read; those dates go under Time off.

On 2026-12-09 Jake put a test event on that calendar, Friday Dec 11 from 12 to 1.
`/admin` then counted one busy time, and the booking page offered Friday without 12:00
and 12:30, with 11:30 and 1:00 still there. That sentence on `/admin` read "1 busy time
... are off", which is fixed to "is". The test event is his to delete.

### The domain on hold, and the software renamed, 2026-12-17

mi-gas.net stopped resolving. The registry lists it as `client hold`, which only the
registrar (Squarespace) sets, with its last change on 2026-12-10 and a term to
2027-12-13. The site last answered here on 2026-12-09. The reason is not known: an
unverified owner email and an unpaid renewal (the yearly date is Dec 13) are the two
to check in Squarespace. `migas.glazedweb.com` forwards to the domain, so it is down
with it. Nothing in this repo or on Vercel caused it.

The records at Squarespace's nameservers are intact, and the site answers when asked
for at Vercel's address directly, so it should come back by itself once the hold is off.
It did: the registry shows the hold lifted the same day at 16:08 UTC, and the home page,
consulting and `/admin` answer on the domain again. Why it was held is still not known.

The platform is "MI-Gas Mgmt" now, at `https://mi-gasmgmt.vercel.app`. The old address
still answers. The home page's software section has the new name, links and screenshot,
but it stays hidden with the rest of co-management (`COMANAGEMENT_LIVE` is false).

### Stripe and Otter, 2026-12-09

Jake chose Stripe for card payments and Otter as his note-taker, and Kevin agreed.
He was told that Stripe's list names "Courses and information on cultivating
marijuana" as a business it will not serve, so the account may be closed, and that the
site goes back to invoices if it is. The account is his, in his name, with Kevin added
as a Developer to connect it. Nothing is connected yet.

Otter joins Zoom, Google Meet or Teams calls, not FaceTime or phone calls, and its free
plan stops at 30 minutes a call. His meeting service follows from that and is not
picked yet. The consulting page's answer on confidentiality now says the call is
recorded and transcribed by Otter. He told Kevin he would rather start the monthly once
the site is fully launched, meaning card payment proven and the note-taker in use.

### Google Search Console, the same day

mi-gas.net is a Domain property in Search Console, under Kevin's glazedweb Google
account. A Domain property covers `www` and both http and https. Google verified it by
one more record at Squarespace:

| Type | Name | Value |
| --- | --- | --- |
| TXT | `@` | `google-site-verification=wVJR1y7rWF_nyvkqiaJAR883TeEWwuJFbZ4CYvzhshU` |

The record has to stay. Google checks it again from time to time, and the property is
lost when it is gone. `https://mi-gas.net/sitemap.xml` was submitted there.

Checked: two of the domain's nameservers and two public resolvers serve the record,
Search Console said "Ownership verified", and a few minutes after the sitemap was
submitted its row read "Success" with 4 pages discovered. Not checked: any page showing
in Google's results, which takes days. Jake is not a user on the property; add him
under Settings, Users and permissions when he wants to see it.

### Mail, the same day

The site sends through Resend, as `MI Gas <bookings@mi-gas.net>`. Jake's own mailbox
is Microsoft 365, which is ending plain SMTP sign-in, and a Gmail sender would have put
a Gmail address on a $250 call. The Resend account is Kevin's (the free plan, 100 emails
a day when it was opened) and its name never shows on an email. Nothing receives mail at
`bookings@mi-gas.net`: every email carries a Reply-To, so a reply goes to the address
his bookings land at, or to the grower on his own copy.

Four records were added at Squarespace beside the website's three, all read off Resend's
dashboard for this domain, which is what it verifies against:

| Type | Name | Value |
| --- | --- | --- |
| CNAME | `send` | `send.forge.rmta.net` |
| CNAME | `rsend` | `rsend.forge.rmta.net` |
| TXT | `resend._domainkey` | the public DKIM key, from Resend's Domains page |
| TXT | `_dmarc` | `v=DMARC1; p=none;` |

Resend's older guides describe an MX and an SPF record on `send` instead of the two
CNAMEs. The dashboard is the authority. Its optional MX record on the apex, for
receiving mail, was not added.

In Vercel, production only: `SMTP_HOST` `smtp.resend.com`, `SMTP_PORT` `465`,
`SMTP_USER` `resend`, `SMTP_FROM` as above, and `SMTP_PASS`, which is a Resend API key
with sending access to this one domain. Kevin made the key and entered it himself.

Checked: Resend showed the domain verified five minutes after it was added. `/admin`
on the live site says outgoing mail is on, its test button reported the email sent, and
Resend's log shows that email delivered to the bookings address.

Then one test booking through the form on `https://mi-gas.net/consulting`, a half hour
marked TEST in every field, with Resend's test inbox (`delivered@resend.dev`) as the
grower. The page gave a reference, and Resend's log shows both emails delivered with the
`.ics` invite attached: the confirmation to the grower with Reply-To set to the
bookings address, and the notice to the bookings address with Reply-To set to the
grower. The call was listed on `/admin` and removed from there, which put its time back
and sent nothing. Its copy stays under "Removed in the last 30 days" until 2027-01-07.

`CRON_SECRET` went in the same day, entered by Kevin, and `/admin` says the day-before
reminder is on. The first try failed the build with `INVALID_CRON_SECRET`: the value
had a line break after it, and Vercel refuses a `CRON_SECRET` with a space or line
break at either end. Every deploy fails that way until the value is saved again clean.
The route still answers 401 without the secret and with a wrong one.

Jake said on 2026-12-09 that he never saw either email. Resend still shows both as
delivered, with no bounce, and his address is on Microsoft 365, which files a first
email from a new domain under Junk Email or holds it in quarantine. Where they went is
not known yet.

Not checked: how the invite opens in a real mail program (Resend's test inbox cannot be read), photos
attached to a booking on the live site, and a reminder going out, which needs a call
booked a day or more ahead and the hourly run that follows.

## Schedule and pay, and the reminder

Three things the email asked for around the calendar, and what each one is:

- **Set and change availability.** Already his: `/admin`, behind
  `MIGAS_ADMIN_PIN`, plus his calendar's private feed removing taken times.
- **Pay at booking.** `lib/pay.ts`: Stripe Checkout, on when
  `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and the Blob store are all set.
  A booking then gets a pay link on this site (`/api/pay`), on the
  confirmation screen, in the confirmation email and in the reminder. The
  link does not expire: each time it is opened it checks the booking and
  sends the grower to a Stripe payment page that lasts an hour. Stripe sends
  the paid event to `/api/stripe/webhook`, the booking shows as Paid on
  `/admin`, and he gets an email saying who paid. Removing a call on `/admin`
  ends its pay link and closes its payment page. With any of the three unset,
  nothing changes: book, then an invoice by email. In Stripe, the webhook
  endpoint is `https://<the site>/api/stripe/webhook`, listening for
  `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
  **Stripe, chosen 2026-12-09, with a known risk.** Stripe's restricted-business list names
  cultivation courses and information; Square's and PayPal's are no kinder.
  The step is built and has been checked against a local stand-in, not against
  Stripe; whether it goes live on Stripe, elsewhere, or stays an invoice is
  his decision with whoever underwrites him. Read the header of `lib/pay.ts`
  before setting a live key.
- **The reminder before the call.** `lib/bookings.ts` keeps the bookings in the
  project's Blob store (the same store as his availability). `/api/cron/reminders`
  runs hourly (`vercel.json`), guarded by `CRON_SECRET`, and emails him, and the
  grower when the call was booked a day or more ahead, for every call in the next
  24 hours, once. Needs Blob and SMTP. **A text message is not built:** it needs a
  messaging provider and a number to send from, a cost and a contract he has
  not chosen. The .ics invite that goes out at booking already puts the call
  on the grower's phone with the phone's own alert, which is the phone
  reminder the email asked for until he picks a provider.

## Environment

Set these in the hosting dashboard. Never in the repo, never in a commit, never pasted into
a chat window.

| Variable | Effect if unset |
| --- | --- |
| `SMTP_HOST` | **Bookings go nowhere but the server log.** The form still succeeds for the visitor — a form that errors because of an unset environment variable teaches people it is broken — and the full brief is written to the log. Set this before anyone real uses the site. |
| `SMTP_PORT` | Defaults to `587` (STARTTLS). Use `465` for implicit TLS; the code switches `secure` on that number, and getting it backwards fails by hanging. |
| `SMTP_USER` / `SMTP_PASS` | Omitted means an unauthenticated relay, which almost no provider allows. |
| `SMTP_FROM` | Falls back to `SMTP_USER`. Must be an address that mailbox is allowed to send as. |
| `MIGAS_NOTIFY_TO` | Falls back to `SITE.email`, which is a placeholder — so notification is skipped until one or the other is real. |
| `MIGAS_ADMIN_PIN` | `/admin` says it is not switched on and nothing can sign in. |
| `BLOB_READ_WRITE_TOKEN` | Availability edits cannot be saved; the grid serves the `lib/site.ts` defaults and `/admin` says so. Written by Vercel when a Blob store is attached to the project. |
| `MIGAS_BUSY_ICS_URL` | Slots come from the windows alone, exactly as before the feed existed. Set it to his calendar's private iCal address, or to several separated by spaces (he keeps more than one calendar, and a phone shares each as its own link). `webcal://` links work as given. Treat that URL as a secret. |
| `MIGAS_CALL_LINK` | Growers are told the video link comes by email before the call, and he sends it himself. Set it to the https join link of his meeting room and every confirmation, invite and reminder carries it. One link serves every call, so the room wants its waiting room on. Treat it as a secret. |
| `STRIPE_SECRET_KEY` | No card step: book, then an invoice by email. With a key, the webhook secret and the Blob store all set, a booking gets a pay link on this site that leads to Stripe Checkout. **Read `lib/pay.ts` before setting a live key.** |
| `MIGAS_ADMIN_SECRET` | Optional. The key the admin cookie is signed with. Unset, the storage token is used, which is fine. Setting or changing it signs every device out. |
| `STRIPE_WEBHOOK_SECRET` | The card step stays off even with a key, and `/admin` says this is what is missing. Without it the site could not be told a call was paid, and would ask a grower who had paid to pay. It is the signing secret of the Stripe webhook endpoint that points at `/api/stripe/webhook`. |
| `STRIPE_API_BASE` | Leave unset. For testing only: sends a **test** key's calls to a local stand-in instead of Stripe (`tools/stripe-standin.mjs`). A live key ignores it. |
| `CRON_SECRET` | The hourly reminder run at `/api/cron/reminders` refuses every call, so no day-before reminders go out. Any long random string; Vercel sends it back as a bearer token. |

Any mailbox with SMTP works: his own domain mail, Google Workspace, Fastmail, whatever he
already has. No new account and no new bill.

## Their assets — permission, and where they live

**Permission granted by Kevin, 10 Aug 2026: we may take the logo and photographs from
mi-gas.net for this build.** Recorded here because "we have permission" is the kind of thing
that lives in one person's memory and needs to survive them being on holiday.

The site is Squarespace, so everything is on `images.squarespace-cdn.com` under the account
prefix `64c303be135c1c0effa95844`. The CDN accepts a `?format=` parameter, so append
`?format=2500w` to any of these to get the largest rendition rather than the resized one the
page happens to request.

| what | file |
| --- | --- |
| **Logo, primary** | `1c64c4cd-f109-4d1f-9f54-acbad40f7296/FullLogo.png` |
| **Logo, white** | `2ade2437-7442-470b-8be5-813d7b14838c/Social+Signature+Logo-white.png` |
| **The wordmark artwork, letterforms only** | `01ec6738-16ae-4a59-ac49-993c52e440d1/IMG_5497+2.png`. Recorded here as "hero image" until 2026-08-28, when actually looking at it showed the interlocked MIGAS lockup in solid black on white — the exact letterforms the checklist item below has been waiting for, at 2500w. |
| Flower Guide cover | `b07c8fa5-5ea0-4e5e-ac6c-d3a8adfa404e/FGbutton2.png` |
| Veg Guide cover | `6e2acba9-6ede-4684-97a2-714b9a6f5a73/VGbutton2.png` |
| Hand-Water to Automation cover | `695c835f-a131-4967-9ffc-54155b4e2143/HWGButton2.png` |
| The Complete Package cover | `c57047d7-d9da-40a1-ab00-c13da3d4cc10/TCPbutton2.png` |
| Run-Off Guide cover | `bfbe6a96-ab4a-4d25-9c40-aa3dd48add9e/ROGbutton2.png` |
| Merch/lifestyle shoot | `IMG_9011.jpg` – `IMG_9060.jpg`, same prefix, timestamped UUIDs. Recorded as "grow gallery" until 2026-08-28; rendering them showed a beach merch shoot, no rooms in it. |
| **Room photos, shipped** | `public/assets/rooms/{bench,canopy,cola}.webp`, on the home Patreon section. The three homepage gallery images with no photographer credit; several others are credited to @greenmitten and stay off until he clears them, because the owner's permission covers his photographs, not a third photographer's. Sources are Instagram-sized (720w originals); the fourth candidate existed only at 320px and was dropped rather than upscaled. |

The five covers mapped one-to-one onto the guide list this build used to sell — retired
2026-08-27 when he took guide selling off the site. The URLs stay recorded because
permission was granted and the covers may yet be wanted for the Patreon section.

**The white signature logo is probably the one to use.** This build is near-black
(`ink #060403`) and the primary is likely dark-on-transparent.

### The wordmark is still a stand-in, and this is what replaces it

`components/Mark.tsx` sets MIGAS in this build's own display face because his letterforms
could not be traced: they overhang the sun onto pure black, so the strokes leaving the disc
are indistinguishable from the background. That reasoning still holds for tracing, and it is
now moot — `FullLogo.png` is the real artwork.

What is still worth having beyond the PNG:

- **A vector, if it exists** (SVG, AI, EPS, PDF). A wordmark that has to render crisply from
  nav size to poster size wants to be vector. A PNG at 2500w will do for the web but it
  cannot be recoloured, animated, or set as a favicon cleanly.
- **The typeface name**, if he knows it. If the wordmark is set type rather than custom
  lettering, having the font means headings elsewhere on the site can share it, which is what
  makes a site look like the brand rather than like a site with the brand's logo on it.

Until one of those arrives the PNG is a straight upgrade on the stand-in and should be
dropped in as `public/brand/logo.png`, with `Mark.tsx` swapped for an `<Image>`.

**Update, 2026-08-28: the letterforms exist as a file after all.** `IMG_5497+2.png` in
the assets table above is the interlocked lockup in solid black on white at 2500w — no
sun behind it, so the tracing problem this section describes does not apply to it. That
makes the wordmark swap (or a proper trace to SVG from clean black-on-white) unblocked
work rather than a request to him. The typeface question stands.

## Before launch

Real unchecked boxes, because a numbered list of caveats reads as commentary and a checklist
reads as work. Search for `PLACEHOLDER` to find each one in place. Ordered by what it costs
to leave alone.

- [ ] **An email address.** `SITE.email`. There is no contact address anywhere on the live site.
      An operator who will not DM a stranger currently has no way to reach him at all. It also
      unlocks the true `METHOD:REQUEST` invite (see `lib/ics.ts`).
- [ ] **Set the booking environment, then book a real test call end to end.**
      `MIGAS_ADMIN_PIN`, a Blob store on the Vercel project, `MIGAS_BUSY_ICS_URL` from his
      calendar's private iCal address, and the SMTP set. `/admin` shows all four as a status
      panel, red until real. Done means: a test booking arrives in his inbox with photos and
      invite, lands on his phone calendar, and the slot disappears from the grid.
- [x] **The four Instagram posts and the four Patreon posts.** His eight links arrived on 2026-11-22 and are in. He has said the four Instagram pictures may be copied (Kevin, 2026-11-30), and they were, the same day, from Kevin's signed-in session: each tile now shows its own post's picture (`public/assets/instagram`, and `INSTAGRAM_POSTS` in `lib/site.ts` says which frame of each reel). Two of his four picks are reels of sensor graphs, so two tiles are graphs. The fourth is 460 pixels wide, taken from the reel itself, and is a little soft on a sharp screen. The three room photographs the tiles used before (`bench`, `canopy`, `cola` under `public/assets/rooms`) are no longer shown anywhere. Until then each Instagram tile shows one of his room photographs and opens the post he chose. The original note: `INSTAGRAM_POSTS` and `PATREON_POSTS`.
      Send the eight links (and the four images, or permission to pull them) and the tiles
      become his picks instead of the stand-ins.
- [ ] **The payment processor.** `lib/pay.ts`. Stripe is built and passes its checks against a
      local stand-in; it has not been run against Stripe. He chose Stripe on 2026-12-09,
      knowing it may close an account for cultivation advice. Until his account is
      connected, `STRIPE_SECRET_KEY` stays unset and the booking goes on the invoice path.
      To switch it on: a Stripe
      **test** key first, the webhook endpoint and its secret, one test booking paid end to
      end (`/admin` shows it as Paid), and only then the live key.
- [ ] **The reminder.** `CRON_SECRET` set, Blob and SMTP on, and one test booking reminded
      the day before. A text message needs a provider he has not chosen; the invite on the
      phone is the phone reminder until then.
- [ ] **Patreon growth data and member quotes.** `PATREON.growth` and `PATREON.quotes`. Both
      come from his own dashboard; the section renders without them until they land. Refresh
      `PATREON.stats` from the public page and bump `checkedOn` when touched. **Read the
      warning on `PATREON.growth` first**: the public paid-member history declines from a
      Dec 2023 peak of 129 to 45 now, so the strip must come from his total-member or
      follower history — and if that line does not rise either, ship no strip.
- [x] **Review text.** `REVIEWS`. Typed up on 2026-11-30 from the six images on
      mi-gas.net/reviews, with his permission (Kevin, the same day). The words are the
      reviewers', letter for letter; only the capitals changed. The images carry a small
      profile picture and no name, so the cards have no name and the pictures were not
      copied. `/reviews`, and its link in the header, the footer and the 404 page, came
      back with them. Still open: how each person agreed to be named, if at all.
      Two of the six also show on `/consulting`, above the booking form (`CONSULT_REVIEWS`
      in `lib/site.ts` says why those two): the audit found no proof there at all.
- [ ] **His logo, as a file — the letterforms only.** `components/Mark.tsx` now reproduces the
      lockup's actual construction: MIGAS set once, then again directly beneath as a vertical
      mirror, the two rows meeting on a shared axis. That was verified against his artwork
      rather than assumed — masking the letters off the sun and comparing the halves gives an
      intersection-over-union of 0.42 for a vertical flip against 0.37 for a 180° rotation and
      0.13 for anything unmirrored, and his row-ink profile has two peaks with a dip at 51%,
      which is what abutting rows look like. What is still missing is the letterforms: his are
      heavy and angular, closer to blackletter, and they cannot be traced from a screenshot
      because the strokes overhang the disc onto pure black where they are indistinguishable
      from the background.
- [ ] **Who processes his payments** — and has anyone ever asked them about the cannabis
      education category? Everything about how money moves depends on this answer. Start with
      whatever settles his existing Squarespace store sales today.
- [ ] **The runoff numbers on the diagram.** `DIAGRAM`, now rendered on /co-management. A
      specific runoff target on a consultant's page reads as his recommendation. Confirm them
      or the labels go generic.
- [ ] **The three co-management figures.** `CREDS` in `lib/site.ts`, shown on /co-management
      and its one-pager. The posts they come from are dated, so confirm each still holds
      before `COMANAGEMENT_LIVE` goes true. The dashed note that asked him on the page itself
      is gone.
- [ ] **A pause for /co-management's drawings.** The feed rig and the steering loop run
      forever. Before `COMANAGEMENT_LIVE` goes true, add `.mg-rig *` and `.loop *` to the
      paused rule in `app/globals.css` and put a `MotionToggle` beside each drawing.
- [ ] **The facility name.** `SITE.facility`. The site claims "director of Michigan's top
      licensed cannabis facility" and never names it — the strongest credibility asset he has,
      going unused. Plenty of people keep their employer separate from their personal brand
      deliberately, so ask before filling it in.
- [ ] **Sign off on the footer credit, and its wording.** It currently reads "Baked by Glazed
      Web". The pun is the studio's, and in his field "baked" reads a second way — charming to a
      grower, slightly off-message to an institutional buyer, on a site otherwise built in a
      deliberately commercial register. It is our joke in his footer, so it is his call.
      Removing it, or changing the line, is one line in `components/Footer.tsx`.
- [ ] **The wording pass, with him.** His words, September 3, 2026: "There's a lot of
      wording that would need to be adjusted on that section and others. I'll have to dive
      in with you." Which section he meant is not recorded; ask, then go page by page with
      him until each reads as his. The registry row's scope (and a step on the build page)
      puts this inside the build fee, so it is owed work, not a request. The house-voice
      notes at the top of `lib/site.ts` are the measure to check the result against.
- [ ] **Five facts open on the registry row.** `glazedweb/lib/customOrders.js`, `migas`:
      the registered business name and its form, Jake's last name, his email, the town, and
      the edit allowance and hourly rate, which are house numbers (2 hours a month, $125 an
      hour) and not his. The proposal already links `glazedweb.com/agreement/migas`; the
      exhibit line prints whatever the row says.
- [x] **Confidentiality and rescheduling.** `FAQ`. Both answered: 24 hours' notice to
      move a call (2026-11-22), and yes, confidential (2026-11-27).

## The look

Everything is sampled from his own logo — a black interlocked wordmark over a burning sun on
pure black. The disc measures `#CC5528`, the corona `#F7C063`, the sunspots `#802715`, the
background literally `#000000`. `tailwind.config.ts` holds the whole palette with every
measured contrast ratio in the comment, and nothing else in the app hardcodes a colour,
including the sun and the fertigation diagram.

Two accents, and the split comes from the photograph: `ember` is the disc and fills things
(buttons, plates), `flare` is the corona and writes things (links, eyebrows). One token for
both gives you either unreadable links or washed-out buttons. Button labels are `ink` on
`ember` — black on fire, which is his logo's own device, measured at 5.44.

## Layout

```
lib/site.ts         Every fact about the business. One edit per correction.
lib/slots.ts        Slot generation and timezone handling; takes runtime windows + busy.
lib/availability.ts His editable hours: Blob-stored JSON over lib/site.ts defaults,
                    plus openSlots()/bookableSlot(), the two calls everything books through.
lib/busy.ts         His calendar's iCal feed, parsed into busy intervals. Fails open.
lib/admin-auth.ts   The PIN gate for /admin. One operator, one cookie, no store.
lib/bookings.ts     The calls on record, in the Blob store. saveBooking says how each
                    save is written, and why twice.
lib/messages.ts     Call-back requests, questions and applications, kept in the store
                    until his email has them.
lib/removed.ts      Copies of the calls he removed on /admin.
lib/pay.ts          Card payment: the pay link, Stripe Checkout over plain fetch, the
                    webhook signature. Read its header before touching payment.
app/api/pay/        The pay link itself. Checks the booking, then sends on to Stripe.
app/api/stripe/webhook/   Stripe saying a call was paid.
app/api/cron/reminders/   The hourly day-before reminder.
tools/              Local stand-ins for Stripe, storage and mail, and the browser
                    check that drives the card step through them. Never deployed.
lib/ics.ts          Calendar invites, hand-rolled. Timezone conversion and RFC 5545 folding.
lib/forms.ts        Form types and limits — NOT in app/actions.ts, see below.
app/actions.ts      The four actions: booking, co-management application, call
                    request, question. SMTP and photo attachments.
app/admin/          The availability editor and his calls. Plain forms. One small
                    script, ToMessage, moves the view to the message an action
                    left; without it the page works the same.
app/co-management/one-pager/  The model as a printable document: ink on bone,
                    strokes-only diagram, survives print background-stripping.
                    Reads the same constants as the page, so it cannot drift.
app/og-card/co-management/    Source frame for public/og-comanagement.jpg, the
                    /co-management page's own link card (that page gets forwarded).
components/Faq.tsx  Draft-vs-answered FAQ rendering, shared by both FAQ pages.
app/globals.css     Component classes and every @keyframes on the site.
tailwind.config.ts  The whole palette, with measured contrast ratios.
components/Sun.tsx      His sun, drawn and alive.
components/FeedRig.tsx  The fertigation diagram, now on /co-management.
components/Booking.tsx  The booking flow.
```

## Traps, all of them hit during this build

**Tailwind purges `@keyframes` declared in `tailwind.config.js`** unless the matching
`animate-*` utility appears in scanned markup. A plain CSS rule naming the animation does not
count. The symptom looks healthy — `animation-play-state` reads `running`,
`animation-duration` reads the full value — and the transform never changes. Every keyframe on
this site is in `app/globals.css`, next to the rule that uses it. Leave them there.

**Never put `position` in a component class that also takes caller classes.** `.sun {
position: relative }` is declared after `@tailwind utilities` at the same specificity, so it
beat an `absolute` utility and the sun laid itself out in the flow, silently ignoring every
offset it had been handed. Positioning belongs on an outer element the caller styles; the
class owns an inner one.

**Duplicate SVG ids are undefined behaviour, and a component can appear twice.** The sun's
prominences were softened with `<filter id="sunPromSoft">`; the home page renders two suns, so
two identical ids shipped, and `url(#sunPromSoft)` resolved to whichever came first — a
different SVG with a different coordinate space. The result was a small dark square painted at
the sun's top-left corner in every screenshot, looking like a browser glitch. If a component
can render more than once, it cannot own a fixed id. The glow is two stacked strokes now, no
filter, nothing to collide.

**A CSS `transform` overrides an SVG `transform` attribute completely.** `<path
transform="translate(118 102)">` animated with `translateY()` loses the translate and draws at
the viewBox origin. All three feed drops animated in the corner of the graphic. Position goes
on a wrapping `<g>`, motion on the child. Never both on one node. And
**`transform-box: fill-box`** is required for a transform on an SVG child, or
`transform-origin: 50% 50%` means the middle of the whole drawing.

**A quadratic Bézier passes through `(P0 + 2C + P2) / 4` at its midpoint, not through `C`.**
Put the intended apex at the control point and the arc reaches half as far as you wanted.
`lib/../components/Sun.tsx` solves the control point backwards from the apex.

**Measure where a graphic actually lands on screen, not where it is in its own coordinates.**
Both prominences were correct in the viewBox and invisible on the page — one of them at
y = -73, above the viewport, because the sun is cropped differently in each place it appears.
Nothing about the code looked wrong.

**A `use server` file may only export async functions.** Exporting an initial-state object
from `app/actions.ts` fails the build with `A "use server" file can only export async
functions, found object`, and the error names the file rather than the export. That is the
entire reason `lib/forms.ts` exists.

**Never put `required` on an input inside a hidden container.** A required control that cannot
be focused makes the browser refuse to submit while logging the reason to a console nobody has
open — the form silently stops working. This build uses `aria-required` plus a check per step
plus the same rules again on the server.

**An `sr-only` radio inside a label has nowhere to draw its focus ring.** 72 time slots,
keyboard-navigable, no visible indication of where you are. Fixed with the peer pattern:
`peer sr-only` on the input, `peer-checked:` and `peer-focus-visible:` on a sibling span. That
also makes the selected state survive with JavaScript off, which React state cannot.

**Clear a field's error when it is fixed, not at the next step.** The first version merged a
client error map over a server one, so a server error the visitor had already corrected had
nothing to clear it and sat under a filled-in field.

**`DTSTART;TZID=...` without a VTIMEZONE block** makes some calendar clients quietly guess
UTC — a call an hour or four out, with no error anywhere. Convert to a real instant and emit
`...Z`. Resolve the zone offset twice, because the offset depends on the instant and the
instant depends on the offset.

**Kill stale dev servers by PID and confirm the port is clear** before believing any
measurement. An old process still holding the port serves the old build, the new stylesheet
404s, the page renders unstyled, and the audit reports overflow and console errors that do not
exist. Never `pkill -f "next start"` — that pattern matches your own shell. And `cd` into the
project before running anything: one build in this session compiled a different repo entirely
and served it on the port the tests were pointed at.

## Verifying

Harnesses live in the `glazedweb` repo under `tools/`. Point them at a **production build**,
never the dev server.

```bash
rm -rf .next && npm run build && npx next start -p 4491 -H 127.0.0.1 &
node tools/audit.mjs     --base http://127.0.0.1:4491 --routes /,/consulting,/co-management,/reviews,/connect,/admin
node tools/contrast.mjs  --base http://127.0.0.1:4491 --routes /,/consulting,/co-management,/connect,/reviews,/admin
node tools/animating.mjs --url  http://127.0.0.1:4491/ --selector ".sun-cell-1"
```

**The card step has its own check, and it lives in this repo.** There is no Stripe key
to test with, so `tools/pay-check.mjs` starts a stand-in for Stripe
(`tools/stripe-standin.mjs`), one for the Blob store and a mail server that keeps what
it is sent, starts the production build against them on ports 3011 to 3013, and drives
it with a browser: book, follow the link in the email, let a day pass, get the
reminder, pay, remove a call with a payment page open, race two visitors for one time.
74 checks, all passing on 2026-11-19, and 78 on 2026-11-28 after the audit's fixes
were merged. It needs `playwright-core`, which this repo does
not depend on; the copy in the glazedweb repo will do.

```bash
npm run build
PLAYWRIGHT_CORE=/path/to/glazedweb/node_modules/playwright-core node tools/pay-check.mjs
```

Add `SHOTS=/some/folder` for pictures of the banners and the `/admin` notes. To click
through a booking by hand instead, run `node tools/stripe-standin.mjs` and start the
site with `STRIPE_API_BASE=http://127.0.0.1:4598`, a key beginning `sk_test_` and
`STRIPE_WEBHOOK_SECRET=whsec_local_test_only`.

Current state: **0 axe violations, no horizontal overflow, no console errors, no 4xx/5xx**
across eight routes at 390px and 1440px. No contrast failures. Reduced motion leaves nothing
hidden and rests the sun and the diagram on complete frames. With JavaScript disabled, nothing
is hidden and the booking form submits and validates.

## Going live

**Done on 2026-12-08**, every item below, and recorded in
[The move to mi-gas.net](#the-move-to-mi-gasnet-2026-12-08). This section is kept as it
was written, because it explains why the pieces had to move together.

Three things change together and none works alone. A `robots.txt` that allows crawling while
an `X-Robots-Tag` header says `noindex` is still noindexed, and that is hard to spot from the
outside.

1. `app/robots.ts` — allow `/`, add `sitemap`
2. `next.config.ts`: in `headers()`, delete the `X-Robots-Tag` entry. The three security
   headers stay.
3. `app/layout.tsx` — delete `robots` from the `metadata` export

`/admin` carries its own page-level noindex and keeps it; it is not a page a visitor
should ever find from a search result. `/agreement` is a 308 to the studio page and stays.

**This list was incomplete; corrected 2026-11-19.** Besides the three above, on cutover day:

- `SITE.url` in `lib/site.ts` is `https://migas.glazedweb.com` today, not mi-gas.net as this
  section used to say. It feeds `metadataBase`, the JSON-LD ids, `og:image`, the Stripe
  return addresses and the pay link written into emails. Set it to the real host. A pay
  link already sent keeps working for as long as the old host still serves this site.
- `openGraph.url` is `${SITE.url}/demo` in `app/layout.tsx` (and in
  `app/co-management/page.tsx`, and the address printed on the one-pager). Drop the `/demo`.
- `rewrites()` in `next.config.ts` and `public/pitch/migas` are the proposal at the host
  root. Remove both, or the studio host keeps serving it.
- There is no `alternates.canonical` and no `app/sitemap.ts`. Add both, and either detach
  the old host or redirect it, or it serves an indexable duplicate.
- `mi-gas.net/reviews` is a real address on his current site. Here it is a page of
  placeholders until he supplies the reviews.

The original note follows. **`SITE.url` in
`lib/site.ts` once pointed at `https://mi-gas.net`.** Every canonical, every Open Graph URL and
the structured-data `@id`s read from it. While this is a noindexed pitch that is arguably
the right answer — it disclaims the duplicate rather than competing with it — but the day
this deploy *becomes* the site, or the day it moves to a demo host that should own its own
canonicals, that constant has to be whatever host is actually serving it. The same fault is
open on `chism-chicken-ranch` right now, pointing at a `.vercel.app` host.

Then: set the SMTP variables, fill in the `PLACEHOLDER` list above, and point the domain.
