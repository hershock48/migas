import type { MetadataRoute } from "next";
import { COMANAGEMENT_LIVE, HAS_REVIEWS, SITE } from "@/lib/site";

/**
 * The pages a visitor can reach from the header, and no others. /reviews is
 * listed once a real review exists and /co-management once it is switched on,
 * by the same two constants that decide whether the header links to them.
 * /admin and the /og-card canvases are never listed.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/consulting", ...(COMANAGEMENT_LIVE ? ["/co-management"] : []), ...(HAS_REVIEWS ? ["/reviews"] : []), "/connect"];
  return paths.map((p) => ({ url: p === "/" ? SITE.url : `${SITE.url}${p}` }));
}
