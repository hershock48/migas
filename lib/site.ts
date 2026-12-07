/**
 * Every fact about MI Gas, in one place.
 *
 * House rule, and it is not tidiness: a number typed into six pieces of copy gets
 * published wrong. Everything the site states about the business reads from here, so
 * a correction is one edit.
 *
 * THE OWNER CALL, 2026-08-27, which reshaped this file. He is in, and he gave
 * direction that retired half of what used to live here:
 *
 *   - Merch sales are off the site. MERCH is gone with the /shop page.
 *   - The site stops selling the guides. GUIDES and BUNDLE are gone with /guides;
 *     the Patreon is advertised instead of undercut. See PATREON below.
 *   - Consulting is $250 per hour, his number, stated on the call. His email of
 *     2026-11-04 replaced it with two prices, in SESSIONS below.
 *   - A new co-management offer, his whole outline, in COMANAGEMENT below.
 *   - Booking should adjust easily and land on his phone calendar. That work lives
 *     in lib/availability.ts and app/admin, not here.
 *
 * WHAT IS REAL AND WHAT IS NOT. Anything marked PLACEHOLDER was invented or inferred
 * and has to be confirmed before this goes live. The social links were read off
 * mi-gas.net directly and are his. The session prices are his, from his email of
 * 2026-11-04, and the co-management terms are his, from the call and his November
 * planning notes.
 *
 * ── HOUSE VOICE ──────────────────────────────────────────────────────────────────────
 * Measured against his own site, because "does it match?" deserves a count rather than an
 * impression. His homepage is ~100 words, every heading lowercase with no full stop, no
 * em-dashes, and it is first person plural: "grow with us", "shop mi gas gear", "follow us
 * on instagram", "teaching, training and advising for indoor cultivators around the world".
 * Warm, and it invites you in alongside him.
 *
 * Ours was none of that, and three habits were doing the damage:
 *
 *   1. FIRST PERSON, ALWAYS. Copy here said "he" 21 times — "He has read your intake",
 *      "Tell him about the room", "How did you find him?". Third person is how an agency
 *      describes a client, which is why the site could read as a case study about him
 *      instead of his own shop. It is now "we" throughout. The only third person left is
 *      in the dashed-border build notes and the PLACEHOLDER answers, which are addressed
 *      to us about him and come off at launch.
 *
 *   2. NO FULL STOP ON A HEADING FRAGMENT. 18 of 27 headings ended in one: "Start where
 *      you actually are." / "Three lengths." / "Between runs." A period on a fragment makes
 *      a line land like a verdict, which is a real device and a good one — until it is the
 *      only device, at which point the reader hears the rhythm instead of the content. Down
 *      to 3, and all three are complete sentences that earn it: the h1, the closing line,
 *      and "A program teaches. A call answers."
 *
 *   3. ANTITHESIS IS RATIONED. Nine "X, not Y" constructions: "not a forum thread", "not a
 *      highlight reel", "not the calendar", "not the introduction", "not a tip", "not a
 *      recording nobody rewatches". One is sharp. Nine is a tic, and it frames every claim
 *      against what somebody else does badly, which reads defensive on a site with real
 *      credentials. Down to three, each doing work a positive statement could not: a
 *      technical instruction ("day and night numbers, not averages"), a factual correction
 *      ("a proposal, not published prices"), and one joke ("Here for the growing, not the
 *      hoodie?").
 *
 * What deliberately did NOT change: the specificity. "Every call starts with an
 * eight-question room intake and your photos, read before you dial in" sells the actual
 * differentiator, and his own site never explains what a buyer gets. Sounding more like him
 * was never the goal — sounding like him on a better day was.
 * ─────────────────────────────────────────────────────────────────────────────────────
 */

/**
 * CO-MANAGEMENT IS HIDDEN FOR THE LAUNCH. Jake, by text on 2026-11-19: "we can
 * just hide the 3rd section (co-management and software) until its ready."
 * The site launches on the Patreon and the consulting calls.
 *
 * While this is false:
 *   - the home page has two ways in, not three, and stops after the call;
 *   - the header, the footer and the 404 page do not link to /co-management;
 *   - no sentence, FAQ answer, page description or structured data mentions it;
 *   - /co-management and its one-pager still open by their address, unlinked and
 *     marked noindex (app/co-management/layout.tsx), so he can keep reading them
 *     while they are finished. To turn them into a 404 instead, call notFound()
 *     in that layout.
 *
 * Nothing was deleted. Set this to true and every piece comes back as it was.
 * The platform itself (MI-Gas x Plantsman Management) is a separate site and is
 * not touched by this.
 */
export const COMANAGEMENT_LIVE = false;

/** The test address and the site's home on it. They live in lib/pitch.ts, which
 *  says why. */
export { PITCH_HOME, PITCH_HOST } from "./pitch";

