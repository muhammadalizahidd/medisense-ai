import { TODAY } from "@/lib/clock";

/**
 * The admin workflow was written for Thursday 17 December 2026 at 12:20 pm. Its dates are stored
 * as days from that Thursday ("d") and shown moved by whole weeks to the week we are in, so every
 * weekday, public holiday and business-day rule in the brief stays true on any date.
 */
const DAY = 86_400_000;
export const FLOW_ANCHOR = Date.UTC(2026, 11, 17);
const WEEKS = Math.round((TODAY - FLOW_ANCHOR) / DAY / 7);
export const FLOW_SHIFT = WEEKS * 7;

/** The time "now" is in the workflow: 12:20 pm, as minutes after midnight. */
export const NOW_MIN = 12 * 60 + 20;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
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

/** A value the data guarantees; throws, rather than hiding it, if that ever stops being true. */
export function must<T>(value: T | undefined | null, what = "value"): T {
  if (value === undefined || value === null) throw new Error(`Missing ${what}`);
  return value;
}

const at = (d: number) => new Date(FLOW_ANCHOR + (d + FLOW_SHIFT) * DAY);

/** Public holidays in Queensland, as days from the anchor Thursday. */
export const HOLIDAYS: Record<number, string> = {
  8: "Christmas Day",
  11: "Boxing Day holiday",
  15: "New Year's Day",
  40: "Australia Day",
};

/** The workflow day for a real calendar date ("2027-01-11"), the inverse of the shown date. */
export function dayFromIso(iso: string) {
  const [y, m, dd] = iso.split("-").map(Number);
  return Math.round((Date.UTC(y ?? 1970, (m ?? 1) - 1, dd ?? 1) - FLOW_ANCHOR) / DAY) - FLOW_SHIFT;
}

export const weekday = (d: number) => at(d).getUTCDay();
export const isWeekend = (d: number) => [0, 6].includes(weekday(d));
export const isHoliday = (d: number) => d in HOLIDAYS;
export const isWorkday = (d: number) => !isWeekend(d) && !isHoliday(d);

/** "Thu 17 Dec" */
export function dayShort(d: number) {
  const x = at(d);
  return `${must(WEEKDAYS[x.getUTCDay()]).slice(0, 3)} ${x.getUTCDate()} ${must(MONTHS[x.getUTCMonth()]).slice(0, 3)}`;
}

/** "17 Dec" */
export function dayMonth(d: number) {
  const x = at(d);
  return `${x.getUTCDate()} ${must(MONTHS[x.getUTCMonth()]).slice(0, 3)}`;
}

/** "Thursday 17 December 2026" */
export function dayLong(d: number) {
  const x = at(d);
  return `${WEEKDAYS[x.getUTCDay()]} ${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
}

/** "Thu 17 Dec 2026" */
export function dayYear(d: number) {
  return `${dayShort(d)} ${at(d).getUTCFullYear()}`;
}

/** "17/12/2026" */
export function dayNumeric(d: number) {
  const x = at(d);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(x.getUTCDate())}/${pad(x.getUTCMonth() + 1)}/${x.getUTCFullYear()}`;
}

/** "Today", "Tomorrow", "Yesterday" or "Thu 17 Dec". */
export function dayRelative(d: number) {
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  return dayShort(d);
}

export const weekdayName = (d: number) => must(WEEKDAYS[weekday(d)]);
export const monthName = (d: number) => must(MONTHS[at(d).getUTCMonth()]);
export const yearOf = (d: number) => at(d).getUTCFullYear();
export const dateOf = (d: number) => at(d).getUTCDate();

/** "9:30 am", "12:00 pm" */
export function clock(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "9:30" without the suffix, for ranges. */
export function clockBare(min: number) {
  const h = Math.floor(min / 60) % 12 || 12;
  return `${h}:${String(min % 60).padStart(2, "0")}`;
}

/** "3:30 – 5:00 pm" */
export function clockRange(start: number, length: number) {
  return `${clockBare(start)} – ${clock(start + length)}`;
}

/** "1 h 48", "45 min" */
export function duration(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m}` : `${h} h`;
}

/** The day `n` business days after day `from` (negative for before), skipping weekends and holidays. */
export function addBusinessDays(from: number, n: number) {
  let d = from;
  const step = n < 0 ? -1 : 1;
  for (let left = Math.abs(n); left > 0;) {
    d += step;
    if (isWorkday(d)) left -= 1;
  }
  return d;
}

/** Business days from day `a` to day `b` (b after a). */
export function businessDaysBetween(a: number, b: number) {
  let count = 0;
  for (let d = a + 1; d <= b; d += 1) if (isWorkday(d)) count += 1;
  return count;
}

/** The Monday of the week day `d` is in. */
export function mondayOf(d: number) {
  const wd = weekday(d);
  return d - (wd === 0 ? 6 : wd - 1);
}

/** Business hours: Mon–Fri 9 am – 5 pm, Brisbane time. */
export const OPEN_MIN = 9 * 60;
export const CLOSE_MIN = 17 * 60;

/**
 * Short notice: less than 2 business days between when the family told us and the visit, worked
 * out from the dates and times.
 */
export function isShortNotice(
  toldDay: number,
  toldMin: number,
  visitDay: number,
  visitMin: number,
) {
  const days = businessDaysBetween(toldDay, visitDay);
  if (days > 2) return false;
  if (days < 2) return true;
  return toldMin > visitMin;
}
