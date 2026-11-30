import type { Instrumentation } from "next";

/**
 * One line in the hosting's log for every request the server failed on.
 *
 * Until 2026-11-30 a booking write that threw, or a reminder run that failed,
 * left only the framework's own stack in the log, with nothing to say which
 * page or which part of the site it was. This writes the error's code beside
 * what failed, so one search finds it.
 *
 * What is logged: the code (digest), the error's name and message, the route
 * (its pattern), whether it was a page, a form action or a route handler such
 * as the payment notice or the reminder job, the method, and the path with no
 * query string. What is never logged: the query string (a pay link carries
 * its key there), cookies, headers, or anything a visitor typed. An error
 * message can quote a value, so it is cut to 300 characters.
 *
 * It only logs. Nothing here may throw or wait on a network: a fault in the
 * reporting must never be the thing that fails a request. Nothing sends an
 * alert either. The log is where to look when Jake says something went wrong.
 */
export const onRequestError: Instrumentation.onRequestError = (err, request, context) => {
  try {
    const e = err as Error & { digest?: string };
    console.error(
      "[migas] request failed",
      JSON.stringify({
        digest: e?.digest,
        error: e?.name,
        message: String(e?.message ?? err).slice(0, 300),
        route: context.routePath,
        kind: context.routeType,
        method: request.method,
        path: String(request.path ?? "").split("?")[0],
      }),
    );
  } catch {
    /* never let the log line fail the request */
  }
};