export const SITE = {
  name: "MI Gas",
  // His Patreon describes the work more sharply than his own website does:
  // "Commercial cannabis cultivation advice, SOPs, and instruction." That is the
  // language that attracts a facility, where "for growers of all sizes" attracts a
  // hobbyist. The site now leads with the commercial framing.
  tagline: "Commercial cannabis cultivation advice, SOPs, and instruction",
  // 2026-11-11: was "Teaching, training and advising for indoor cultivators worldwide,
  // from inside a working commercial facility" (the original build's line, not his),
  // a three-verb list and a claim. These are the two facts behind "worldwide".
  blurb: COMANAGEMENT_LIVE
    ? "We run a licensed cultivation facility in Michigan. Calls and co-management are remote, so your rooms can be anywhere."
    : "We run a licensed cultivation facility in Michigan. Calls are remote, so your rooms can be anywhere.",
  // PLACEHOLDER. There is no email address anywhere on the current site; the only
  // route to him is an Instagram DM. This is the single biggest fix on the whole
  // build, and the address has to come from him. Everything that says "email" reads
  // this constant.
  email: "PLACEHOLDER@mi-gas.net",
  // PLACEHOLDER. No phone number is published. Leave null and the site renders no
  // phone anywhere rather than a broken tel: link.
  phone: null as string | null,
  /**
   * WHERE THIS BUILD IS SERVED, and it is not their domain. This said
   * "https://mi-gas.net" — the client's live Squarespace site — and it is metadataBase,
   * so every absolute URL in the page's metadata was built against it. Two consequences,
   * both live:
   *
   * og:image resolved to https://mi-gas.net/og.jpg. og.jpg is a file in THIS repo's
   * public/ folder, deployed to migas.glazedweb.com; nothing puts it on their Squarespace
   * domain. So Apple fetched the page fine, read the title, went looking for the image at
   * an address that has never had it, found nothing, and fell back to the compact card
   * with app/apple-icon.png in the little square slot. Which is exactly what he was
   * looking at: the right title, the right domain underneath, and the site favicon
   * instead of the card.
   *
   * og:url resolved to https://mi-gas.net, so every share of this pitch build named their
   * EXISTING site as its canonical address. A platform that follows og:url would have
   * shown their old Squarespace page to somebody we sent here deliberately.
   *
   * On the day this becomes their real site, this becomes https://mi-gas.net and
   * liveSite below goes away with the rest of the pitch scaffolding.
   */
  url: "https://migas.glazedweb.com",
  /** Their current Squarespace site. Referenced where we mean "their existing site",
   *  never as this build's own address. */
  liveSite: "https://mi-gas.net",
  // Note the capital M. His own site links to the lowercase form, which 403s.
  patreon: "https://www.patreon.com/Mi_gas_",
  instagram: "https://instagram.com/mi_gas_2.0",
  // PLACEHOLDER. The homepage claims "director of Michigan's top licensed cannabis
  // facility" and never names it. Naming it is the strongest credibility asset he
  // has going unused — but plenty of people in this industry deliberately keep their
  // employer separate from their personal brand. Ask before filling this in.
  facility: null as string | null,
  region: "Michigan",
} as const;

/**
 * THE PATREON, advertised rather than resold. His direction on the 2026-08-27 call:
 * remove the store, steer away from selling posts, and give the Patreon one section
 * that shows what it actually is, with the proof and a clickable link.
 *
 * Every number in `stats` was read off his public Patreon page on the date recorded,
 * so each one is checkable by anyone who clicks through. They will drift; the page is
 * the authority and this is a snapshot. Re-read the page and bump the date when they
 * are refreshed.
 *
 * `growth` and `quotes` are seams, empty on purpose. He offered his member-growth
 * history and his member comments on the call, and both only exist inside his own
 * Patreon dashboard. Until he exports them the section renders without a chart and
 * without quotes rather than with invented ones.
 */
export const PATREON = {
  url: "https://www.patreon.com/Mi_gas_",
  stats: {
    /** Free and paid together, Patreon's own figure on his public page. This is the
     *  "followers" number and the one the section leads with. */
    totalMembers: 756,
    paidMembers: 45,
    posts: 162,
    priceFrom: 100,
    /** The day the numbers above were read off the public page. */
    checkedOn: "August 28, 2026",
  },
  /**
   * PLACEHOLDER seam: [{ label: "2024", members: 12 }, ...]. Renders a growth strip
   * the moment it has two or more points.
   *
   * FILL THIS FROM HIS DASHBOARD'S TOTAL-MEMBER OR FOLLOWER HISTORY, NOT THE PAID
   * LINE, and here is why that warning earns this much comment. Graphtreon has
   * tracked his paid members daily since launch, and the public history reads:
   * Oct 2021: 6 → end 2021: 62 → end 2022: 110 → peak Dec 2023: 129 → end 2024: 85
   * → end 2025: 73 → Aug 2026: 45 (read 2026-08-28). A strip built from that line
   * showcases a three-year decline on his own homepage. The 756 total members are
   * the growing audience (Patreon's free tier arrived in 2023 and absorbed it), and
   * only his dashboard has that history. If his dashboard's line does not rise
   * either, the honest move is to ship no strip at all, and the section already
   * stands without one.
   */
  growth: [] as { label: string; members: number }[],
  /** PLACEHOLDER seam: member comments he picks, with whatever attribution each
   *  member agreed to. Same rule as REVIEWS: nothing invented, gaps shown honestly. */
  quotes: [] as { quote: string; who: string }[],
} as const;

/**
 * CONSULTING. Two lengths, two prices, his numbers from the 2026-11-04 email: a half hour
 * at $250, a full hour at $400. Not pro-rata (the hour is less than twice the
 * half), so each price is written, not derived. The 90-minute facility call
 * is gone with the email's two-option list.
 */
