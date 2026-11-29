import type { Metadata } from "next";
import Link from "next/link";
import HomeLink from "@/components/HomeLink";
import { HAS_REVIEWS, NAV, PATREON, SITE } from "@/lib/site";

/* The tab and a screen reader said the home page's title here ("MI Gas -
   Commercial cannabis cultivation advice..."), so nothing told anyone the page
   was missing. Absolute rather than "Page not found" through the layout's
   "%s - MI Gas" template, so the name is there however Next resolves it. */
export const metadata: Metadata = {
  title: { absolute: `Page not found - ${SITE.name}` },
};

/**
 * A 404 that routes rather than apologises.
 *
 * Worth having on this build specifically: the live site has roughly twice as many product
 * URLs as it has products, so links to retired guide pages are already out there in DMs and
 * Patreon posts. Anyone following one should land somewhere useful.
 */
export default function NotFound() {
  return (
    <section className="wrap py-24 sm:py-32">
      <p className="eyebrow">404</p>
      <h1 className="mt-5 text-[2.4rem] leading-[1.05] sm:text-5xl">
        That page isn&rsquo;t here.
      </h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
        Some links from the old site no longer work. These are the pages that do.
      </p>
      {/* The home page, the header's pages (Reviews only once a real review exists,
          as in the header), plus Patreon: the old links that break are mostly guide
          pages, and the guides live there now. HomeLink, because on the test address
          "/" is the proposal. */}
      <ul className="mt-10 grid max-w-2xl gap-3 sm:grid-cols-2">
        <li>
          <HomeLink className="card lift flex items-center justify-between p-5 text-bone hover:border-edge hover:text-flare">
            The home page
            <span aria-hidden>&rarr;</span>
          </HomeLink>
        </li>
        {NAV.filter((i) => i.href !== "/reviews" || HAS_REVIEWS).map((i) => (
          <li key={i.href}>
            <Link
              href={i.href}
              className="card lift flex items-center justify-between p-5 text-bone hover:border-edge hover:text-flare"
            >
              {i.label}
              <span aria-hidden>&rarr;</span>
            </Link>
          </li>
        ))}
        <li>
          <a
            href={PATREON.url}
            rel="noopener"
            className="card lift flex items-center justify-between p-5 text-bone hover:border-edge hover:text-flare"
          >
            The guides, on Patreon
            <span aria-hidden>&rarr;</span>
          </a>
        </li>
      </ul>
    </section>
  );
}
