import { publicHoliday } from "./holidays";
import { sessionDates } from "./ot-flow";

const DAY = 86_400_000;

/**
 * The day a visit can happen for a date the pattern lands on: a weekend moves to Monday unless
 * that weekday was chosen, and a public holiday is skipped.
 */
export function workingDay(ymd: string, chosen: number[] = []) {
  const at = new Date(`${ymd}T00:00:00Z`);
  const weekday = at.getUTCDay();
  const shift = chosen.length ? 0 : weekday === 6 ? 2 : weekday === 0 ? 1 : 0;
  const day = new Date(at.getTime() + shift * DAY).toISOString().slice(0, 10);
  return publicHoliday(day) ? null : day;
}

/** The weekday of a YYYY-MM-DD date, numbered as Date.getUTCDay (0 Sunday). */
export const weekdayOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();

/** The day the pattern keeps: the weekly days chosen, else the first session's own weekday. */
const keptDays = (start: string, days: number[]) =>
  days.length ? days : /^\d{4}-\d{2}-\d{2}$/.test(start) ? [weekdayOf(start)] : [];

/** The next `count` dates falling on `weekday`, from `from` (YYYY-MM-DD) on. */
export function weekdayDates(weekday: number, from: string, count: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return [];
  const gap = (weekday - weekdayOf(from) + 7) % 7;
  const first = Date.parse(`${from}T00:00:00Z`) + gap * DAY;
  return Array.from({ length: count }, (_, i) =>
    new Date(first + i * 7 * DAY).toISOString().slice(0, 10),
  );
}

/** The planned visit days: the pattern's dates on working days, until the count is reached. */
export function plannedDates(start: string, count: number, everyDays: number, days: number[] = []) {
  const out: string[] = [];
  const kept = keptDays(start, days);
  for (const raw of sessionDates(start, 60, everyDays, days)) {
    if (out.length >= count) break;
    const day = workingDay(raw, kept);
    if (day && !out.includes(day)) out.push(day);
  }
  return out;
}

/** The public holidays the pattern stepped over, for saying so under the dates. */
export function skippedHolidays(dates: string[], everyDays: number, days: number[] = []) {
  const last = dates.at(-1);
  if (!dates[0] || !last) return [];
  return sessionDates(dates[0], 60, everyDays, days)
    .filter((d) => d <= last)
    .flatMap((d) => {
      const name = publicHoliday(d);
      return name ? [name] : [];
    });
}

/**
 * The days still to book for a plan, YYYY-MM-DD: its own dates from the start, leaving out those
 * before `from` and those a visit already covers. `near` is how many days away a visit may be and
 * still count as that occurrence, so a weekly visit moved to the next day isn't booked twice.
 */
export function daysToBook(o: {
  start: string;
  everyDays: number;
  days: number[];
  left: number;
  from: string;
  taken: string[];
  near: number;
}) {
  const open = new Set(o.taken.map((d) => Date.parse(d)));
  const out: string[] = [];
  const kept = keptDays(o.start, o.days);
  for (const day of sessionDates(o.start, 60, o.everyDays, o.days)) {
    if (out.length >= o.left) break;
    const at = Date.parse(day);
    // Each visit covers one occurrence only, even when the plan now asks for more than before.
    const match = [...open]
      .filter((t) => Math.abs(t - at) <= o.near * DAY)
      .sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
    if (match !== undefined) open.delete(match);
    else if (day >= o.from) {
      const free = workingDay(day, kept);
      if (free && !out.includes(free)) out.push(free);
    }
  }
  return out;
}

/** Half the gap between visits: closer than this, two visits are the same occurrence. */
export const sameOccurrence = (everyDays: number, days: number[]) =>
  days.length > 1 ? 0 : Math.floor((everyDays - 1) / 2);
