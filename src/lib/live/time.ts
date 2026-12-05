/** Medisense works in Brisbane, which has no daylight saving: always UTC+10. */
export const BRISBANE_OFFSET_MINUTES = 10 * 60;
const ZONE = "Australia/Brisbane";
const MINUTE = 60_000;
const DAY = 86_400_000;

/** The Brisbane calendar day of an instant, as midnight UTC of that day (a stable day key). */
export function brisbaneDay(at: Date): Date {
  const shifted = new Date(at.getTime() + BRISBANE_OFFSET_MINUTES * MINUTE);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
}

/** 1 = Monday … 7 = Sunday, for a day key from `brisbaneDay`. */
export function isoWeekday(day: Date) {
  return ((day.getUTCDay() + 6) % 7) + 1;
}

/** The instant at `minutes` after midnight Brisbane time on a day key. */
export function atBrisbane(day: Date, minutes: number): Date {
  return new Date(day.getTime() + (minutes - BRISBANE_OFFSET_MINUTES) * MINUTE);
}

/** Minutes after midnight, Brisbane time. */
export function brisbaneMinutes(at: Date) {
  return (Math.floor(at.getTime() / MINUTE) + BRISBANE_OFFSET_MINUTES + 1440 * 2) % 1440;
}

/** A patient's page in the therapist portal. */
export const therapistPatientLink = (clientId: string) => `/therapist/patients/${clientId}`;

/** The web schedule opened on one visit: its day, with the card highlighted. */
export function therapistVisitLink(id: string, start: Date | string) {
  const day = new Date(new Date(start).getTime() + BRISBANE_OFFSET_MINUTES * MINUTE)
    .toISOString()
    .slice(0, 10);
  return `/therapist/schedule?visit=${id}&date=${day}`;
}

export function addDays(day: Date, days: number) {
  return new Date(day.getTime() + days * DAY);
}

/** "Thu 13 Nov" */
/**
 * A date of birth always shows its year: "11 Dec 1979". Read as a calendar date (no time zone
 * shift), from "YYYY-MM-DD" or a full ISO time.
 */
export function birthDate(value: string) {
  return new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
}

export function shortDate(value: Date | string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

/** "9:30 am" */
export function timeOfDay(value: Date | string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: ZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(new Date(value))
    .replace(/\s?(AM|PM)$/i, (m) => ` ${m.trim().toLowerCase()}`);
}

/** "Thu 13 Nov, 9:30 am" */
export function slotLabel(value: Date | string) {
  return `${shortDate(value)}, ${timeOfDay(value)}`;
}

/** "just now", "5 min ago", "3 h ago", or a date. */
export function relativeTime(value: Date | string, now = Date.now()) {
  const minutes = Math.round((now - new Date(value).getTime()) / MINUTE);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return shortDate(value);
}

/** Whole years between a "YYYY-MM-DD" birth date and now. */
export function ageFrom(dateOfBirth: string | null, now = new Date()) {
  if (!dateOfBirth) return null;
  const birth = new Date(`${dateOfBirth}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return null;
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < birth.getUTCMonth() ||
    (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** "6 years", or "8 months" for children under two, or "Newborn". */
export function ageLabel(dateOfBirth: string | null, now = new Date()) {
  if (!dateOfBirth) return null;
  const birth = new Date(`${dateOfBirth}T00:00:00Z`);
  if (Number.isNaN(birth.getTime()) || birth > now) return null;
  const years = ageFrom(dateOfBirth, now) ?? 0;
  if (years >= 2) return `${years} years`;
  let months =
    (now.getUTCFullYear() - birth.getUTCFullYear()) * 12 + now.getUTCMonth() - birth.getUTCMonth();
  if (now.getUTCDate() < birth.getUTCDate()) months -= 1;
  if (months < 1) return "Newborn";
  return `${months} ${months === 1 ? "month" : "months"}`;
}

/** Today in Brisbane as a date input value ("2026-11-30"), for `min` on dates that can't be in the past. */
export function todayInput(now = new Date()) {
  return brisbaneDay(now).toISOString().slice(0, 10);
}

/** Now in Brisbane as a datetime-local value ("2026-11-30T14:05"). */
export function nowInput(now = new Date()) {
  return new Date(now.getTime() + BRISBANE_OFFSET_MINUTES * MINUTE).toISOString().slice(0, 16);
}

/** Morning 5 am–noon, afternoon to 5 pm, evening to 9 pm, then night, in Brisbane. */
export function partOfDay(
  at: Date | string | number,
): "morning" | "afternoon" | "evening" | "night" {
  const hour = Number(
    new Intl.DateTimeFormat("en-AU", { timeZone: ZONE, hour: "numeric", hourCycle: "h23" }).format(
      new Date(at),
    ),
  );
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17) return "evening";
  return "night";
}

/**
 * "Good morning", "Good afternoon" or "Good evening" by the time in Brisbane; after midnight a
 * plain "Hello" ("Good night" is a goodbye, not a greeting).
 */
export const greetingAt = (at: Date | string | number) => {
  const part = partOfDay(at);
  return part === "night" ? "Hello" : `Good ${part}`;
};
