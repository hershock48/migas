import type { NextConfig } from "next";

/**
 * Only directives that cannot break a script, a style or a form. There is no
 * script-src on purpose: Next writes inline scripts, and a nonce would make
 * every page dynamic. Every form on the site posts to the site, and the way
 * to the payment page is a link (/api/pay), never a form, so form-action
 * 'self' holds. frame-ancestors 'self' says what X-Frame-Options SAMEORIGIN
 * already said, in the header current browsers read first.
 */
const CSP = ["frame-ancestors 'self'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join("; ");

/**
 * Browser features the site never uses, turned off. The camera stays allowed
 * for the site itself, for the booking form's photos. Payment is left alone:
 * the card page is Stripe's own, and an Apple Pay button on this site later
 * would need it.
 */
const PERMISSIONS = ["camera=(self)", "microphone=()", "geolocation=()", "usb=()", "accelerometer=()", "gyroscope=()", "magnetometer=()", "browsing-topics=()"].join(", ");

const nextConfig: NextConfig = {
  // Every response announced "X-Powered-By: Next.js", on /admin too. It tells nobody anything they need.
  poweredByHeader: false,

  // AVIF first, for every browser that takes it, and WebP for the rest. A 390px phone at
  // 3x pulled 729KB of images on the home page as WebP only. One quality for every
  // photo, next/image's default 75, which Next encodes as AVIF 47: the room photos were
  // at 60, and AVIF at that (38) smeared the frost on the buds. Next 16 refuses a
  // quality missing from this list, so a new one has to be added here.
  images: { formats: ["image/avif", "image/webp"], qualities: [75] },

  experimental: {
    // Photos of a sick canopy come off a phone at 3–8 MB each, and a serverless
    // function's request body caps out around 4.5 MB on Vercel regardless of what is
    // set here. So the browser downscales before submitting (see components/Booking.tsx)
    // and this ceiling exists to catch the no-JS path with a readable error rather than
    // a silent 413. The real fix is client-direct upload to blob storage; the seam is
    // storeUploads in app/actions.ts.
    // 4,450,000 bytes, just under the hosting's cap whichever way it counts a
    // megabyte, and well over what the form sends (PHOTO_LIMITS holds the photos
    // to 4,000,000 together). It was "4.5mb", which is 4,718,592 bytes: between
    // the two, the laptop took a request the live site would have turned away.
    serverActions: { bodySizeLimit: 4_450_000 },
  },

  /**
   * Three sets, and the order matters: the first match wins.
   *
   * THE AGREEMENT lived in this repo at /agreement from September 3 to
   * September 10, 2026 (Anchor's clickwrap ported, lib/agreement.ts), then
   * moved to the studio site with the other custom orders: the migas row in
   * glazedweb/lib/customOrders.js renders glazedweb.com/agreement/migas and the
   * build page beside it. Anyone holding the old link lands on the right page.
   *
   * THE STUDIO'S TEST ADDRESS. Until 2026-12-08 migas.glazedweb.com served the
   * August proposal at its root and this site under /demo. Every page there
   * now goes to the same page on mi-gas.net, so a link he was texted in the
   * autumn still opens, and no second copy of the site sits where a search
   * engine can find it. /api is left alone on purpose: a pay link in an email
   * already sent is /api/pay on that host, and it keeps working there with no
   * hop in between. The proposal itself is gone from the repo.
   *
   * HIS OLD SQUARESPACE ADDRESSES, read from that site's own sitemap on
   * 2026-12-08. /reviews exists here under the same name. The shop and the
   * guide store are not coming back in that form (his direction on the call
   * of 2026-08-27, and no guide was ever sold), but their addresses are 307s and
   * not 308s, so a browser does not remember them for good if he changes his
   * mind.
   */
  async redirects() {
    const onTestHost = [{ type: "host" as const, value: "migas.glazedweb.com" }];
    const live = "https://mi-gas.net";
    return [
      { source: "/agreement", destination: "https://www.glazedweb.com/agreement/migas", permanent: true },

      { source: "/demo", has: onTestHost, destination: live, permanent: true },
      { source: "/demo/:path*", has: onTestHost, destination: `${live}/:path*`, permanent: true },
      { source: "/", has: onTestHost, destination: live, permanent: true },
      { source: "/:path((?!api/|_next/).+)", has: onTestHost, destination: `${live}/:path`, permanent: true },

      { source: "/home", destination: "/", permanent: true },
      { source: "/contact", destination: "/connect", permanent: true },
      { source: "/shop", destination: "/", permanent: false },
      { source: "/shop/:path*", destination: "/", permanent: false },
      { source: "/cart", destination: "/", permanent: false },
      { source: "/flower-guide", destination: "/#learn", permanent: false },
    ];
  },

  // The "noindex" header that kept the test copy out of search came off on
  // 2026-12-08, with the robots line in app/layout.tsx, the day the site moved
  // to mi-gas.net. What is left are the security headers.
  async headers() {
    return [
      // The site once sent none of them: a page could be framed by another
      // site, and a browser was free to guess a file's type. The last two were
      // added on 2026-11-30, for a site whose /admin lists callers' names,
      // emails and phones.
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: CSP },
          { key: "Permissions-Policy", value: PERMISSIONS },
        ],
      },
    ];
  },
};

export default nextConfig;