export type SessionType = {
  slug: string;
  name: string;
  minutes: number;
  price: number;
  forWho: string;
  includes: string[];
};

export const SESSIONS: SessionType[] = [
  {
    slug: "half",
    name: "Half hour",
    minutes: 30,
    price: 250,
    forWho: "Usually a run that's in trouble or a decision keeping you up at night. Also good for a second opinion before you change something.",
    // His word, 2026-11-27: nothing here promises "written recommendations" or
    // "written actions". What a caller gets afterwards is the call notes.
    includes: ["We read your profile and photos beforehand", "Call notes that detail the solutions and recommendations"],
  },
  {
    slug: "hour",
    name: "Full hour",
    minutes: 60,
    price: 400,
    forWho: COMANAGEMENT_LIVE
      ? "A grow that works but underperforms, a design or build-out, or a facility weighing co-management."
      : "A grow that works but underperforms, or a design or build-out.",
    includes: ["We read your profile and photos beforehand", "Call notes that detail the solutions and recommendations", "One follow-up question thread"],
  },
];

/** What a call is for, in his words from the email. */
export const CONSULT_TOPICS = [
  "Advice on a project you are planning",
  "Improving cultivation practices",
  "Design and build-out",
  "Troubleshooting a run that is going wrong",
] as const;

/**
 * What to have open before the call. It sits beside the booking form on
 * /consulting; it used to sit after the form and after the callback box, which
 * is to say after anyone needed it.
 */
export const HAVE_READY = [
  "Your last two runs' yields, and what you changed between them.",
  "Runoff EC and pH if you take them, in and out, for the last week.",
  "Room temperature, humidity and CO₂ over a 24-hour cycle. Day and night numbers, not averages.",
  "A wide shot of the canopy plus close-ups of whatever is wrong.",
  "Your feed chart, even if it's the one off the bottle.",
] as const;

/**
 * The four Instagram posts and four Patreon posts the home page shows, two by
 * two, per his email. These are HIS PICKS: he texted the eight links to Kevin
 * on the call of 2026-11-22. The links are the posts' own addresses with the
 * share-tracking part cut off.
 *
 * THE PICTURES ARE THE POSTS' OWN (2026-11-30). He sent links, and until he
 * said the pictures could be copied each tile showed one of his room
 * photographs instead. Now each shows its post's picture, squared for the
 * tile, in public/assets/instagram. For the two photo posts that is the
 * first picture of the post. The other two are reels, and what they show is
 * a sensor graph: the first tile is the cover he picked for the reel, cut to
 * the graph, and the fourth is the reel's opening frame, because its cover
 * exists only as a 320-pixel thumbnail. `caption` describes the picture on
 * the tile, as its alt text; it is not the post's caption.
 */
export const INSTAGRAM_POSTS: readonly { href: string; caption: string }[] = [
  { href: "https://www.instagram.com/reel/DeNB5UNpKMA/", caption: "A week of water content and EC lines on a flower room's sensor graph" },
  { href: "https://www.instagram.com/p/DWsGF1zD6Sk/", caption: "A flower room in late flower, the canopy even from wall to wall" },
  { href: "https://www.instagram.com/p/CtaXe0dNg90/", caption: "Late flower under LED bars, colas above the trellis posts" },
  { href: "https://www.instagram.com/reel/C8AHbcTRbpS/", caption: "Three days of water content and EC on a sensor graph" },
];

/**
 * Titles are the posts' own, shortened where the rest of the title moved into
 * the line under it. Each blurb says only what its title says. "Callus
 * Tech" has none, because its title does not say what the post covers and we
 * will not guess at his work.
 */
export const PATREON_POSTS: readonly { kind: string; title: string; blurb?: string; href: string }[] = [
  {
    kind: "Guide",
    title: "Rockwool Series: Veg Guide",
    blurb: "The veg guide from the rockwool series, written with Botany Dropout.",
    href: "https://www.patreon.com/Mi_gas_/posts/rockwool-series-171183623",
  },
  {
    kind: "SOP",
    title: "Late Flower and Finish SOP",
    blurb: "The late flower and finish SOP, from the grower spotlight on Chubbys Cannabis.",
    href: "https://www.patreon.com/Mi_gas_/posts/late-flower-sop-127902826",
  },
  {
    kind: "Guide",
    title: "Handwater to Automated: Making the Switch",
    blurb: "Moving a room from hand-watering to automated irrigation. This one is in Spanish.",
    href: "https://www.patreon.com/Mi_gas_/posts/handwater-to-89785388",
  },
  { kind: "Post", title: "Callus Tech", href: "https://www.patreon.com/Mi_gas_/posts/callus-tech-79831765" },
];

