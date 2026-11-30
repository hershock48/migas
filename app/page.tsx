import Link from "next/link";
import Photo from "@/components/Photo";
import type { Metadata } from "next";
import Sun from "@/components/Sun";
import MotionToggle from "@/components/MotionToggle";
import SunPreload from "@/components/SunPreload";
import flowerRows from "@/public/assets/rooms/flower-rows.webp";
import instagram1 from "@/public/assets/instagram/instagram-1.webp";
import instagram2 from "@/public/assets/instagram/instagram-2.webp";
import instagram3 from "@/public/assets/instagram/instagram-3.webp";
import instagram4 from "@/public/assets/instagram/instagram-4.webp";
import flowerAisle from "@/public/assets/rooms/flower-aisle.webp";
import flowerDepth from "@/public/assets/rooms/flower-depth.webp";
import rgsOverview from "@/public/assets/rgs/rgs-overview.webp";
import { MirrorLockup } from "@/components/brand";
import { SessionCard } from "@/components/cards";
import { mailConfigured } from "@/lib/mail";
import { COMANAGEMENT, COMANAGEMENT_LIVE, CONSULT_TOPICS, CREDS, INSTAGRAM_POSTS, PATREON, PATREON_POSTS, SESSIONS, SITE, money } from "@/lib/site";

export const metadata: Metadata = {
  // absolute, because the layout's "%s - MI Gas" template only reaches child segments,
  // never the page beside it. The plain string made the home page the one title on the
  // site without the name in it, in the tab and in search results.
  title: { absolute: `${SITE.name} - ${SITE.tagline}` },
  description:
    COMANAGEMENT_LIVE
      ? "Cultivation advice from a licensed Michigan facility: guides on Patreon from $100 a month, consulting calls at $250 and $400, and co-management from $2,000 a month."
      : "Cultivation advice from a licensed Michigan facility: guides on Patreon from $100 a month, and consulting calls at $250 and $400.",
};

/**
 * FOUR SECTIONS, HIS ORDER, from his email of 2026-11-04:
 *
 *   1. Intro: the sun, the canopy, and a statement that makes a grower think
 *      "that looks better than anything I have done, I want that, and I can
 *      see several ways to get it."
 *   2. Patreon and Instagram: both clickable, four posts from each in a 2x2
 *      grid, a line each on what they are for.
 *   3. Schedule a consulting call: fill the facility profile first, what a
 *      call is for, half hour $250, full hour $400, the calendar.
 *   4. Co-management: the KPIs and results, the service, a visual of the
 *      software, the price breakdown in the proposal's own style.
 *
 * Nothing else. The reviews page and the close band that used to follow are
 * reachable from the nav and the footer; the home page stops where he said.
 */
/**
 * The three photographs under the intro, sent by Kevin on 2026-11-11 and taken from
 * Jake's camera roll on 2026-11-04. They replaced the lights-off canopy shot, which was
 * a 720px image stretched to 1120 and mostly black: the hero says "rooms that look like
 * the ones below", and below was a dark smudge. Converted to WebP with every byte of
 * metadata dropped (no GPS was present; a licensed facility's location is still not
 * something to ship by accident). The alt text describes what is in the frame and
 * claims nothing about which run, strain or week it is, because we do not know.
 *
 * THE FIRST IS THE ONE A PHONE SEES, so it is not one of the Instagram tiles'
 * photographs. It was flower-rows, which is also the fourth tile, so a phone showed
 * the same picture twice, described two ways (2026-11-28). From a tablet up all three
 * show and flower-rows still repeats as that tile: there are six room photographs for
 * seven places, and the repeat goes when his own four Instagram pictures arrive.
 */
const ROOMS = [
  { src: flowerAisle, alt: "A flower room in late flower seen down the aisle, the canopy level from bed to bed." },
  { src: flowerDepth, alt: "A long bed of flowering plants in the trellis net, the far end of the room out of focus." },
  { src: flowerRows, alt: "Rows of frosted colas under LED light bars, trellis posts down each bed." },
];

