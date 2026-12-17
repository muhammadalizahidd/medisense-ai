import { publicHoliday } from "./holidays";
import type { ScheduleEventDto } from "./scheduling";

/*
 * What the therapist's schedule shows, worked out from the visits, blocked time, leave and hours
 * the server sends. Everything here is pure, so the page and the checks on the server agree.
 * Brisbane has no daylight saving, so a day is always the instant plus ten hours.
 */

const HOUR = 3_600_000;
const MINUTE = 60_000;
const BRISBANE = 10 * HOUR;

export type ScheduleKind = "assessment" | "session" | "review" | "discharge" | "meeting";
export type ScheduleSetting =
  "Home" | "Telehealth" | "Clinic" | "School" | "Daycare" | "Day Program" | "Community";
export const scheduleSettings: ScheduleSetting[] = [
  "Home",
  "Telehealth",
  "Clinic",
  "School",
  "Daycare",
  "Day Program",
  "Community",
];
export const blockKinds = ["Notes", "Travel", "Meeting", "Admin"] as const;
export type BlockKind = (typeof blockKinds)[number];

export type ReadinessId = "consent" | "address" | "access" | "confirm" | "change" | "ready";
export type Readiness = { id: ReadinessId; label: string };

export type ScheduleBlockDto = {
  id: string;
  start: string;
  end: string;
  kind: BlockKind;
  note: string;
};

export type AwayDto = {
  from: string;
  to: string;
  /** Minutes after midnight, Brisbane; null means from the start of the day. */
  startMin: number | null;
  endMin: number | null;
  label: string;
};

export type HoursDto = { weekday: number; start: number; end: number };

export type RequestFit = "free" | "clash" | "closed" | "outside-hours";

export type ScheduleRequestDto = {
  appointmentId: string;
  index: number;
  patient: string;
  /** Who asked: the patient, a family member or the clinician. */
  by: string;
  kind: "time" | "setting" | "other";
  from: { start: string; end: string; setting: ScheduleSetting };
  to: { start: string | null; end: string | null; setting: ScheduleSetting | null };
  reason: string;
  /** Whether the asked-for time is free; null for a request that names no time. */
  fit: RequestFit | null;
  clashWith: string | null;
  at: string;
};

/** A visit as the schedule shows it: the board's record plus what is worked out for display. */
export type ScheduleVisit = ScheduleEventDto & {
  kind: ScheduleKind;
  setting: ScheduleSetting;
  readiness: Readiness[];
  movedFrom: { day: string; holiday: string | null } | null;
  done: boolean;
};

export type MyScheduleDto = {
  from: string;
  to: string;
  events: ScheduleVisit[];
  blocks: ScheduleBlockDto[];
  away: AwayDto[];
  holidays: { day: string; name: string }[];
  hours: HoursDto[];
  requests: ScheduleRequestDto[];
  pending: number;
};

/* ------------------------------------------------------------------ time */

/** The Brisbane calendar day of an instant, "YYYY-MM-DD". */
export const dayOf = (instant: string | number | Date): string =>
  new Date(new Date(instant).getTime() + BRISBANE).toISOString().slice(0, 10);

/** Minutes after midnight, Brisbane, of an instant. */
export const minuteOf = (instant: string | number | Date): number =>
  Math.floor(
    ((((new Date(instant).getTime() + BRISBANE) % 86_400_000) + 86_400_000) % 86_400_000) / MINUTE,
  );

/** The instant of a Brisbane day at a minute after midnight. */
export const atMinute = (day: string, minute: number): number =>
  Date.parse(`${day}T00:00:00.000Z`) - BRISBANE + minute * MINUTE;

/** 1 = Monday … 7 = Sunday, for a Brisbane day. */
export const weekdayOf = (day: string): number => {
  const w = new Date(`${day}T00:00:00.000Z`).getUTCDay();
  return w === 0 ? 7 : w;
};