/**
 * CO-MANAGEMENT. His outline from the 2026-08-27 call, close to verbatim: we run the
 * irrigation and the environment remotely, the head grower on the ground runs the
 * program, and the room gets the results of the licensed facility's playbook without
 * hiring its director.
 *
 * Facts that are his, from the call: the service list, the sensor requirement
 * including the TrolMaster rule (narrowed on 2026-11-16 to substrate sensors
 * used alone; their environmental sensors are approved), the head-grower condition, the relocation
 * network, optional site visits, genetic sourcing through Bractworx or another
 * nursery, and design-build as an ask.
 *
 * PRICING CHANGED 2026-11-04. The per-light range from the August call ($50 to
 * $150 a light, project minimum unnamed) is retired. Co-management now runs on
 * the platform (MI-Gas x Plantsman Management; Remote Grow Solutions until he
 * renamed it on 2026-11-16) and is priced by its tiers, which are his
 * numbers from his November planning notes: four tiers set by flowering lights
 * or flower rooms, the higher one wins. The same four live in the platform's
 * lib/pricing.ts; change both together.
 */
export const COMANAGEMENT = {
  // The one paragraph that says what co-management is. It was typed out twice, on the
  // page and on the one-pager, which is how two copies drift; both read this now.
  intro:
    "We steer irrigation and climate remotely, off your own sensor data, and your head grower handles the floor. It's the same program we run in our own licensed facility.",
  tiers: [
    { name: "Essential", rooms: "1 to 2 flower rooms", lights: "up to 100 lights", monthly: 2000, open: false },
    { name: "Professional", rooms: "3 to 5 flower rooms", lights: "101 to 400 lights", monthly: 4000, open: false },
    { name: "Advanced", rooms: "6 to 8 flower rooms", lights: "401 to 750 lights", monthly: 6000, open: false },
    { name: "Enterprise", rooms: "9 or more flower rooms", lights: "751 or more lights", monthly: 8000, open: true },
  ],
  rule: "If your room count and your light count land in different tiers, you pay the higher one. They're never added together.",
  // HIS ANSWERS OF 2026-11-16. "The client must provide data daily." And three
  // levels of service: "Remote - once per week call and review. Middle - 3 times
  // per week review. 1 day call. Top tier - daily review and multiple calls per
  // week." Until then this list promised three check-ins a week and one call,
  // the same for everybody. PLACEHOLDER: "Middle" and "Top" are his working
  // words, and what a level does to the price above is not stated, so no line
  // here ties a level to a price. The same three live in the platform's
  // lib/site.ts (SERVICE_LEVELS); change both together.
  cadence: [
    "Your team enters every flower room's data daily, from a phone, a few minutes a room",
    "Three levels of service. Remote: reviewed once a week, one call a week. Middle: reviewed three times a week, one call a week. Top: reviewed every day, several calls a week",
    "A written report every week, covering the week behind and the week ahead",
    "Clone, mother and veg advisory included at no extra cost",
  ],
  /** The KPIs co-management is judged on, his list. */
  kpis: ["Runs per year", "Yield per square foot", "Consistency, run to run", "Quality: potency, terpenes, appearance", "Revenue per pound"],
  software: {
    // His name for it since 2026-11-16, spelled as he wrote it. The address below
    // keeps the old name until Kevin renames the host.
    name: "MI-Gas x Plantsman Management",
    url: "https://remotegrowsolutions.vercel.app",
    demo: "https://remotegrowsolutions.vercel.app/login",
    // The demo is a sign-in form, so a button that only links to it reads as locked
    // (Kevin, 2026-11-11). The platform prints these on its own login page; the
    // facility's data is sample data that resets on its own.
    demoLogin: { facility: "demo", passcode: "grow-demo" },
    blurb:
      "Each flower room shows its readings against its own setpoints, its irrigation schedule shot by shot, and the day's task list for your team. Your team logs what the sensors can't measure, runoff by feed zone included, and we read it before each call. The weekly report lives there too.",
  },
  services: [
    {
      name: "Irrigation",
      body: "We set shot sizes, timings and dryback targets off your sensor data and adjust them run by run. How often we read the numbers is the level you're on, from once a week to every day.",
    },
    {
      name: "Environmental parameters",
      body: "Temperature, humidity and VPD targets for each phase, with day and night set separately, adjusted as the canopy develops.",
    },
    {
      name: "Labor scheduling",
      body: "Defol, transplant, flip and harvest planned around the crew you have and the days they work.",
    },
    {
      name: "Cost reduction",
      body: "We go through feed, media and labor costs against what the room needs. In our own rooms, cutting back on salts lowered nutrient cost and yield held. What you can cut depends on where your money is going.",
    },
  ],
  /** The conditions, stated up front because they filter better than a form does. */
  requirements: [
    {
      name: "Substrate sensors we can read",
      body: "Aroya, Pinnacle, Growlink or similar. Remote steering is only as good as the data. TrolMaster substrate sensors can't be a room's only substrate sensors. TrolMaster environmental sensors are approved.",
    },
    {
      name: "A head grower who runs the program",
      body: "Someone on site has to own the day to day and follow the plan. We can set the numbers from here, but we can't be in the room.",
    },
  ],
  extras: [
    {
      name: "Head growers, ready to relocate",
      body: "We know experienced commercial head growers who are open to relocating, if your room needs someone on site.",
    },
    {
      name: "On-site visits, if you want them",
      body: "Regular in-person visits are optional and scheduled around your runs.",
    },
    {
      name: "Genetic sourcing included",
      body: "Clean cuts through Bractworx or another nursery we trust, so a new strain doesn't bring pests or disease in with it.",
    },
    {
      name: "Design-build, by conversation",
      body: "We take on new rooms and retrofits case by case. Ask about it on the call.",
    },
  ],
} as const;

