"use client";

import "./globals.css";

/**
 * The last net: the root layout itself failed, so app/error.tsx, which draws
 * inside that layout, cannot show. Until 2026-11-30 the framework's blank
 * stock screen showed instead. This draws its own <html> and <body> with the
 * site's stylesheet and nothing else that could fail the same way: no header,
 * no fonts from the layout, plain links. The words are app/error.tsx's.
 * Try again is Next's retry(), which asks the server for the page again.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong - MI Gas</title>
        <main id="main" className="wrap py-24 sm:py-32">
          <p className="eyebrow">Something went wrong</p>
          <h1 className="mt-4 text-3xl sm:text-4xl">That did not work</h1>
          <p className="mt-4 max-w-xl leading-relaxed text-muted">
            The page hit an error on our side. If you were sending a form, it did not go through, so nothing was booked and nothing was sent. Try again, and if it keeps happening, send us a message.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => retry()} className="btn-primary">
              Try again
            </button>
            {/* Plain links, so the way out is a fresh load of a page that may still work. */}
            <a href="/connect" className="btn-ghost">
              Send a message
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
