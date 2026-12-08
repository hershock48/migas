import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * A link to the home page, with an optional #section.
 *
 * Until 2026-12-08 this read the host in the browser: on the studio's test
 * address the home page was at /demo and "/" was the August proposal. The site
 * is on its own domain now and home is "/" everywhere, so this is a plain link.
 * It keeps its name because three files use it.
 */
export default function HomeLink({ hash = "", ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { hash?: string }) {
  return <Link href={"/" + hash} {...rest} />;
}
