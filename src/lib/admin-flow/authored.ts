import { addBusinessDays, dayZero, workdayAt } from "./time";

/*
 * The example data is written for Thursday 17 December 2026 ("authored" day 0) in that week's real
 * calendar, Christmas holidays included. It is moved to the workflow's today by business days, not
 * calendar days: a visit three business days out stays three business days out, never lands on a
 * weekend or holiday, and every rule (late close-offs, short notice, answer-by) keeps its answer.
 * Dates written in text go through the same mapping, so a sentence always agrees with its record.
 */

const DAY = 86_400_000;
const AUTHORED = Date.UTC(2026, 11, 17);

/** True for an authored day that is a workday in December 2026's real calendar. */
export const authoredWorkday = (a: number) => workdayAt(AUTHORED + a * DAY);

/** `n` business days from authored day `from`, in the authored calendar. */
export function authoredAddBusinessDays(from: number, n: number) {
  let d = from;
  const step = n < 0 ? -1 : 1;
  for (let left = Math.abs(n); left > 0;) {
    d += step;
    if (authoredWorkday(d)) left -= 1;
  }
  return d;
}

let cache = new Map<number, number>();
let cachedFor = 0;

/** The workflow day for authored day `a`. A weekend or holiday keeps its distance from the workday before it. */
export function fromAuthored(a: number): number {
  if (cachedFor !== dayZero()) {
    cache = new Map();
    cachedFor = dayZero();
  }
  const hit = cache.get(a);
  if (hit !== undefined) return hit;
  let w = a;
  while (!authoredWorkday(w)) w -= 1;
  let n = 0;
  if (w > 0) for (let x = 1; x <= w; x += 1) n += authoredWorkday(x) ? 1 : 0;
  else for (let x = w; x < 0; x += 1) n -= authoredWorkday(x) ? 1 : 0;
  const real = addBusinessDays(0, n) + (a - w);
  cache.set(a, real);
  return real;
}

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WD_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MO_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const ordinal = (n: number) =>
  n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");

/** The authored day of a date; the weekday, when given, settles the year. Null if it can't be placed. */
function authoredDay(day: number, month: number | null, year: number | null, wd: number | null) {
  const fits = (ms: number) => wd === null || new Date(ms).getUTCDay() === wd;
  if (month === null) {
    let best: number | null = null;
    for (let a = -70; a <= 90; a += 1) {
      const ms = AUTHORED + a * DAY;
      if (
        new Date(ms).getUTCDate() === day &&
        fits(ms) &&
        (best === null || Math.abs(a) < Math.abs(best))
      )
        best = a;
    }
    return best;
  }
  const years = year === null ? [2025, 2026, 2027] : [year];
  let best: number | null = null;
  for (const y of years) {
    const ms = Date.UTC(y, month, day);
    if (new Date(ms).getUTCDate() !== day || !fits(ms)) continue;
    const a = Math.round((ms - AUTHORED) / DAY);
    if (best === null || Math.abs(a) < Math.abs(best)) best = a;
  }
  return best;
}

const DATE =
  /\b(?:(Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?) )?(\d{1,2})(st|nd|rd|th)?(?: (Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?: (20\d\d))?)?\b(?!:| ?[ap]m)/g;

/** Rewrites every date in authored text ("Wed 23 Dec", "15 Jan 2027", "Mon 21", "Wednesday 23rd") to its workflow date. */
export function fx(text: string): string {
  return text.replace(DATE, (all: string, ...groups: unknown[]) => {
    const [wdS, dayS, suf, moS, yS] = groups as (string | undefined)[];
    if (!wdS && !moS) return all;
    const wd = wdS ? WD.indexOf(wdS.slice(0, 3)) : null;
    const month = moS ? MO.indexOf(moS.slice(0, 3)) : null;
    const a = authoredDay(Number(dayS), month, yS ? Number(yS) : null, wd);
    if (a === null) return all;
    // The workflow day, counted from the workflow's today, not from the authored day.
    const out = new Date(dayZero() + fromAuthored(a) * DAY);
    const date = out.getUTCDate();
    const parts: string[] = [];
    if (wdS) parts.push((wdS.length > 3 ? WD_LONG : WD)[out.getUTCDay()] ?? "");
    parts.push(`${date}${suf ? ordinal(date) : ""}`);
    if (moS) parts.push((moS.length > 3 ? MO_LONG : MO)[out.getUTCMonth()] ?? "");
    if (yS) parts.push(String(out.getUTCFullYear()));
    return parts.join(" ");
  });
}

const DAY_KEY = /^(d|[a-z][A-Za-z]*D)$/;

/** Moves an authored value to the workflow's today: day fields (`d`, `…D`) and every date in text. */
export function fromAuthoredDeep<T>(value: T): T {
  const walk = (v: unknown, key: string | null): unknown => {
    if (typeof v === "string") return fx(v);
    if (typeof v === "number") return key !== null && DAY_KEY.test(key) ? fromAuthored(v) : v;
    if (Array.isArray(v)) return v.map((x) => walk(x, null));
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) out[k] = walk(x, k);
      return out;
    }
    return v;
  };
  return walk(value, null) as T;
}