export default function Home() {
  /* THE LCP IS A CSS BACKGROUND, SO THE BROWSER FINDS IT LATE. On a throttled phone the
     largest paint on this page is the sun's flame layer, and its texture is a
     background-image in globals.css: nothing requests it until the stylesheet has
     arrived and been parsed, about 540ms in on the perf-check profile. <SunPreload />
     below puts a hint in the head, so it starts with the fonts. Home only, because the
     sun is only here; components/SunPreload.tsx says why it is not preload() here. */
  // One picture per Instagram tile, in the order of INSTAGRAM_POSTS: each post's own
  // picture, copied with his permission on 2026-11-30 (lib/site.ts says how). A post
  // with no picture here would hand next/image nothing and take the page down, so the
  // two lists must stay the same length.
  const igImages = [instagram1, instagram2, instagram3, instagram4];
  /* What the call section may promise. This page is built once, at deploy, so
     these are the settings of that deploy; connecting mail takes a redeploy
     anyway. The sentence used to promise an invite on both calendars and a
     reminder unconditionally, with neither switched on. It no longer promises
     the reminder: a call booked less than a day ahead gets none, and the lead
     time that allows one is set on /admin, after this page is built. */
  const mailOn = mailConfigured();
  /* THE THREE WAYS IN, WITH THEIR PRICES. Jake's intro is "the sun, his canopy, three
     ways in", and the three ways were three pill buttons that said what each path was
     called and nothing about what it cost. His own writing is the brief here: one real
     number outperforms a paragraph of positioning. Each row now carries its entry price,
     read from the same constants the sections below use, so the ladder from $100 a month
     to $2,000 a month is visible before the first scroll. The call is the one in ember,
     because booking is what the site was built for. */
  const ways = [
    { href: "#learn", label: "Learn it", detail: `On Patreon, from $${PATREON.stats.priceFrom} a month`, primary: false },
    {
      href: "#call",
      label: "Book a call",
      detail: SESSIONS.map((s) => `${s.name.toLowerCase()} ${money(s.price)}`).join(", ").replace(/^./, (c) => c.toUpperCase()),
      primary: true,
    },
    // The third way in is hidden with its section. See COMANAGEMENT_LIVE in lib/site.ts.
    ...(COMANAGEMENT_LIVE ? [{ href: "#co-management", label: "Run it with us", detail: `Co-management from ${money(COMANAGEMENT.tiers[0].monthly)} a month`, primary: false }] : []),
  ];
  return (
    <>
      <SunPreload />
      {/* ── 1. Intro ──────────────────────────────────────────────────────── */}
      <section className="relative isolate overflow-hidden">
        {/* pb-24 / sm:pb-32: below lg the sun sits in the flow at the foot of this
            section, and its glow reaches 34% of its width past the disc (the corona's
            inset in globals.css). With pb-4 the section's overflow-hidden cut the glow
            16px under the disc at 390px and 66px short at 320px, a hard straight edge
            across the screen. Measured 2026-11-11; the padding is the overhang.
            lg:pointer-events-none, with auto back on the text: from lg the sun sits
            behind this box (-z-10), and the box, empty as it is there, caught every tap
            meant for the pause button in the sun's corner. */}
        <div className="wrap relative grid gap-10 pb-24 pt-14 sm:gap-14 sm:pb-32 sm:pt-20 lg:pointer-events-none lg:min-h-[640px] lg:grid-cols-[1.05fr_minmax(0,0.95fr)] lg:items-center lg:gap-16 lg:pb-4 print:pb-4">
          <div className="reveal pointer-events-auto relative z-10">
            {/* His words, 2026-11-27 note. It was "Michigan · Indoor cultivators worldwide". */}
            <p className="eyebrow">Optimizing commercial cultivation since 2012</p>
            <h1 aria-label="Grow with us" className="mt-5 text-[2.6rem] leading-[1.02] sm:text-6xl lg:text-[4.2rem]">
              <span className="grow-word text-flare">
                {"Grow".split("").map((c, i) => (
                  <span key={i} className="grow-letter" style={{ animationDelay: `${0.12 + i * 0.09}s`, ["--lean" as string]: `${i % 2 ? 5 : -5}deg` }}>
                    {c}
                  </span>
                ))}
              </span>{" "}
              <br />
              with us
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-bone/85">
              Thousands of lights and hundreds of thousands of square feet of canopy under management.
            </p>
            <ul className="mt-9 grid max-w-xl gap-2.5">
              {ways.map((w) => (
                <li key={w.href}>
                  <Link
                    href={w.href}
                    className={`lift group flex items-center gap-4 rounded-xl2 border px-5 py-4 ${
                      w.primary ? "border-ember/70 bg-ember/[0.09] hover:border-flare" : "border-line bg-ink-panel/70 hover:border-edge"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={`block font-display text-lg font-semibold ${w.primary ? "text-flare" : "text-bone"}`}>{w.label}</span>
                      <span className="mt-0.5 block text-sm text-muted">{w.detail}</span>
                    </span>
                    <span aria-hidden className="text-lg text-flare transition-transform duration-150 group-hover:translate-x-1">
                      &rarr;
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* ONE sun, two placements; the rules on contrast over the disc are in git
              history on this file and still hold: no paragraph over the fire. */}
          <div className="reveal pointer-events-none relative mx-auto w-[86%] max-w-[380px] print:hidden lg:absolute lg:-right-[5%] lg:-top-[24%] lg:-z-10 lg:mx-0 lg:w-[40vw] lg:max-w-[560px]">
            <Sun />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-[-40%] bottom-full h-[200px] bg-[linear-gradient(to_bottom,#060403_0%,#060403_66%,rgba(6,4,3,0.6)_84%,transparent_100%)] lg:hidden"
            />
            <MirrorLockup className="absolute left-1/2 top-[47%] h-auto w-[62%] -translate-x-1/2 -translate-y-1/2 text-ink lg:hidden" />
            {/* In a corner of the sun's square, outside the disc. Bottom left from lg up,
                where the sun runs off the right edge of a 1024px screen. Right in the
                corner below lg: on a phone the disc fills the square, and 2% in, the
                button touched the rim at 320. */}
            <MotionToggle className="pointer-events-auto absolute bottom-0 right-0 lg:bottom-[2%] lg:left-[2%] lg:right-auto" />
          </div>
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 hidden h-[124px] bg-gradient-to-b from-ink via-ink/45 to-transparent lg:-z-10 lg:block" />
      </section>

      {/* The rooms: the pictures the statement is about. Text sits beside them, never
          over them. Three across from a tablet up. On a phone, ONE: the first draft was a
          swipeable row of all three, and on the throttled phone profile those 316KB raced
          the sun's textures for the same 1.6Mbps and pushed LCP from 3,120ms to 3,720ms.
          Hidden lazy images are never fetched, so the other two cost a phone nothing. The
          ROOMS note above says which one leads, and why. The results strip that used to
          sit here is in section 4, where Jake asked for "the KPIs and results"; it ran
          twice on the page. */}
      <section aria-label="Our flower rooms" className="wrap mt-6 sm:mt-10">
        <div className="stagger grid gap-3 md:grid-cols-3">
          {/* Not priority, and low fetch priority: the largest paint on this page is the
              sun, and on a phone this photo sits below it, off the first screen. The
              default quality, as the Instagram tiles: these were q60 while the optimizer
              served WebP only, and with AVIF on, 60 smeared the frost (next.config.ts). */}
          {ROOMS.map((r, i) => (
            <div key={r.alt} className={`overflow-hidden rounded-xl2 border border-line ${i === 0 ? "" : "hidden md:block"}`}>
              <Photo
                src={r.src}
                alt={r.alt}
                fetchPriority="low"
                sizes="(min-width: 1152px) 368px, (min-width: 768px) 32vw, calc(100vw - 2.5rem)"
                className="drift aspect-[4/5] h-auto w-full object-cover"
              />
            </div>
          ))}
        </div>
      </section>

      {/* ── 2. Patreon and Instagram ──────────────────────────────────────── */}
      <section id="learn" className="wrap mt-24 sm:mt-32">
        <div className="reveal max-w-2xl">
          {/* His words, 2026-11-27. The hero button that jumps here still says "Learn it":
              it sits beside two other buttons named for what you do, and he changed the heading only. */}
          <p className="eyebrow">Where it all started</p>
          <h2 className="mt-4 text-3xl sm:text-4xl">Instagram and Patreon</h2>
        </div>
        <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-14">
          {/* Instagram */}
          <div className="reveal">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h3 className="text-2xl text-bone">Instagram</h3>
              <a href={SITE.instagram} className="inline-block py-1 text-sm font-semibold text-flare hover:underline" rel="noopener">
                @mi_gas_2.0
              </a>
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">
              Hundreds of documented runs across multiple facilities. Years of work showcased as proof of concept.
              Helping growers improve profitability through yields, quality and cost of goods.
            </p>
            <ul className="stagger mt-5 grid grid-cols-2 gap-3">
              {INSTAGRAM_POSTS.map((p, i) =>
                p.caption === "PLACEHOLDER" ? (
                  /* Until he names a fourth post, the slot is a way through to the
                     profile. It said "Fourth post: send the link and it goes here.",
                     which is a note to him printed on his public home page. */
                  <li key={i}>
                    <a
                      href={SITE.instagram}
                      rel="noopener"
                      className="flex aspect-square flex-col justify-end rounded-xl2 border border-line bg-ink-panel bg-[radial-gradient(120%_90%_at_100%_0%,rgba(217,94,39,0.32),transparent_62%)] p-5 hover:border-flare lift"
                    >
                      <span className="eyebrow">More</span>
                      <span className="mt-2 font-display text-lg font-bold leading-snug text-bone">See every run on the profile</span>
                      <span className="mt-2 text-sm font-semibold text-flare">@mi_gas_2.0 &rarr;</span>
                    </a>
                  </li>
                ) : (
                  <li key={i}>
                    <a href={p.href} rel="noopener" aria-label={`Open this post on Instagram. Pictured: ${p.caption}`} className="lift group block overflow-hidden rounded-xl2 border border-line hover:border-edge">
                      <Photo src={igImages[i]} alt={p.caption} sizes="(min-width: 1024px) 270px, 45vw" className="aspect-square h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                    </a>
                  </li>
                )
              )}
            </ul>
          </div>

          {/* Patreon */}
          <div className="reveal">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h3 className="text-2xl text-bone">Patreon</h3>
              <a href={PATREON.url} className="inline-block py-1 text-sm font-semibold text-flare hover:underline" rel="noopener">
                patreon.com/Mi_gas_
              </a>
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">
              Video SOPs and full clone-to-harvest guides, from us and from other hand-selected, world-class operators.{" "}
              {PATREON.stats.totalMembers} members and {PATREON.stats.posts} posts so far. Paid tiers start at{" "}
              {money(PATREON.stats.priceFrom)} a month.
            </p>
            <ul className="stagger mt-5 grid grid-cols-2 gap-3">
              {PATREON_POSTS.map((p) => (
                <li key={p.title}>
                  {/* The arrow says "link" on a phone, where there is no hover to say it. */}
                  <a href={p.href} rel="noopener" className="card lift group flex h-full flex-col p-5 hover:border-flare">
                    <span className="eyebrow">{p.kind}</span>
                    {/* A size down under 360px: at 320 "Automated:" ran 8px past its column. */}
                    <span className="mt-2 break-words font-display text-base font-bold leading-snug text-bone min-[360px]:text-lg">{p.title}</span>
                    {p.blurb && <span className="mt-2 text-sm leading-relaxed text-muted">{p.blurb}</span>}
                    <span aria-hidden className="mt-auto inline-block pt-3 text-flare transition-transform duration-200 group-hover:translate-x-1">
                      &rarr;
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            {/* Each of the other two ways in ends on a button; this one ended on four
                cards and a handle in the corner. */}
            <a href={PATREON.url} rel="noopener" className="btn-ghost mt-6">
              Join on Patreon
            </a>
          </div>
        </div>
      </section>

      {/* ── 3. Schedule a consulting call ─────────────────────────────────── */}
      <section id="call" className="wrap mt-24 sm:mt-32">
        <div className="reveal grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-end">
          <div>
            <p className="eyebrow">Schedule a consulting call</p>
            {/* Was "Fill in your facility profile, then pick a time": a do-this-then-that
                heading, flagged by Kevin 2026-11-11. The paragraph says how it works. */}
            <h2 className="mt-4 text-3xl sm:text-4xl">Half an hour or a full hour</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">
              The profile asks about your rooms, lights, media, feed, sensors and what&rsquo;s going wrong, and you
              can add photos. It takes a few minutes. We read it before the call so we don&rsquo;t spend the first twenty
              minutes asking.
            </p>
          </div>
          {/* A plain list, as on /consulting. Bordered chips beside the session cards
              looked like options to tap, and tapping one did nothing. */}
          <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {CONSULT_TOPICS.map((t) => (
              <li key={t} className="flex gap-3 text-[15px] leading-relaxed text-bone/90">
                <span className="dot mt-[9px] bg-flare" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="stagger mt-10 grid gap-6 md:grid-cols-2">
          {SESSIONS.map((s) => (
            <SessionCard key={s.slug} session={s} />
          ))}
        </div>

        {/* This was a third panel with a third "Book a call" button under two cards that
            each already end in one. The sentence is what it was for. */}
        <p className="reveal mt-6 max-w-3xl text-[15px] leading-relaxed text-muted">
          You pick a time from the live calendar, and it comes off the calendar as soon as you book.
          {mailOn ? " We email you a calendar invite." : ""}
        </p>
      </section>

      {/* ── 4. Co-management ───────────────────────────────────────────────
          Hidden for the launch on his say-so; COMANAGEMENT_LIVE in lib/site.ts. */}
      {COMANAGEMENT_LIVE && (
      <section id="co-management" className="wrap mt-24 sm:mt-32">
        <div className="reveal flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="eyebrow">{SITE.name} co-management</p>
            <h2 className="mt-4 text-3xl sm:text-4xl">We run the room with you</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">
              We steer irrigation and climate off your own sensor data, run by run. Your head grower runs the floor,
              and every week there&rsquo;s a call that ends with a list of who does what.
            </p>
          </div>
          <Link href="/co-management" className="btn-ghost">
            The full page
          </Link>
        </div>

        {/* The KPIs it is judged on, then the results so far. */}
        <div className="reveal mt-10 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
          <div className="card p-6">
            <p className="eyebrow">What we are judged on</p>
            <ul className="mt-3 space-y-2">
              {COMANAGEMENT.kpis.map((k) => (
                <li key={k} className="flex items-center gap-3 text-[15px] text-bone/90">
                  <span className="dot bg-flare" aria-hidden="true" />
                  {k}
                </li>
              ))}
            </ul>
          </div>
          <dl className="grid gap-px overflow-hidden rounded-xl2 border border-line bg-line sm:grid-cols-3">
            {CREDS.map((c) => (
              <div key={c.label} className="bg-ink-panel px-6 py-6">
                <dt className="font-display text-2xl font-extrabold text-flare">{c.stat}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted">{c.label}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* The service. */}
        <div className="stagger mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {COMANAGEMENT.services.map((s) => (
            <div key={s.name} className="card flex flex-col p-6">
              <h3 className="text-lg leading-snug text-bone">{s.name}</h3>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{s.body}</p>
            </div>
          ))}
        </div>

        {/* The software. A real screenshot of the platform, with the live demo a click away. */}
        <div id="software" className="reveal mt-12 grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <a href={COMANAGEMENT.software.demo} rel="noopener" className="group block overflow-hidden rounded-xl2 border border-line" aria-label={`Open the ${COMANAGEMENT.software.name} demo`}>
            <Photo src={rgsOverview} alt={`A flower room in ${COMANAGEMENT.software.name}: the latest readings as rings against their setpoints, the room drawn from its profile, and the room profile beside it.`} sizes="(min-width: 1024px) 640px, 100vw" className="h-auto w-full transition-transform duration-300 group-hover:scale-[1.01]" />
          </a>
          <div>
            <p className="eyebrow">The software</p>
            <h3 className="mt-3 text-2xl text-bone">{COMANAGEMENT.software.name}</h3>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">{COMANAGEMENT.software.blurb}</p>
            <a href={COMANAGEMENT.software.demo} rel="noopener" className="btn-ghost mt-5">
              Open the demo
            </a>
            {/* The demo opens on a sign-in form. Without these it looked locked. */}
            <p className="mt-3 text-sm text-muted">
              Sign in with facility{" "}
              <span className="font-mono text-bone">{COMANAGEMENT.software.demoLogin.facility}</span> and passcode{" "}
              <span className="font-mono text-bone">{COMANAGEMENT.software.demoLogin.passcode}</span>.
            </p>
          </div>
        </div>

        {/* The price breakdown, in the proposal's own shape: the number big, the
            terms small under it, one box per tier. */}
        <div className="reveal mt-12">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="eyebrow">Price breakdown</p>
            <p className="text-sm text-muted">{COMANAGEMENT.rule}</p>
          </div>
          <div className="stagger mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {COMANAGEMENT.tiers.map((t) => (
              <div key={t.name} className="card p-4 sm:p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t.name}</p>
                <p className="mt-2 whitespace-nowrap font-display text-lg font-extrabold text-bone min-[360px]:text-xl min-[375px]:text-2xl sm:text-3xl">
                  {money(t.monthly)}
                  {t.open ? "+" : ""}
                  <span className="text-sm font-semibold text-muted">/mo</span>
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  {t.rooms}, or {t.lights}.
                </p>
              </div>
            ))}
          </div>
          {/* What every tier includes. It sat in four columns under the four service
              cards, where each line read as a caption for the card above it ("Clone,
              mother and veg advisory" under "Cost reduction"). Here, as on
              /co-management, and two across so it is not one line per tier either. */}
          <ul className="mt-6 grid gap-2 sm:grid-cols-2">
            {COMANAGEMENT.cadence.map((c) => (
              <li key={c} className="flex gap-3 text-sm leading-relaxed text-muted">
                <span className="mt-2 dot bg-ember" aria-hidden="true" />
                {c}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Link href="/co-management#apply" className="btn-primary">
              Apply for co-management
            </Link>
            <Link href="/co-management#conditions" className="text-sm font-semibold text-flare hover:underline">
              What your room needs first
            </Link>
          </div>
        </div>
      </section>
      )}
    </>
  );
}
