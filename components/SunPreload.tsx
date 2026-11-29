"use client";

/**
 * Starts the sun's flame texture with the fonts, on the home page only. On a throttled
 * phone that texture is the page's largest paint, and as a CSS background nothing asks
 * for it until the stylesheet has been parsed.
 *
 * A CLIENT COMPONENT, AND THAT IS THE FIX. It was preload() in app/page.tsx, a Server
 * Component, which writes the hint into the home page's RSC payload. Every other page
 * prefetches that payload through the logo's link home, and applying it applied the
 * hint: all five downloaded the 69KB texture at high priority and Chrome warned it went
 * unused (2026-11-28). A <link rel="preload"> written in a Server Component becomes the
 * same hint. Written here, the payload carries only a reference to this file, and the
 * link is drawn when the home page itself is.
 */
export default function SunPreload() {
  return <link rel="preload" href="/noise/plasma-a.webp" as="image" fetchPriority="high" />;
}
