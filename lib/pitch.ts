/**
 * THE TEST ADDRESS. On this host the root is the proposal and the site itself
 * is under /demo. next.config.ts does the split and has to name the same host;
 * it cannot import this file, so the two are kept in step by hand.
 * components/HomeLink.tsx reads these so the logo stays inside the site. Both
 * go away with the rest of the pitch scaffolding.
 *
 * A file of their own, with no imports, because HomeLink is client code on every
 * page: reading them from lib/site.ts put that whole file into every page's
 * JavaScript. lib/site.ts re-exports them, so they can still be read from there.
 */
export const PITCH_HOST = "migas.glazedweb.com";
export const PITCH_HOME = "/demo";