/**
 * The co-management FAQ: what a licensed operation asks before letting outsiders
 * steer its rooms. Same convention as FAQ below: an answer only he can give is
 * marked PLACEHOLDER, and components/Faq.tsx leaves that question off the page
 * until the answer is written.
 */
export const COMANAGE_FAQ = [
  {
    q: "Is what we share with you confidential?",
    a: "PLACEHOLDER: a facility won't share its sensor feed and its numbers without an answer, and for co-management it's usually the first thing they ask. It should be in your own words.",
  },
  {
    q: "Who reads our data?",
    a: "We do. Your feed is read by the same grower who runs our own licensed rooms, against the same program.",
  },
  {
    q: "What happens in the first week?",
    a: "PLACEHOLDER: what happens between signing and a normal week is your process, and we don't want to guess at it.",
  },
  {
    q: "How long are we committing for?",
    a: "PLACEHOLDER: term and notice are your call. Decide them along with the onboarding fee and billing.",
  },
  {
    q: "Why tiers by rooms and lights?",
    a: "Because you can work out the price before we talk. Room count tells us how much there is to manage and light count tells us how big the production is. Whichever puts you higher sets the tier, and the tier doesn't change with the price per pound.",
  },
  {
    q: "Where do you co-manage?",
    a: "Anywhere we can read your sensors remotely. In-person visits and rooms outside Michigan are case by case.",
  },
];

/**
 * The co-management application, from Kevin's notes of the same call: "enter in a
 * bunch of info about their grow and what they're looking for to become a client."
 * This is that form's question list, and like INTAKE above, the questions ARE the
 * product: flower rooms and lights set the tier, the higher of the two, and the
 * sensor platform qualifies the room, so the application collects exactly what the
 * first call needs. It asked for lights only until 2026-11-28.
 *
 * CAPTURE, DO NOT WALL. The sensor list deliberately includes the answers that fail
 * the stated conditions (TrolMaster, none yet). The page says the conditions plainly;
 * a facility that applies anyway is a lead he may still want, on his terms, and a
 * form that refuses to submit teaches nothing except that the site is broken. His
 * ticket prints the answer and he decides.
 */
export const COMANAGE_APPLY = [
  { id: "name", label: "Your name", type: "text", required: true },
  { id: "email", label: "Email", type: "email", required: true },
  { id: "phone", label: "Phone", type: "tel", required: false },
  { id: "facility", label: "Facility or company", type: "text", required: false },
  {
    id: "state",
    label: "State the rooms are in",
    type: "text",
    // That sentence was the placeholder, which a half-width field cut off at "other
    // states are c" and which disappeared as soon as the visitor started typing.
    hint: "Calls are remote. Ask us about rooms outside Michigan.",
    placeholder: "e.g. Michigan",
    required: true,
  },
  {
    id: "rooms",
    label: "How many flower rooms?",
    type: "text",
    placeholder: "e.g. 2",
    required: true,
  },
  {
    id: "lights",
    label: "How many lights?",
    type: "text",
    placeholder: "e.g. 120",
    required: true,
  },
  {
    id: "sensors",
    label: "Substrate sensors",
    type: "select",
    options: [
      "Aroya",
      "Pinnacle",
      "Growlink",
      "Other substrate sensors",
      "TrolMaster only",
      "No sensors yet",
    ],
    required: true,
  },
  {
    id: "media",
    label: "Growing media",
    type: "select",
    // Same list the consult intake uses, so his tickets speak one language.
    options: ["Rockwool", "Coco", "Soil / living soil", "Peat blend", "Rockwool + coco", "Other"],
    required: true,
  },
  {
    id: "headGrower",
    label: "Head grower on the ground",
    type: "select",
    options: [
      "Yes, and they will run the program",
      "Hiring one now",
      "No, we would need one",
    ],
    required: true,
  },
  {
    id: "goal",
    label: "What are you looking for out of co-management?",
    type: "textarea",
    placeholder:
      "Where the room is now, and where it's losing money or consistency.",
    required: true,
    wide: true,
  },
] as const;

/**
 * The intake questions.
 *
 * This is the part no scheduling tool gives you, and the part worth building: the
 * questions themselves. They deliberately mirror his own guide topics — flower, veg,
 * run-off, hand-water to automation — so the form reads as his system rather than a
 * generic contact form, and so his answer is already half-formed before the call.
 *
 * He will have a better list than this. That list IS the product; get it from him.
 */
