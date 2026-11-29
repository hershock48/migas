"use client";

import { useEffect } from "react";

/**
 * Pause and play for the home page's endless motion: the sun's twelve layers and the
 * fire running through "Grow". WCAG 2.2.2 asks for a way to stop motion that starts on
 * its own, runs past five seconds and sits beside content, and there was none: only the
 * OS reduced-motion setting stopped it. Under that setting nothing moves, so this
 * button is hidden there.
 *
 * A button rather than letting the sun settle after a few seconds. The sun is the
 * page's centrepiece, drawn to burn (components/Sun.tsx), and on a phone it sits at
 * the foot of the first screen: settled, most visitors would only ever see it still.
 *
 * The choice is kept in this browser under "mg-motion". The script in app/layout.tsx
 * reads the same key before the first paint, so a sun that was stopped stays stopped
 * on the next visit instead of burning until this code loads.
 *
 * NO REACT STATE. data-motion on <html> is the state, and globals.css shows the icon
 * and the name that go with it. With state here the first paint always said "Pause"
 * over a sun the script had already stopped, until this code loaded (2026-11-28).
 */
const KEY = "mg-motion";

export default function MotionToggle({ className = "" }: { className?: string }) {
  useEffect(() => {
    // The head script ran on the first page of the visit. This covers a choice made
    // since, in another tab, before arriving here by a link.
    try {
      if (localStorage.getItem(KEY) === "paused") document.documentElement.dataset.motion = "paused";
    } catch {}
  }, []);

  function toggle() {
    const html = document.documentElement;
    const pause = html.dataset.motion !== "paused";
    if (pause) html.dataset.motion = "paused";
    else delete html.dataset.motion;
    try {
      if (pause) localStorage.setItem(KEY, "paused");
      else localStorage.removeItem(KEY);
    } catch {}
  }

  return (
    <button
      type="button"
      onClick={toggle}
      // 36px drawn, about 48px to a finger through the ::after. focus-visible:rounded-full
      // because the site's focus rule squares off a focused control's corners.
      className={`grid h-9 w-9 place-items-center rounded-full border border-line bg-ink/75 text-muted backdrop-blur-sm transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:border-edge hover:text-bone focus-visible:rounded-full motion-reduce:hidden print:hidden ${className}`}
    >
      {/* Both states, one shown at a time (globals.css). Hidden with display: none, so
          the name a screen reader reads is the shown one's. */}
      <svg aria-hidden viewBox="0 0 12 12" className="motion-pause h-3 w-3">
        <path d="M2.6 1.6h2.4v8.8H2.6zM7 1.6h2.4v8.8H7z" fill="currentColor" />
      </svg>
      <svg aria-hidden viewBox="0 0 12 12" className="motion-play h-3 w-3">
        <path d="M3.5 1.8v8.4L10.2 6z" fill="currentColor" />
      </svg>
      <span className="motion-pause sr-only">Pause the animation</span>
      <span className="motion-play sr-only">Play the animation</span>
    </button>
  );
}
