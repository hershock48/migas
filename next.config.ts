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

  // ── The host split ──────────────────────────────────────────────────────────
  //
  // migas.glazedweb.com serves TWO things: the proposal at its root, and a full copy
  // of the client's site at /demo. mi-gas.net, when it becomes theirs, serves the site
  // at its root with no proposal anywhere.
  //
  // THESE MUST BE IN beforeFiles. A plain rewrites() array is afterFiles, which only
  // runs once Next has failed to find a page, and app/page.tsx already answers "/", so
  // the root rewrite would silently never fire and the proposal would never appear.
  //
  // Host-scoped rather than basePath: "/demo", because basePath is global to a build
  // and would bury the real site under /demo the day the domain goes live.
  //
  // One accepted wart: links inside the demo are root-relative, so the /demo prefix
  // drops off after the first click. Nothing 404s, and the alternative is rewriting
  // every href in the app for the benefit of a temporary host.
  //
  // The one link that wart broke was the home link. "/" on this host is the proposal,
  // so the logo took a visitor out of the site and into the pitch, and its prefetch
  // logged a 404 on every page. Found 2026-11-27. Home links go through
  // components/HomeLink.tsx, which sends them to /demo on this host. The host name
  // below has to match PITCH_HOST in lib/pitch.ts.
  //
  // Delete this block and public/pitch/migas the day they sign or pass.
  async rewrites() {
    const onPitchHost = [{ type: "host" as const, value: "migas.glazedweb.com" }];
    return {
      beforeFiles: [
        { source: "/", destination: "/pitch/migas/index.html", has: onPitchHost },
        { source: "/demo", destination: "/", has: onPitchHost },
        { source: "/demo/:path*", destination: "/:path*", has: onPitchHost },
      ],
    };
  },

  /**
   * The agreement lived in this repo at /agreement from September 3 to
   * September 10, 2026 (Anchor's clickwrap ported, lib/agreement.ts), then
   * moved to the studio site with the other custom orders: the migas row in
   * glazedweb/lib/customOrders.js renders glazedweb.com/agreement/migas and the
   * build page beside it. One home. Anyone holding the old link, including the
   * proposal as it was texted around between those dates, lands on the right
   * page. permanent: true is a 308, which preserves method.
   */
  async redirects() {
    return [{ source: "/agreement", destination: "https://www.glazedweb.com/agreement/migas", permanent: true }];
  },

  // This build is a pitch, not the client's live site. Until MI Gas signs, every
  // path must stay out of the index: it is a full copy of their content and must
  // never compete with mi-gas.net for their own name. Delete the X-Robots-Tag entry
  // below on the day it becomes their real site, and not before. The second entry
  // holds the security headers and stays.
  async headers() {
    return [
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // These stay on launch day; only the line above comes out. The site sent
      // none of them: a page could be framed by another site, and a browser was
      // free to guess a file's type. The last two were added on 2026-11-30, for
      // a site whose /admin lists callers' names, emails and phones.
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
