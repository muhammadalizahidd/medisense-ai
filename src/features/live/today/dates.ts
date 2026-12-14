const DAY = 86_400_000;

/** The Brisbane day of a moment, YYYY-MM-DD: Queensland is always ten hours ahead of UTC. */
export const dayKey = (iso: string | number) =>
  new Date(new Date(iso).getTime() + 36e6).toISOString().slice(0, 10);

const plus = (day: string, n: number) =>
  new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);

/** The working week to show: this one, or the next from Saturday on. */
export function weekOf(today: string) {
  const weekday = new Date(Date.parse(today)).getUTCDay();
  const toMonday = weekday === 0 ? 1 : weekday === 6 ? 2 : 1 - weekday;
  const from = plus(today, toMonday);
  return { from, to: plus(from, 6), nextWeek: toMonday > 0 };
}

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", ...options });

const weekdayDay = format({ weekday: "short", day: "numeric", month: "short" });
const longDay = format({ weekday: "long", day: "numeric", month: "long" });
const dayMonth = format({ day: "numeric", month: "short" });

const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00+10:00`);

/** "Mon 14 Dec". */
export const shortDay = (iso: string) => weekdayDay.format(noon(dayKey(iso))).replace(",", "");

/** "9 Dec". */
export const dayOfMonth = (iso: string) => dayMonth.format(noon(dayKey(iso)));

/** "Saturday 12 December". */
export const fullDay = (iso: string) => longDay.format(noon(dayKey(iso))).replace(",", "");

/** "14 – 18 Dec", for the working days of the week that starts on `from`. */
export function weekLabel(from: string) {
  const a = noon(from);
  const b = noon(plus(from, 4));
  const first = dayMonth.format(a);
  const last = dayMonth.format(b);
  const [firstDay, firstMonth] = first.split(" ");
  return firstMonth === last.split(" ")[1] ? `${firstDay} – ${last}` : `${first} – ${last}`;
}

export const minutesBetween = (start: string, end: string) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 60_000);
