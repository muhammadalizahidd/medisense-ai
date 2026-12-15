import { shortDiscipline } from "@/components/care/visit-row";
import { dayOf, type ScheduleKind, type ScheduleVisit } from "@/lib/live/schedule-view";

const TZ = "Australia/Brisbane";
const f = (o: Intl.DateTimeFormatOptions, v: string | number | Date) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(v));
const onDay = (day: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", ...o }).format(new Date(`${day}T00:00:00Z`));

const parts = (v: string | number) => {
  const [h = "0", m = "0"] = f({ hour: "numeric", minute: "2-digit", hourCycle: "h23" }, v).split(
    ":",
  );
  return { h: Number(h), m: Number(m) };
};

/** "12:00 pm". */
export const clock12 = (v: string | number) =>
  f({ hour: "numeric", minute: "2-digit", hour12: true }, v)
    .replace(/\s?([ap])m/i, " $1m")
    .toLowerCase();

/** "9:00": the hour on a 12-hour clock with no am or pm, as the week blocks write it. */
export function clockBare(v: string | number) {
  const { h, m } = parts(v);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")}`;
}

/** "9:00–9:45". */
export const spanBare = (start: string, end: string) => `${clockBare(start)}–${clockBare(end)}`;

/** "9 am", "12 pm" for the time gutter. */
export const hourLabel = (hour: number) =>
  `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? "am" : "pm"}`;

export const weekdayShort = (day: string) => onDay(day, { weekday: "short" });
export const weekdayLong = (day: string) => onDay(day, { weekday: "long" });
export const dayNumber = (day: string) => Number(day.slice(8));
export const dayMonth = (day: string) => onDay(day, { day: "numeric", month: "short" });
export const dayMonthLong = (day: string) => onDay(day, { day: "numeric", month: "long" });
export const monthYear = (day: string) => onDay(day, { month: "long", year: "numeric" });
export const longDate = (day: string) =>
  onDay(day, { weekday: "long", day: "numeric", month: "long" });

/** "14 – 18 Dec 2026", or "28 Dec 2026 – 1 Jan 2027" across a month or year. */
export function rangeLabel(from: string, to: string) {
  if (from === to)
    return onDay(from, { weekday: "long", day: "numeric", month: "short", year: "numeric" });
  const a = onDay(from, { day: "numeric", month: "short", year: "numeric" });
  const b = onDay(to, { day: "numeric", month: "short", year: "numeric" });
  if (from.slice(0, 7) === to.slice(0, 7)) return `${dayNumber(from)} – ${b}`;
  if (from.slice(0, 4) === to.slice(0, 4)) return `${dayMonth(from)} – ${b}`;
  return `${a} – ${b}`;
}

export const minutesOfVisit = (e: { start: string; end: string }) =>
  Math.round((Date.parse(e.end) - Date.parse(e.start)) / 60_000);

/** Kind colours as whole class names, so Tailwind sees them. */
export const kindTint: Record<ScheduleKind, string> = {
  session: "bg-visit-session/10",
  assessment: "bg-visit-assessment/10",
  review: "bg-visit-review/10",
  discharge: "bg-visit-discharge/10",
  meeting: "bg-visit-meeting/10",
};

/** "Session 2 of 6 · OT", "Initial assessment · OT", "Case conference · school team". */
export function visitLine(e: ScheduleVisit) {
  const disc = shortDiscipline(e.discipline);
  if (e.kind === "session" && e.series)
    return `Session ${e.series.index} of ${e.series.total} · ${disc}`;
  if (e.kind === "session") return `Session · ${disc}`;
  const label = {
    assessment: e.series
      ? `Assessment ${e.series.index} of ${e.series.total}`
      : "Initial assessment",
    review: "Plan review",
    discharge: "Discharge visit",
    meeting: "Case conference",
    session: "Session",
  }[e.kind];
  return `${label} · ${disc}`;
}

/** The short chip a month cell uses: "S3", "Assess.", "Review", "Disch.", "Meeting". */
export function kindChip(e: ScheduleVisit) {
  if (e.kind === "session") return e.series ? `S${e.series.index}` : "Session";
  return { assessment: "Assess.", review: "Review", discharge: "Disch.", meeting: "Meeting" }[
    e.kind
  ];
}

export const firstName = (name: string) => name.split(" ")[0] ?? name;
export { dayOf };
