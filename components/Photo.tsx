import { getImageProps, type ImageProps } from "next/image";

/**
 * next/image's <Image>, drawn on the server as a plain <img> with the same srcset,
 * sizes, lazy loading and optimizer addresses.
 *
 * <Image> is client code, about 5.5KB of it on every page that uses one, and none of
 * what it adds runs here: no blur placeholder, no onLoad. The home page's own chunk
 * was nothing but that code, and every page loaded it again by prefetching the home
 * page through the logo. Measured with glaze's perf-check (2026-11-28): /consulting
 * carried it twice, once for its own photo and once in that prefetch, and was at
 * 161KB of JavaScript against a budget of 150.
 */
export default function Photo(props: ImageProps) {
  const { props: img } = getImageProps(props);
  // eslint-disable-next-line @next/next/no-img-element -- the point of this file
  return <img {...img} />;
}
