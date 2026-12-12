import { sessionDates } from "./ot-flow";

const DAY = 86_400_000;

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
  for (const day of sessionDates(o.start, 60, o.everyDays, o.days)) {
    if (out.length >= o.left) break;
    const at = Date.parse(day);
    // Each visit covers one occurrence only, even when the plan now asks for more than before.
    const match = [...open]
      .filter((t) => Math.abs(t - at) <= o.near * DAY)
      .sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
    if (match !== undefined) open.delete(match);
    else if (day >= o.from) out.push(day);
  }
  return out;
}

/** Half the gap between visits: closer than this, two visits are the same occurrence. */
export const sameOccurrence = (everyDays: number, days: number[]) =>
  days.length > 1 ? 0 : Math.floor((everyDays - 1) / 2);
