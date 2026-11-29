"use client";

import { useEffect } from "react";

/**
 * Every admin action comes back to the page with an anchor at the message it
 * left (#calls, #blocks, #hours, #setup, or the row of a moved call). A page
 * loaded whole scrolls there by itself. With scripts on, the router keeps the
 * scroll position instead and ignores the anchor, so the line that said who
 * was just removed sat above the top of a phone's screen (seen 2026-11-28).
 * This moves the view to it. Nothing depends on it: with no script the page
 * works and lands in the same place.
 *
 * `at` is the time the server drew the page, so the move happens after every
 * action. It used to wait for the address to change, and the same action done
 * twice lands on the same address: the second "Blocked." stayed off screen.
 */
export default function ToMessage({ at }: { at: number }) {
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [at]);
  return null;
}
