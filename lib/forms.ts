/**
 * Shared form types and constants.
 *
 * These live here rather than in app/actions.ts for a hard reason, not a tidy one: a file
 * marked "use server" may only export async functions. Exporting a plain object from it —
 * an initial state, a limits constant — fails the build with `A "use server" file can only
 * export async functions, found object`, and the error names the file, not the export, so
 * it is slower to place than it looks.
 */

export type FormState = {
  status: "idle" | "error" | "done";
  errors?: Record<string, string>;
  /** Echoed back so a failed no-JS submit does not empty the form the visitor just filled
   *  in. With JavaScript the DOM keeps the inputs and this goes unused. */
  values?: Record<string, string>;
  reference?: string;
  summary?: string[];
  /** His Instagram, offered beside a message that did not reach him: the one way
   *  to him that does not go through this site. */
  instagram?: string;
  /** A data: URL holding the .ics for a confirmed booking. Inline rather than a route,
   *  because the file is already in the response that rendered the confirmation — no
   *  storage, no second request, nothing to expire. */
  ics?: string;
  /**
   * WHETHER THE MAIL ACTUALLY WENT OUT. sendMail already returned this and every caller
   * threw it away, so the confirmation asserted "a copy is on its way to your inbox"
   * whether or not anything had been sent. With SMTP unset — or with MIGAS_NOTIFY_TO
   * unset, which leaves the recipient at PLACEHOLDER@ — that sentence is false, and the
   * person it is false to is the one who just filled in eight fields.
   *
   * Two flags, not one, because they fail apart. The owner notification is gated on a
   * real recipient address and the visitor confirmation is not, so a build can perfectly
   * well confirm the booking to the visitor while nobody at the other end ever hears
   * about it. Those are different lies and the page needs to be able to tell them apart.
   */
  delivered?: { toOwner: boolean; toVisitor: boolean };
  /** This booking's pay link, when the card step is switched on. An address on
   *  this site (/api/pay), not Stripe's: it does not expire. See lib/pay.ts. */
  payUrl?: string;
  /** Whether a day-before reminder will really go out: the booking is on record,
   *  mail is connected, and the hourly job has its secret. It was "on record"
   *  alone, which promised a reminder the day storage was connected, before there
   *  was any mail to send one with. */
  reminder?: boolean;
  /** Whether the booking is on record (it shows on /admin and holds its time). */
  recorded?: boolean;
  /** Whether outgoing mail is connected at all, so the page can tell "not set up" from "did not send". */
  mailOn?: boolean;
  /** Set when a booking sent again turns out to have arrived the first time:
   *  the answer to the first send was lost on the way back. Nothing new was
   *  booked or sent, and the page says so. */
  again?: boolean;
  /** Set when another send of this same booking was saved at the same moment,
   *  so this one took itself back, and whether that one stands is not known
   *  yet. The form keeps every answer and sends once more, marked a retry,
   *  which finds it. Only the form's script sends the id this needs. */
  unsure?: boolean;
};

export const EMPTY: FormState = { status: "idle" };

/**
 * Photos. Four is enough to diagnose a room, and small enough to post in one request: a
 * serverless function body caps out around 4.5 MB on Vercel, which is why the browser
 * downscales before submitting rather than the server rejecting after.
 */
export const PHOTO_LIMITS = { count: 4, bytesEach: 3_500_000, bytesTotal: 4_000_000 };

/**
 * The longest answer the booking form takes in each box. Nothing capped them, so
 * a 1 MB name was stored, put in his email's subject and the invite's title, and
 * listed on /admin (audit, 2026-11-28). Each is well above any real answer.
 * `line` is a one-line intake answer, `text` the box for what the call is for.
 */
export const BOOKING_CAPS = { name: 120, email: 254, phone: 40, company: 200, heard: 200, line: 1000, text: 5000 } as const;

/**
 * The most each field of the call-back, question and co-management forms takes, in
 * characters. Nothing held them: a megabyte posted as a name went into his email's
 * subject line and onto the stored copy (review, 2026-11-28). Every cap is well
 * above any real answer. `line` is any other one-line field, `text` a text box.
 */
export const MESSAGE_LIMITS = { name: 120, email: 254, phone: 40, line: 200, text: 5000 } as const;

export const capMessage = (max: number) => `Keep this to ${max.toLocaleString("en-US")} characters or fewer.`;

/** A phone number has 7 to 15 digits, whatever is typed around them. */
export const phoneLooksReal = (v: string) => {
  const digits = v.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 15;
};

export const PHONE_WRONG = "That phone number looks wrong. Check it, or leave the box empty.";