export const INTAKE = [
  // The facility profile, first, per the 2026-11-04 email: "fill out facility
  // profile onboarding form for time efficiency." Three questions that place
  // the room before the room questions start.
  {
    id: "facility",
    label: "Your facility: rooms and lights",
    type: "text" as const,
    // A hint rather than a placeholder when the example is longer than the field.
    // See the intake loop in components/Booking.tsx for what the placeholder did.
    hint: "For example: 4 flower rooms and 168 lights, plus a veg and a mother room.",
    required: true,
  },
  {
    id: "sensors",
    label: "Sensors you run",
    type: "select" as const,
    options: ["Aroya", "Pinnacle", "Growlink", "TrolMaster", "Other", "None yet"],
    required: false,
  },
  {
    id: "climate",
    label: "HVAC and dehumidification",
    type: "text" as const,
    hint: "Brand and capacity per room, if you know it.",
    required: false,
  },
  {
    id: "stage",
    label: "What stage is the room in right now?",
    type: "select" as const,
    // Phase names and day ranges are his, from his own published bloom program:
    // days 1-21 post-transplant and stretch, 22-44 end of stretch and bulking,
    // 45 onward ripening and flush. A grower answering in those terms hands him an
    // answer already mapped to the schedule, and reads phase names he will recognise
    // from the guide he is thinking about buying. Same select, no extra friction.
    options: [
      "Clone / early veg",
      "Late veg",
      "Just flipped",
      "Stretch (day 1-21)",
      "Bulking (day 22-44)",
      "Ripening / flush (day 45+)",
      "Between runs",
    ],
    required: true,
  },
  {
    id: "canopy",
    label: "Canopy size",
    type: "select" as const,
    options: ["Under 100 sq ft", "100-500 sq ft", "500-2,000 sq ft", "2,000-10,000 sq ft", "Over 10,000 sq ft"],
    required: true,
  },
  {
    id: "media",
    label: "Growing media",
    type: "select" as const,
    options: ["Rockwool", "Coco", "Soil / living soil", "Peat blend", "Rockwool + coco", "Other"],
    required: true,
  },
  {
    id: "watering",
    label: "How are you feeding?",
    type: "select" as const,
    options: ["Hand-water", "Drip, on a timer", "Drip, sensor-driven", "Flood and drain", "Mixed"],
    required: true,
  },
  {
    id: "lights",
    label: "Lights: type and wattage per light",
    type: "text" as const,
    hint: "For example: 8 × 720W LED, or 12 × 1000W DE HPS. Add PPFD or DLI if you have it.",
    required: true,
  },
  {
    id: "nutrients",
    label: "Nutrient line",
    type: "text" as const,
    placeholder: "Brand and line, or your own salts",
    required: true,
  },
  {
    id: "runoff",
    // Volume first. His runoff method is explicit that if EC and pH look wrong AND
    // the volume is wrong, you fix the volume and re-read before touching the recipe.
    // This asked for the two readings and never asked for the number that qualifies
    // them, so the single most useful answer was the one it could not receive.
    label: "Runoff: how much, and EC and pH if you measure them",
    type: "text" as const,
    hint: "For example: 20% runoff, in 3.0 EC / 5.9 pH, out 4.8 EC / 6.4 pH. Volume alone is useful.",
    required: false,
  },
  {
    id: "problem",
    label: "What do you want to come out of the call?",
    type: "textarea" as const,
    placeholder:
      "What's happening, when it started, and what you've already tried.",
    required: true,
  },
] as const;

/**
 * His six reviews, typed up on 2026-11-30 from the image files on
 * mi-gas.net/reviews (R1.png to R6.png), with his permission. As images the
 * words were invisible to Google and to a screen reader.
 *
 * The words are the reviewers', letter for letter, including the fourth one's
 * grammar. Only the capitals changed: five of the six images set the quote in
 * capitals as a matter of style. Each image shows a small profile picture and
 * no name, so no name is given here and the pictures were not copied. `who`
 * is empty until he says how each person agreed to be named.
 */
export const REVIEWS: { quote: string; who: string; context: string }[] = [
  { quote: "Best $3.33 a day spent", who: "", context: "" },
  { quote: "I've been a member of your Patreon for a month now and your posts have helped out tremendously!", who: "", context: "" },
  { quote: "Your Patreon is probably the best thing on the internet!", who: "", context: "" },
  { quote: "I mainly subscribed to your Patreon for the clone info and some of the insight on Athena nutes but getting so much more helpful into that I wasn't expecting to get", who: "", context: "" },
  { quote: "Really appreciate your approach and support for the growers, man... thank you for the kind words of empathy to the community", who: "", context: "" },
  { quote: "I was at bloom week 7 thinking it was all over when I started applying your stuff and man it made a comeback. I'm going to be running it your guides way and can't wait for the results!", who: "", context: "" },
];

/**
 * The three credibility lines under the hero.
 *
 * Each one is a claim, so each one has to be defensible. These are drawn from what
 * his own site and Patreon already say. Nothing here is an achievement nobody
 * published.
 *
 * WHAT THIS STRIP USED TO BE, AND WHY IT CHANGED. It read "Licensed / 4 / SOPs"
 * and it was not doing the job. Twice it was deferred on the belief that fixing
 * it needed a licence class, a licence number and a canopy figure that only he
 * could supply.
 *
 * His own long-form writing says that is not what he thinks proves anything:
 *
 *   "I don't see them backed up with the work! They usually feature some random
 *    up close nug shots, shots of gardens with somewhat questionable health...
 *    It's hard to even tell if they are their own pictures. You can see the same
 *    rooms every time in our shots, over and over again with new plants and the
 *    same consistent success and quality."
 *
 * So his proof is the rooms over time plus deltas he has already stated in
 * public, and all three lines above are his, not ours. See
 * glaze/clients/migas-voice.md in the glazedweb repo for the sourcing.
 *
 * "Licensed" came out when the hero paragraph and the meta description both said
 * licensed Michigan facility. Three times on one page is the repetition rule, and
 * a strip is worth more carrying something the hero cannot. His wording of
 * 2026-11-27 replaced that hero paragraph, so only the meta description says it now.
 *
 * ALL THREE ARE PLACEHOLDER UNTIL HE CONFIRMS THEM. The +25-30% and the operating
 * history come from posts of a particular date and those numbers move. Ask him
 * which figures he is happy to publish, and run any licence wording past him
 * separately, because what a licensed operator may claim about their licence is
 * his lawyer's question and not ours.
 */
