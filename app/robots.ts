import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/**
 * Everything may be fetched, and the sitemap says what there is.
 *
 * /admin is not disallowed here, and that is on purpose. robots.txt governs
 * FETCHING, not indexing: a crawler told not to fetch a page never sees the
 * "noindex" on it, so an address it learned from a link elsewhere can still be
 * listed, with no title and no snippet. /admin, /co-management while it is
 * hidden, and the two /og-card canvases each carry their own noindex in their
 * metadata, and a crawler has to be allowed in to read it.
 *
 * Until 2026-12-08 the whole site was kept out of search by an X-Robots-Tag
 * header and a robots line in app/layout.tsx, because it was a test copy on
 * the studio's address. Both came off the day it moved to mi-gas.net.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
