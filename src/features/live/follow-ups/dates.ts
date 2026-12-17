/* Due dates are Brisbane days at 5 pm; Brisbane has no daylight saving. */

const DAY = 86_400_000;

export const isoDay = (ms: number) => new Date(ms + 10 * 3_600_000).toISOString().slice(0, 10);

export const dueAtOf = (day: string) => `${day}T17:00:00+10:00`;

export function businessDaysAfter(now: number, n: number) {
  let at = now;
  for (let left = n; left > 0;) {
    at += DAY;
    const weekday = new Date(at + 10 * 3_600_000).getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  return isoDay(at);
}