export const addDays = (day: string, n: number): string =>
  new Date(Date.parse(`${day}T00:00:00.000Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The Monday of the week a day is in. */
export const mondayOf = (day: string): string => addDays(day, 1 - weekdayOf(day));

/** "2 h 15", "30 min", "3 h". */
export function hm(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 === 0 ? `${h} h` : `${h} h ${m % 60}`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The hours worked on a weekday: the rostered ones, else the standard Monday to Friday 9 to 5. */
export function hoursFor(day: string, hours: HoursDto[]): { start: number; end: number } | null {
  const w = weekdayOf(day);
  if (w > 5) return null;
  const rostered = hours.find((h) => h.weekday === w);
  if (rostered) return { start: rostered.start, end: rostered.end };
  return hours.length ? null : { start: 9 * 60, end: 17 * 60 };
}

/* ------------------------------------------------------------------ one visit */

/** Where a visit happens, from what the booking recorded and the visit's own place. */
export function settingOf(
  e: Pick<ScheduleEventDto, "modality" | "location" | "booking" | "site">,
): ScheduleSetting {
  if (e.modality === "Telehealth" || e.booking.setting === "telehealth") return "Telehealth";
  const words = `${e.location} ${e.site?.siteName ?? ""}`.toLowerCase();
  if (e.booking.setting === "clinic" || /clinic|centre|center|hospital/.test(words))
    return "Clinic";
  if (/school/.test(words)) return "School";
  if (/day ?care|child ?care|kindy|kindergarten/.test(words)) return "Daycare";
  if (/day ?program/.test(words)) return "Day Program";
  if (e.booking.setting === "community") return "Community";
  if (/home/.test(words) || e.booking.setting === "home") return "Home";
  return e.site?.address ? "Home" : "Community";
}

/** The colour and tag family a visit takes, from the purpose it was booked for. */
export function kindOf(purpose: string): ScheduleKind {
  if (/discharge/i.test(purpose)) return "discharge";
  if (/assessment/i.test(purpose)) return "assessment";
  if (/review/i.test(purpose)) return "review";
  if (/meeting|conference/i.test(purpose)) return "meeting";
  return "session";
}

/** What is still open before this visit, using the same rules Today's readiness tiles use. */
export function readinessOf(
  e: Pick<ScheduleEventDto, "modality" | "confirmation" | "booking" | "site">,
): Readiness[] {
  const out: Readiness[] = [];
  if (e.booking.consent === "to-confirm") out.push({ id: "consent", label: "Consent to confirm" });
  if (e.modality === "In person") {
    if (!e.site?.address) out.push({ id: "address", label: "Address to confirm" });
    else if (!e.site.accessNotes) out.push({ id: "access", label: "Add access notes" });
  }
  if (e.confirmation === "Change requested") out.push({ id: "change", label: "Change requested" });
  else if (e.confirmation === "Awaiting participant")
    out.push({ id: "confirm", label: "Not confirmed by patient" });
  return out.length ? out : [{ id: "ready", label: "Ready" }];
}

/** "Drive 22 min · leave 11:35": null when no travel is booked, so no drive time is invented. */
export function leaveBy(e: Pick<ScheduleEventDto, "start" | "travelMinutes">): string | null {
  if (!e.travelMinutes) return null;
  const at = minuteOf(e.start) - e.travelMinutes;
  const clock = `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
  return `Drive ${e.travelMinutes} min · leave ${clock}`;
}

const weekdayName = (day: string) =>
  new Date(`${day}T00:00:00.000Z`).toLocaleDateString("en-AU", {
    weekday: "short",
    timeZone: "UTC",
  });

/** "moved from Mon (holiday)": null for a visit that wasn't moved. */
export function movedLabel(e: { movedFrom: { day: string; holiday: string | null } | null }) {
  if (!e.movedFrom) return null;
  return `moved from ${weekdayName(e.movedFrom.day)}${e.movedFrom.holiday ? " (holiday)" : ""}`;
}

/** Cancelled or moved visits take no time. */
export const takesTime = (e: Pick<ScheduleEventDto, "status">) =>
  !["Cancelled", "Late Cancelled", "Rescheduled"].includes(e.status);

const minutesOf = (e: { start: string; end: string }) =>
  (new Date(e.end).getTime() - new Date(e.start).getTime()) / MINUTE;

/* ------------------------------------------------------------------ busy time */

export type Busy = { start: number; end: number; label: string };
/** The least a visit needs to say to take up time. */
export type BusyEvent = Pick<
  ScheduleEventDto,
  "start" | "end" | "status" | "ref" | "patient" | "id"
>;

/** Away time on one day as an interval of instants. A whole day is midnight to midnight. */
function awayOnDay(a: AwayDto, day: string): Busy | null {
  if (day < a.from || day > a.to) return null;
  const startMin = day === a.from && a.startMin !== null ? a.startMin : 0;
  const endMin = day === a.to && a.endMin !== null ? a.endMin : 24 * 60;
  return {
    start: atMinute(day, startMin),
    end: atMinute(day, endMin),
    label: `Leave · ${a.label}`,
  };
}

/**
 * Everything that takes a clinician's time between two instants: visits, blocked time and leave.
 * Booking, the open times and a patient's change request all check against this one list.
 */
export function busyIntervals(
  events: BusyEvent[],
  blocks: Pick<ScheduleBlockDto, "start" | "end" | "kind" | "note">[],
  away: AwayDto[],
  from: number,
  to: number,
  ignoreId?: string,
): Busy[] {
  const out: Busy[] = [];
  for (const e of events) {
    if (e.id === ignoreId || !takesTime(e)) continue;
    out.push({
      start: Date.parse(e.start),
      end: Date.parse(e.end),
      label: e.patient ? `${e.patient} (${e.ref})` : e.ref,
    });
  }
  for (const b of blocks)
    out.push({ start: Date.parse(b.start), end: Date.parse(b.end), label: `${b.kind} block` });
  for (let day = dayOf(from); atMinute(day, 0) < to; day = addDays(day, 1)) {
    for (const a of away) {
      const hit = awayOnDay(a, day);
      if (hit) out.push(hit);
    }
  }
  return out.filter((b) => b.end > from && b.start < to).sort((a, b) => a.start - b.start);
}

/** Free stretches of at least `min` minutes inside the day's working hours. */
export function freeBlocks(
  day: string,
  events: BusyEvent[],
  blocks: ScheduleBlockDto[],
  away: AwayDto[],
  hours: HoursDto[],
  min = 30,
): { start: number; end: number }[] {
  const open = hoursFor(day, hours);
  if (!open || publicHoliday(day)) return [];
  const from = atMinute(day, open.start);
  const to = atMinute(day, open.end);
  const busy = busyIntervals(events, blocks, away, from, to);
  const free: { start: number; end: number }[] = [];
  let cursor = from;
  for (const b of busy) {
    if (b.start - cursor >= min * MINUTE) free.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (to - cursor >= min * MINUTE) free.push({ start: cursor, end: to });
  return free;
}

/**
 * Whether a clinician is free for an asked-for time: inside working hours, not a holiday or leave,
 * and not on top of another visit or a block. The visit being moved is ignored.
 */
export function fit(
  start: number,
  end: number,
  context: {
    events: BusyEvent[];
    blocks: ScheduleBlockDto[];
    away: AwayDto[];
    hours: HoursDto[];
    ignoreId?: string;
  },
): { fit: RequestFit; clashWith: string | null } {
  const day = dayOf(start);
  if (dayOf(end - 1) !== day) return { fit: "outside-hours", clashWith: null };
  if (publicHoliday(day)) return { fit: "closed", clashWith: publicHoliday(day) };
  const open = hoursFor(day, context.hours);
  if (!open || minuteOf(start) < open.start || minuteOf(end - 1) >= open.end)
    return { fit: "outside-hours", clashWith: null };
  const [hit] = busyIntervals(
    context.events,
    context.blocks,
    context.away,
    start,
    end,
    context.ignoreId,
  );
  if (!hit) return { fit: "free", clashWith: null };
  return {
    fit: hit.label.startsWith("Leave") ? "closed" : "clash",
    clashWith: hit.label,
  };
}

/* ------------------------------------------------------------------ totals */

/** "2 visits · 2 h 15" or "1 visit, 1 meeting · 2 h 30"; null for an empty day. */
export function dayTotals(events: ScheduleVisit[], blocks: ScheduleBlockDto[]) {
  const live = events.filter(takesTime);
  const meetings =
    live.filter((e) => e.kind === "meeting").length +
    blocks.filter((b) => b.kind === "Meeting").length;
  const visits = live.length - live.filter((e) => e.kind === "meeting").length;
  const minutes =
    live.reduce((n, e) => n + minutesOf(e), 0) +
    blocks.filter((b) => b.kind === "Meeting").reduce((n, b) => n + minutesOf(b), 0);
  const parts = [
    visits ? plural(visits, "visit") : null,
    meetings ? plural(meetings, "meeting") : null,
  ].filter(Boolean);
  const label = parts.length ? `${parts.join(", ")} · ${hm(minutes)}` : null;
  return { visits, meetings, minutes, label };
}

/** Booked time in a week against the rostered hours, for "6 h 45 of 37 h 30". */
export function weekHours(
  events: ScheduleVisit[],
  blocks: ScheduleBlockDto[],
  away: AwayDto[],
  hours: HoursDto[],
  monday: string,
) {
  const days = Array.from({ length: 5 }, (_, i) => addDays(monday, i));
  const inWeek = (iso: string) => days.includes(dayOf(iso));
  const live = events.filter((e) => takesTime(e) && inWeek(e.start));
  const wk = blocks.filter((b) => inWeek(b.start));
  const visitMin = live.filter((e) => e.kind !== "meeting").reduce((n, e) => n + minutesOf(e), 0);
  const meetingMin =
    live.filter((e) => e.kind === "meeting").reduce((n, e) => n + minutesOf(e), 0) +
    wk.filter((b) => b.kind === "Meeting").reduce((n, b) => n + minutesOf(b), 0);
  // Booked travel counts as drive time; a Travel block is more of the same.
  const travelMin =
    live.reduce((n, e) => n + (e.travelMinutes ?? 0), 0) +
    wk.filter((b) => b.kind === "Travel").reduce((n, b) => n + minutesOf(b), 0);
  let leaveMin = 0;
  let capacityMin = 0;
  for (const day of days) {
    const open = hoursFor(day, hours);
    if (!open || publicHoliday(day)) continue;
    capacityMin += open.end - open.start;
    const from = atMinute(day, open.start);
    const to = atMinute(day, open.end);
    for (const a of away) {
      const hit = awayOnDay(a, day);
      if (hit) leaveMin += (Math.min(hit.end, to) - Math.max(hit.start, from)) / MINUTE;
    }
  }
  leaveMin = Math.max(0, leaveMin);
  return {
    visits: live.filter((e) => e.kind !== "meeting").length,
    meetings:
      live.filter((e) => e.kind === "meeting").length +
      wk.filter((b) => b.kind === "Meeting").length,
    visitMin,
    meetingMin,
    travelMin,
    leaveMin,
    bookedMin: visitMin + meetingMin + travelMin,
    capacityMin,
  };
}

/** The month at a glance: visits by kind and by program. */
export function monthTotals(events: ScheduleVisit[]) {
  const live = events.filter(takesTime);
  const byKind: Record<ScheduleKind, number> = {
    assessment: 0,
    session: 0,
    review: 0,
    discharge: 0,
    meeting: 0,
  };
  const byProgram: Record<string, number> = {};
  for (const e of live) {
    byKind[e.kind] += 1;
    const program = e.program ?? "Private";
    byProgram[program] = (byProgram[program] ?? 0) + 1;
  }
  return { total: live.length, byKind, byProgram };
}

/** Weekdays in a range with no work: public holidays and whole days of leave. */
export function closedDays(
  from: string,
  to: string,
  holidays: { day: string; name: string }[],
  away: AwayDto[],
): { day: string; label: string; kind: "holiday" | "leave" }[] {
  const out: { day: string; label: string; kind: "holiday" | "leave" }[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (weekdayOf(day) > 5) continue;
    const holiday = holidays.find((h) => h.day === day);
    if (holiday) {
      out.push({ day, label: holiday.name, kind: "holiday" });
      continue;
    }
    for (const a of away) {
      const hit = awayOnDay(a, day);
      if (hit && hit.end - hit.start >= 24 * HOUR)
        out.push({ day, label: `Your leave`, kind: "leave" });
      else if (hit)
        out.push({
          day,
          label: `Your leave · ${hit.start < atMinute(day, 12 * 60) ? "am" : "pm"}`,
          kind: "leave",
        });
    }
  }
  return out;
}

/** "Leave from 12 pm" for a day header, or null when the day isn't away. */
export function awayLabel(day: string, away: AwayDto[]): string | null {
  for (const a of away) {
    const hit = awayOnDay(a, day);
    if (!hit) continue;
    const startMin = minuteOf(hit.start);
    if (hit.end - hit.start >= 24 * HOUR) return "On leave";
    const h = Math.floor(startMin / 60);
    const clock = `${h % 12 === 0 ? 12 : h % 12}${startMin % 60 ? `:${String(startMin % 60).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
    return startMin === 0 ? "Leave until " + minuteLabel(minuteOf(hit.end)) : `Leave from ${clock}`;
  }
  return null;
}

function minuteLabel(min: number) {
  const h = Math.floor(min / 60);
  return `${h % 12 === 0 ? 12 : h % 12}${min % 60 ? `:${String(min % 60).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

/** Keys that would carry money. The schedule shows none: finance reads its own screens. */
export const FINANCE_KEY = /price|rate|amount|fee|invoice|claim|payer/i;

/** Every key anywhere in a value that looks like it carries money. */
export function financeKeys(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => financeKeys(v, `${path}[${i}]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => [
      ...(FINANCE_KEY.test(k) ? [`${path}.${k}`] : []),
      ...financeKeys(v, `${path}.${k}`),
    ]);
  }
  return [];
}

const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri"];

/** Working days grouped where neighbouring days share hours: "Mon", "Tue", "Wed–Fri". */
export function hourGroups(hours: readonly { weekday: number; start: number; end: number }[]) {
  const groups: { from: number; to: number; start: number; end: number }[] = [];
  for (const d of [...hours].sort((a, b) => a.weekday - b.weekday)) {
    const last = groups.at(-1);
    if (last && last.to === d.weekday - 1 && last.start === d.start && last.end === d.end)
      last.to = d.weekday;
    else groups.push({ from: d.weekday, to: d.weekday, start: d.start, end: d.end });
  }
  return groups.map((g) => ({
    days:
      g.from === g.to
        ? (WEEKDAY_NAMES[g.from - 1] ?? "")
        : `${WEEKDAY_NAMES[g.from - 1]}–${WEEKDAY_NAMES[g.to - 1]}`,
    start: g.start,
    end: g.end,
  }));
}