export const CREDS = [
  // PLACEHOLDER on all three figures until he confirms them. See below.
  {
    stat: "+25-30%",
    label: "Average THC per strain, after we moved the program to lower EC",
  },
  {
    stat: "Same rooms",
    label: "Every run shot in the same rooms, new plants, one after another",
  },
  {
    stat: "Tissue tested",
    label: "Foliar analysis run on our own crop, results published",
  },
];

/**
 * Numbers on the fertigation diagram (components/FeedRig.tsx, on /co-management).
 * PLACEHOLDER, and of everything invented in this build these are the ones that would
 * embarrass him fastest: a specific runoff target on a consultant's page reads as his
 * recommendation. They are illustrative only, they
 * live here so they are one edit, and they either come from him or the labels go
 * generic before launch.
 */
export const DIAGRAM = {
  inLabel: "Feed in",
  // Two short lines rather than one long one, and that is a layout decision as much as a
  // typographic one: "3.0 EC · 5.9 pH" set on one line needed a label column wide enough
  // to hold it, which squeezed the drawing itself into half the frame on a phone. Split,
  // the column is half as wide and the rig is a quarter bigger.
  inValues: ["3.0 EC", "5.9 pH"],
  outLabel: "Runoff out",
  outValues: ["4.8 EC", "6.4 pH"],
  caption:
    "Example numbers, not targets. When runoff EC comes back higher than the feed, salt is building up in the media, and reading runoff is how you catch it.",
};

/**
 * THE LINK PREVIEW IMAGE, in one place, because Next does NOT deep-merge `openGraph`.
 * A page that defines its own openGraph REPLACES the parent's object rather than adding
 * to it, so a page that sets its own title there and leaves out the image is shared
 * with no picture. The retired guide pages did exactly that. Spread this into any
 * openGraph block instead of restating it.
 */
export const OG_IMAGE = {
  url: "/og.jpg",
  width: 1200,
  height: 630,
  alt: "The MI Gas mark over a burning sun, with the words Grow with us",
} as const;

/**
 * AVAILABILITY: the defaults. lib/availability.ts lays the hours saved on /admin (one
 * JSON document in the Blob store) over these, and he saved his own there on the call
 * of 2026-11-22. These windows are a plausible shape for a working facility director,
 * not his calendar.
 *
 * Slots are generated in lib/slots.ts and rendered as real radio inputs, so the booking
 * form works with JavaScript switched off. Booked calls and his calendar feed
 * (lib/busy.ts) take times off the grid. The README's booking section has the rest.
 *
 * Times are shown in one timezone, labelled, rather than guessed from the visitor's
 * browser. A wrong timezone is a missed call.
 */
export const AVAILABILITY = {
  timeZone: "America/Detroit",
  timeZoneLabel: "Eastern (Michigan)",
  /** 0 = Sunday. Windows are local to timeZone. */
  windows: [
    { day: 1, from: "09:00", to: "12:00" },
    { day: 2, from: "09:00", to: "12:00" },
    { day: 2, from: "14:00", to: "17:00" },
    { day: 3, from: "14:00", to: "17:00" },
    { day: 4, from: "09:00", to: "12:00" },
    { day: 4, from: "14:00", to: "17:00" },
  ],
  /** Days ahead to offer. Two weeks looks booked without looking absent, and keeps the
   *  server-rendered slot grid to a size a phone can hold. */
  horizonDays: 14,
  /** Nothing inside this many days, so intake and photos land before the call. */
  leadDays: 2,
  stepMinutes: 30,
} as const;

/** What it takes to move a call. One sentence in one place, because the FAQ,
 *  the booking form, its confirmation and the grower's email all say it.
 *  His rule of 2026-12-07, relayed by Kevin: "ability to reschedule anytime w
 *  no limitations as long as the calendar is free". It replaced the 24 hours'
 *  notice he had agreed to on the call of 2026-11-22. */
export const MOVE_NOTICE = "Any open time works, and no notice is needed.";

/** His rule of the same day: "No refunds". Said before the booking is sent, in
 *  the FAQ and in the confirmation, so nobody pays without having been told. */
export const REFUND_RULE = "Calls are not refunded.";

/** How the call happens, for the booking form. His answer of 2026-12-07: a
 *  scheduled video call, cameras optional. lib/call.ts has the link. */
export const CALL_HOW = "The call is by video, and you can keep your camera off.";

/**
 * What happens around the call. This is the actual answer to "make the whole
 * experience better" — the booking widget is not the product, the choreography is.
 */
export const PROCESS = [
  {
    step: "Before",
    title: "You fill in the profile",
    body:
      "It covers rooms, lights, sensors, stage, media, feed and runoff, plus photos of the problem. It takes a few minutes.",
  },
  {
    step: "The call",
    // Deliberately NOT "the call opens at the diagnosis", which was the first rewrite: this
    // step sits on the consulting page directly under an h1 reading "A call that starts at the
    // diagnosis", and the two said the same thing twice within one screen. A step title should
    // add the next fact, not restate the heading above it.
    title: "We start on the problem",
    body:
      "We go through what we saw in your profile and photos, and what to change first.",
  },
  {
    step: "After",
    // Was "You get next steps in writing" and "a short list of next actions". Changed with
    // the lines under each session (his note, 2026-11-27), so the page says one thing.
    title: "You get the call notes",
    body:
      "They detail the solutions and recommendations, so someone on your team can start on Monday without having been on the call.",
  },
];

/**
 * FAQ, on /consulting. An answer only he can give is marked PLACEHOLDER, and
 * components/Faq.tsx leaves that question off the page until it is written. Every
 * answer below is written.
 */
export const FAQ = [
  {
    q: "How do I pay?",
    // PLACEHOLDER. Genuinely unresolved and not a detail: Stripe's published
    // restricted-business list prohibits "Courses and information on cultivating
    // marijuana", and Calendly, Acuity and Setmore all settle through Stripe, Square
    // or PayPal. This is the single biggest open question on the build. The card step
    // is built (lib/pay.ts) and stays off until he settles who processes his payments.
    // Two answers, because which one is true depends on whether the card step is on
    // (STRIPE_SECRET_KEY). The page picks; see app/consulting/page.tsx. The old single
    // answer covered both with "if the card step is not showing", which asked the visitor
    // to work out the site's configuration.
    a: "By card when you book. A half hour is $250 and a full hour is $400.",
    // "With your booking confirmation" was not true: the automatic email says the
    // invoice comes when he confirms the time, and the site calls that email the
    // confirmation (audit, 2026-11-28).
    aInvoice: "We email an invoice when we confirm your time, and you pay it before the call. A half hour is $250 and a full hour is $400.",
  },
  {
    q: "What if I need to move it?",
    // It was 24 hours' notice, agreed on the call of 2026-11-22. On 2026-12-07 he
    // changed it: any time, no limits, as long as the calendar is free.
    a: `Reply to your confirmation email and we'll move it. ${MOVE_NOTICE}`,
  },
  {
    // His words, 2026-12-07: "No refunds but ability to reschedule anytime".
    q: "Can I get a refund?",
    a: `No. ${REFUND_RULE} If the time stops working for you, move the call instead.`,
  },
  {
    // His words, 2026-12-07: a scheduled video call, "that way its not who calls
    // who", and "the option for cameras off if they just want it to be a call".
    // The answer holds whether or not the link is set yet (lib/call.ts).
    q: "How does the call happen?",
    a: "By video, at the time you booked. We email you the link and you join from it, so nobody has to call anybody. You can keep your camera off if you'd rather just talk.",
  },
  {
    // His answer, relayed by Kevin on 2026-11-27: "yes its confidential". The
    // wording is ours. On the call of 2026-11-22 he said he may run an AI
    // note-taker, and this answer does not mention one: if he does, it wants a
    // sentence here saying so.
    q: "Is what I tell you confidential?",
    a: "Yes. What you tell us about your operation, and the photos you send, stay between us. We don't share them and we don't post them.",
  },
  {
    q: "Will you look at photos before the call?",
    a: "Yes. The booking form takes up to four photos, and we look at them first.",
  },
  {
    q: "Do you consult outside Michigan?",
    a: COMANAGEMENT_LIVE
      ? "Yes. Calls are remote and the methods aren't specific to one state. Co-management and facility work outside Michigan are case by case."
      : "Yes. Calls are remote and the methods aren't specific to one state. Facility work outside Michigan is case by case.",
  },
  {
    q: "What does co-management need from my room?",
    a: "It needs substrate sensors we can read remotely (Aroya, Pinnacle, Growlink or similar) and a head grower on site who will run the program. We don't take on a room without both. There's more on the co-management page.",
  },
].filter((f) => COMANAGEMENT_LIVE || !/co-management/i.test(f.q));

export const NAV = [
  { href: "/consulting", label: "Consulting" },
  { href: "/co-management", label: "Co-Management" },
  { href: "/reviews", label: "Reviews" },
  { href: "/connect", label: "Connect" },
].filter((i) => COMANAGEMENT_LIVE || i.href !== "/co-management");

/**
 * The two reviews shown on /consulting, above the booking form. The audit of
 * 2026-11-28 found nothing there to tell a doubtful visitor that anyone had
 * been helped. These two are chosen because they speak of his help in general:
 * a room that came back, and how he treats growers. The other four are about
 * the Patreon (three by name, one by its price), and beside a Book button they
 * would read as reviews of a call, which none of the six is. Picked by their
 * words, so a change to the order of REVIEWS cannot swap in another. The room
 * that came back goes first.
 */
export const CONSULT_REVIEWS = ["I was at bloom week 7", "Really appreciate your approach"].flatMap((start) => REVIEWS.filter((r) => r.quote.startsWith(start)));

/** True once REVIEWS holds a real quote. Until then /reviews is a 404, and the header,
 *  the footer and the 404 page leave it out. */
export const HAS_REVIEWS = REVIEWS.some((r) => !r.quote.startsWith("PLACEHOLDER"));

export const money = (n: number) =>
  n % 1 === 0 ? `$${n.toLocaleString("en-US")}` : `$${n.toFixed(2)}`;
