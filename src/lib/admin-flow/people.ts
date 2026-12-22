import {
  addBusinessDays,
  businessDaysBetween,
  clock,
  dayMonth,
  dayShort,
  dayYear,
  holidayName,
  isHoliday,
  isWeekend,
  isWorkday,
  mondayOf,
  nowMin,
  weekday,
} from "./time";
import {
  SERVICE_NAME,
  type Area,
  type CheckKind,
  type Closure,
  type DayHours,
  type Discipline,
  type FlowState,
  type HoursRequest,
  type LeavePart,
  type LeavePlan,
  type LeaveRequest,
  type LeaveType,
  type Place,
  type Program,
  type StaffCheck,
  type Therapist,
  type Visit,
} from "./types";

/*
 * The people rules: when a therapist can be booked and why not, how leave is counted, what each
 * registration or check covers, and what HR still has to decide. Every screen, the booking checks
 * and the server read these, so none of them can disagree.
 */

const first = (name: string) => name.split(" ")[0] ?? name;
/** Just what the day-by-day rules need, so the example data can use them before it is complete. */
type Days = Pick<FlowState, "leave" | "closures"> & Partial<Pick<FlowState, "openHours">>;
const byId = (s: FlowState, id: string | null | undefined) => s.therapists.find((t) => t.id === id);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* Regions. */
const SOUTH = new Set(
  "Annerley,Carindale,Coorparoo,Eight Mile Plains,Greenslopes,Holland Park,Indooroopilly,Ipswich,Kenmore,Morningside,Moorooka,Mount Gravatt,Rocklea,Salisbury,Stones Corner,Sunnybank,Tarragindi,Upper Mount Gravatt,West End,Woolloongabba,Wynnum,Yeronga".split(
    ",",
  ),
);
/** The region a suburb is in. Suburbs outside the list are Brisbane North, where most patients live. */
export const regionOfSuburb = (suburb: string | undefined): Area =>
  suburb && SOUTH.has(suburb.split(",")[0]?.trim() ?? "") ? "South" : "North";
export const regionLabel = (a: Area) => `Brisbane ${a}`;

/* Working hours. */
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** The approved working week that applies on day `d`. */
export function weekOn(t: Therapist, d: number) {
  const change = t.weekChanges
    .filter((c) => c.fromD <= d && (c.toD === null || d <= c.toD))
    .sort((a, b) => b.fromD - a.fromD)[0];
  return change?.week ?? t.week;
}
export const hoursOn = (t: Therapist, d: number) =>
  weekOn(t, d).find((h) => h.wd === weekday(d)) ?? null;
export const weekHours = (week: DayHours[]) =>
  Math.round((week.reduce((n, h) => n + (h.end - h.start), 0) / 60) * 10) / 10;

/** "Mon–Fri", "Mon, Thu and Fri" */
export function weekDaysLabel(week: DayHours[]) {
  const days = week.map((h) => h.wd).sort();
  if (days.length === 0) return "No days";
  const run = days.every((x, i) => i === 0 || x === (days[i - 1] ?? 0) + 1);
  const names = days.map((x) => WEEKDAY_SHORT[x] ?? "");
  if (run && days.length > 2) return `${names[0]}–${names.at(-1)}`;
  return names.length === 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** "Fridays finish at 1:00 pm instead of 3:00 pm": what a new week changes, in plain words. */
export function describeWeekChange(from: DayHours[], to: DayHours[]) {
  const out: string[] = [];
  for (let wd = 1; wd <= 5; wd += 1) {
    const a = from.find((h) => h.wd === wd);
    const b = to.find((h) => h.wd === wd);
    const day = `${WEEKDAY_LONG[wd]}s`;
    if (a && !b) out.push(`${day} off`);
    else if (!a && b) out.push(`${day} added, ${clock(b.start)} to ${clock(b.end)}`);
    else if (a && b) {
      if (a.start !== b.start)
        out.push(`${day} start at ${clock(b.start)} instead of ${clock(a.start)}`);
      if (a.end !== b.end) out.push(`${day} finish at ${clock(b.end)} instead of ${clock(a.end)}`);
    }
  }
  return out;
}

/* Days off: leave, held days, holidays and closures. */
const STANDS = ["pending", "approved", "taken"];
export const isHeldLeave = (l: LeaveRequest) => l.status === "pending";

/** The leave (approved, taken, or still held while HR decides) covering day `d`. */
export const leaveOn = (s: Days, therapistId: string, d: number) =>
  s.leave.find(
    (l) => l.therapistId === therapistId && STANDS.includes(l.status) && l.fromD <= d && d <= l.toD,
  );

export function closureApplies(c: Closure, t: Therapist) {
  switch (c.scope.kind) {
    case "everyone":
      return true;
    case "region":
      return c.scope.area === t.area;
    case "team":
      return c.scope.discipline === t.discipline && (!c.scope.area || c.scope.area === t.area);
    case "people":
      return c.scope.ids.includes(t.id);
  }
}
export function scopeLabel(s: FlowState, c: Pick<Closure, "scope">) {
  switch (c.scope.kind) {
    case "everyone":
      return "Everyone";
    case "region":
      return regionLabel(c.scope.area);
    case "team":
      return `${c.scope.discipline}${c.scope.area ? ` · ${regionLabel(c.scope.area)}` : ""}`;
    case "people":
      return c.scope.ids.map((id) => first(byId(s, id)?.name ?? "")).join(", ");
  }
}
export const closureOn = (s: Days, t: Therapist, d: number) =>
  s.closures.find((c) => c.fromD <= d && d <= c.toD && closureApplies(c, t));
/** A closure that shuts everyone, for the calendar's day headers. */
export const closureForAll = (s: FlowState, d: number) =>
  s.closures.find((c) => c.scope.kind === "everyone" && c.fromD <= d && d <= c.toD);

export type DayBlock = {
  kind: "holiday" | "closure" | "leave" | "held" | "off";
  label: string;
  /** Minutes blocked; a whole day is 0 to 1440. */
  start: number;
  end: number;
};
const ALL_DAY = { start: 0, end: 24 * 60 };

/** Everything that stops a therapist being booked on day `d`, whole day or part of it. */
export function dayBlocks(s: Days, t: Therapist, d: number): DayBlock[] {
  const out: DayBlock[] = [];
  const holiday = holidayName(d);
  if (holiday) out.push({ kind: "holiday", label: holiday, ...ALL_DAY });
  const c = closureOn(s, t, d);
  if (c) out.push({ kind: "closure", label: c.name, start: c.fromMin ?? 0, end: 24 * 60 });
  const l = leaveOn(s, t.id, d);
  if (l)
    out.push({
      kind: isHeldLeave(l) ? "held" : "leave",
      label: isHeldLeave(l) ? "Day held: leave waiting for HR" : "On leave",
      ...(l.part === "day" ? ALL_DAY : { start: l.fromMin ?? 0, end: l.toMin ?? 24 * 60 }),
    });
  if (!holiday && !hoursOn(t, d))
    out.push({
      kind: "off",
      label: isWeekend(d) ? "Weekend" : `Doesn't work ${WEEKDAY_LONG[weekday(d)]}s`,
      ...ALL_DAY,
    });
  return out;
}

/** Why a time is outside someone's bookable hours, or null when it's inside. */
export function outsideHours(
  s: Days,
  t: Therapist,
  d: number,
  start: number,
  length: number,
): string | null {
  const end = start + length;
  const name = first(t.name);
  const holiday = holidayName(d);
  if (holiday) return `${holiday}: public holiday, no bookings`;
  const c = closureOn(s, t, d);
  if (c && end > (c.fromMin ?? 0))
    return `${c.name}: closed${c.fromMin ? ` from ${clock(c.fromMin)}` : ""}`;
  if (isWeekend(d)) return "Weekend: outside working hours";
  const l = leaveOn(s, t.id, d);
  if (l && (l.part === "day" || (start < (l.toMin ?? 1440) && (l.fromMin ?? 0) < end)))
    return isHeldLeave(l)
      ? `${name}'s day is held while HR decides leave`
      : `${name} is on leave that day`;
  const open = s.openHours?.find((x) => x.wd === weekday(d));
  if (s.openHours && !open) return `Medisense is closed on ${WEEKDAY_LONG[weekday(d)]}s`;
  if (open && (start < open.start || end > open.end))
    return `Outside opening hours (${clock(open.start)} to ${clock(open.end)})`;
  const h = hoursOn(t, d);
  if (!h) return `${name} doesn't work ${WEEKDAY_LONG[weekday(d)]}s`;
  if (start < h.start || end > h.end)
    return `Outside ${name}'s hours (${clock(h.start)} to ${clock(h.end)})`;
  return null;
}

/** Why someone isn't working today, for lists; undefined when they are. */
export function offLabel(s: Days, t: Therapist, d = 0): string | undefined {
  if (t.status === "invited" || t.status === "inactive") return "not working yet";
  const l = leaveOn(s, t.id, d);
  if (l && l.part === "day" && !isHeldLeave(l)) return "leave";
  return hoursOn(t, d) ? undefined : "day off";
}
/** The minute leave starts part-way through day `d`. */
export function leavesAt(s: Days, t: Therapist, d: number) {
  const l = leaveOn(s, t.id, d);
  return l && l.part !== "day" && !isHeldLeave(l) ? l.fromMin : undefined;
}

/* Registration and checks. */
const REGISTER: Record<Discipline, string> = {
  OT: "AHPRA registration",
  Physio: "AHPRA registration",
  Psychology: "AHPRA registration",
  Nursing: "AHPRA registration",
  Podiatry: "AHPRA registration",
  Speech: "Speech Pathology Australia certification",
  Dietetics: "Accredited Practising Dietitian",
  "Exercise Phys": "ESSA accreditation",
  "Trauma Therapy": "Professional registration",
};
export function checkName(kind: CheckKind, discipline: Discipline) {
  switch (kind) {
    case "ahpra":
      return REGISTER[discipline];
    case "insurance":
      return "Professional indemnity insurance";
    case "blue-card":
      return "Blue Card";
    case "ndis":
      return "NDIS worker screening";
    case "car":
      return "Driver licence and car insurance";
    case "first-aid":
      return "First aid and CPR";
    case "manual":
      return "Manual handling";
  }
}
export const CHECK_SHORT: Record<CheckKind, string> = {
  ahpra: "Registration",
  insurance: "Insurance",
  "blue-card": "Blue Card",
  ndis: "NDIS screening",
  car: "Car insurance",
  "first-aid": "First aid",
  manual: "Manual handling",
};
/** What a check lets someone do. */
export const CHECK_FOR: Record<CheckKind, string> = {
  ahpra: "All visits",
  insurance: "All visits",
  "first-aid": "All visits",
  "blue-card": "Anyone under 18",
  ndis: "NDIS participants",
  car: "Home and community visits",
  manual: "Not needed for bookings",
};

/** The checks someone must hold, worked out from their therapy, programs, ages and settings. */
export function requiredChecks(t: {
  children: boolean;
  programs: Program[];
  settings: { place: Place; ok: boolean }[];
}): CheckKind[] {
  const goes = t.settings.some((x) => x.ok && (x.place === "Home" || x.place === "Community"));
  return [
    "ahpra",
    ...(t.children ? (["blue-card"] as const) : []),
    ...(t.programs.includes("NDIS") ? (["ndis"] as const) : []),
    "insurance",
    ...(goes ? (["car"] as const) : []),
    "first-aid",
  ];
}

export type CheckLook = "verified" | "renew" | "expired" | "review" | "missing" | "rejected";
export const RENEW_DAYS = 90;
export function checkLook(c: StaffCheck | undefined): CheckLook {
  if (!c) return "missing";
  if (c.state !== "verified") return c.state;
  if (c.expiryD === null) return "verified";
  if (c.expiryD < 0) return "expired";
  return c.expiryD <= RENEW_DAYS ? "renew" : "verified";
}
export const checkOf = (t: Therapist, kind: CheckKind) => t.checks.find((c) => c.kind === kind);
/** Verified, and still in date on day `d`. */
const holds = (t: Therapist, kind: CheckKind, d: number) => {
  const c = checkOf(t, kind);
  return c?.state === "verified" && (c.expiryD === null || c.expiryD >= d);
};
export const waitingReview = (t: Therapist) =>
  t.checks.filter((c) => c.state === "review" || c.renewal);

export type VisitNeed = { program?: Program; child: boolean; place: Place; d: number };
const applies = (kind: CheckKind, v: VisitNeed) => {
  switch (kind) {
    case "blue-card":
      return v.child;
    case "ndis":
      return v.program === "NDIS";
    case "car":
      return v.place === "Home" || v.place === "Community";
    case "manual":
      return false;
    default:
      return true;
  }
};

/** The check that stops this visit, in plain words, or null. */
export function checkBlock(t: Therapist, v: VisitNeed): { kind: CheckKind; reason: string } | null {
  for (const kind of ["ahpra", "insurance", "first-aid", "blue-card", "ndis", "car"] as const) {
    if (!applies(kind, v) || holds(t, kind, v.d)) continue;
    const c = checkOf(t, kind);
    const look = checkLook(c);
    const name = CHECK_SHORT[kind].replace(/^(Registration|Insurance|First|Car)/, (x) =>
      x.toLowerCase(),
    );
    return {
      kind,
      reason:
        look === "expired"
          ? `${name} expired`
          : look === "review"
            ? `${name} not verified yet`
            : look === "missing" || look === "rejected"
              ? `no ${name}`
              : `${name} runs out ${c?.expiryD === null || c?.expiryD === undefined ? "before then" : dayYear(c.expiryD)}`,
    };
  }
  return null;
}

export const isChildVisit = (s: FlowState, v: Pick<Visit, "patientId" | "child" | "program">) =>
  v.child === true ||
  v.program === "Early Childhood" ||
  (s.patients.find((p) => p.id === v.patientId)?.age ?? 99) < 18;

/** Why someone can't be booked for this visit whatever the time: status first, then checks. */
export function personBlock(t: Therapist, v: VisitNeed): string | null {
  if (t.status === "pending") return "pending verification";
  if (t.status === "invited") return "invited, not verified yet";
  if (t.status === "inactive") return "no longer at Medisense";
  if (t.startD > v.d) return `starts ${dayYear(t.startD)}`;
  if (t.leaving?.status === "confirmed" && v.d > t.leaving.lastD)
    return `leaves ${dayYear(t.leaving.lastD)}`;
  return checkBlock(t, v)?.reason ?? null;
}

/** Booked visits from today that someone isn't cleared for. */
export function blockedVisits(s: FlowState, t: Therapist) {
  return s.visits.filter(
    (v) =>
      v.therapistId === t.id &&
      v.d >= 0 &&
      v.status === "booked" &&
      personBlock(t, { program: v.program, child: isChildVisit(s, v), place: v.place, d: v.d }),
  );
}

export function checksSummary(t: Therapist) {
  const need = requiredChecks(t);
  const looks = need.map((k) => checkLook(checkOf(t, k)));
  const n = (l: CheckLook) => looks.filter((x) => x === l).length;
  const dated = need
    .flatMap((k) => {
      const c = checkOf(t, k);
      return c && c.expiryD !== null && checkLook(c) !== "missing" ? [c] : [];
    })
    .sort((a, b) => (a.expiryD ?? 0) - (b.expiryD ?? 0));
  return {
    required: need.length,
    current: n("verified") + n("renew"),
    renew: n("renew"),
    expired: n("expired"),
    review: waitingReview(t).length,
    missing: n("missing") + n("rejected"),
    next: dated[0] ?? null,
  };
}

/** Whether someone can take new patients, and the reason when they can't. */
export function newPatients(t: Therapist): { ok: boolean; why: string } {
  if (t.status === "pending") return { ok: false, why: "Pending verification" };
  if (t.status === "invited") return { ok: false, why: "Invited, waiting for documents" };
  if (t.status === "inactive") return { ok: false, why: "Left Medisense" };
  if (t.leaving?.status === "confirmed")
    return { ok: false, why: `Leaving ${dayYear(t.leaving.lastD)}` };
  if (t.status === "paused") return { ok: false, why: "Paused by admin" };
  const c = checksSummary(t);
  if (c.expired || c.missing)
    return { ok: false, why: c.expired ? "A check has expired" : "A check is missing" };
  if (t.room <= 0) return { ok: false, why: "Caseload full" };
  return { ok: true, why: "All required checks current" };
}

export function caseloadLook(t: Therapist) {
  const share = t.limit ? t.caseload / t.limit : 1;
  return share >= 0.85
    ? ({ label: t.caseload >= t.limit ? "Full" : "Nearly full", tone: "watch" } as const)
    : share >= 0.3
      ? ({ label: "Healthy", tone: "healthy" } as const)
      : ({ label: "Room", tone: "available" } as const);
}

/** Visits this week and the hours they use: the visit, its travel and 30 minutes for the note. */
export function weekLoad(s: FlowState, t: Therapist, from = mondayOf(0)) {
  const list = s.visits.filter(
    (v) =>
      v.therapistId === t.id &&
      v.d >= from &&
      v.d <= from + 6 &&
      (v.status === "booked" || v.status === "done"),
  );
  const open = Array.from({ length: 5 }, (_, i) => from + i).reduce((n, d) => {
    const h = hoursOn(t, d);
    const block = dayBlocks(s, t, d).find((b) => b.kind !== "off");
    if (!h || (block && block.start <= h.start)) return n;
    return n + ((block ? Math.min(block.start, h.end) : h.end) - h.start);
  }, 0);
  const used = list.reduce((n, v) => n + v.length + (v.travel?.min ?? 15) + 30, 0);
  return {
    visits: list.length,
    used: open ? Math.min(100, Math.round((used / open) * 100)) : 0,
    freeHours: Math.max(0, Math.round((open - used) / 60)),
  };
}

/* Counting leave. */
export const LEAVE_NOTICE_DAYS = 14;
export const HOURS_PER_DAY = 8;
/** Leave of these kinds comes off a balance. */
export const balanceKind = (type: LeaveType): "annual" | "personal" | null =>
  type === "Annual leave" ? "annual" : type === "Personal or carer's leave" ? "personal" : null;

export type LeaveSpan = {
  fromD: number;
  toD: number;
  part: LeavePart;
  fromMin?: number;
  toMin?: number;
};

/** The part of a day someone is off. */
export function partMinutes(part: LeavePart, h: DayHours, fromMin?: number, toMin?: number) {
  const noon = 12 * 60;
  if (part === "morning") return { start: h.start, end: Math.min(noon, h.end) };
  if (part === "afternoon") return { start: Math.max(noon, h.start), end: h.end };
  if (part === "hours")
    return { start: Math.max(h.start, fromMin ?? h.start), end: Math.min(h.end, toMin ?? h.end) };
  return { start: h.start, end: h.end };
}

/** Working days and hours in a span. Public holidays, closures and days not worked never count. */
export function countLeave(s: Days, t: Therapist, span: LeaveSpan) {
  const dates: number[] = [];
  const skipped: { d: number; name: string }[] = [];
  let minutes = 0;
  for (let d = span.fromD; d <= span.toD; d += 1) {
    const h = hoursOn(t, d);
    if (!h) continue;
    const c = closureOn(s, t, d);
    const shut = holidayName(d) ?? (c && c.fromMin === undefined ? c.name : null);
    if (shut) {
      skipped.push({ d, name: shut });
      continue;
    }
    dates.push(d);
    const p = partMinutes(span.part, h, span.fromMin, span.toMin);
    // A full day is 8 hours of balance at most, whatever the hours worked.
    minutes += Math.min(HOURS_PER_DAY * 60, Math.max(0, p.end - p.start));
  }
  const hours = Math.round((minutes / 60) * 10) / 10;
  const days =
    span.part === "day" ? dates.length : Math.round((minutes / 60 / HOURS_PER_DAY) * 10) / 10;
  return { dates, skipped, days, hours };
}

export const spanOf = (l: LeaveRequest): LeaveSpan => ({
  fromD: l.fromD,
  toD: l.toD,
  part: l.part,
  fromMin: l.fromMin,
  toMin: l.toMin,
});

/** "Mon 11 – Wed 13 Jan 2027" */
export function spanLabel(fromD: number, toD: number, year = false) {
  const end = year ? dayYear(toD) : dayShort(toD);
  if (fromD === toD) return end;
  const sameMonth = dayMonth(fromD).split(" ")[1] === dayMonth(toD).split(" ")[1];
  return `${sameMonth ? dayShort(fromD).split(" ").slice(0, 2).join(" ") : dayShort(fromD)} – ${end}`;
}

/** Booked visits that fall in a stretch of leave. */
export function visitsInSpan(s: FlowState, t: Therapist, span: LeaveSpan) {
  return s.visits
    .filter((v) => {
      if (v.therapistId !== t.id || v.d < span.fromD || v.d > span.toD) return false;
      if (v.status !== "booked" && v.status !== "offer") return false;
      if (span.part === "day") return true;
      const h = hoursOn(t, v.d);
      if (!h) return true;
      const p = partMinutes(span.part, h, span.fromMin, span.toMin);
      return v.start < p.end && p.start < v.start + v.length;
    })
    .sort((a, b) => a.d - b.d || a.start - b.start);
}
export function leaveVisits(s: FlowState, l: LeaveRequest) {
  const t = byId(s, l.therapistId);
  return t ? visitsInSpan(s, t, spanOf(l)) : [];
}

/** Colleagues in the same therapy and region away on any of those days. Dates only, no reasons. */
export function teamAway(s: FlowState, t: Therapist, fromD: number, toD: number, except?: string) {
  return s.leave
    .filter(
      (l) =>
        l.id !== except &&
        l.therapistId !== t.id &&
        STANDS.includes(l.status) &&
        l.toD >= fromD &&
        l.fromD <= toD,
    )
    .flatMap((l) => {
      const who = byId(s, l.therapistId);
      return who && who.discipline === t.discipline && who.area === t.area ? [{ who, l }] : [];
    });
}

export type LeaveCheck = { label: string; sub?: string; ok: boolean; soft?: boolean };

/** The checks a therapist sees before sending, and HR sees again when deciding. */
export function leaveChecks(
  s: FlowState,
  t: Therapist,
  l: LeaveSpan & { type: LeaveType; askedD: number; id?: string },
) {
  const count = countLeave(s, t, l);
  const kind = balanceKind(l.type);
  const left = kind ? t.leave[kind].left : null;
  const after = left === null ? null : Math.round((left - count.days) * 10) / 10;
  const notice = l.fromD - l.askedD;
  const away = teamAway(s, t, l.fromD, l.toD, l.id);
  const visits = visitsInSpan(s, t, l);
  const reports = reportsDue(s, t, l.fromD, l.toD);
  return { count, kind, after, notice, away, visits, reports };
}

/** Reports the therapist owes while they'd be away. */
export function reportsDue(s: FlowState, t: Therapist, fromD: number, toD: number) {
  return s.tasks.filter(
    (x) =>
      !x.done &&
      x.owner === t.name &&
      x.source === "Report" &&
      x.dueD >= fromD &&
      x.dueD <= addBusinessDays(toD, 1),
  );
}

/* HR's queue. */
export const pendingLeaveList = (s: FlowState) => s.leave.filter((l) => l.status === "pending");
/** Still waiting on or after its first day. */
export const notDecidedInTime = (l: LeaveRequest) => l.status === "pending" && l.fromD <= 0;
export const pendingHours = (s: FlowState) => s.hoursRequests.filter((h) => h.status === "pending");

export const planReady = (p: LeavePlan | undefined) => !!p && (!p.family || p.family === "agreed");
/** Visits in a leave request without a finished plan. */
export const leaveNotReady = (s: FlowState, l: LeaveRequest) =>
  leaveVisits(s, l).filter((v) => !planReady(l.plans[v.id]));

export type CheckGroup = "review" | "expired" | "renew" | "missing";
/** Therapists HR should look at, one row each, under the most urgent thing. */
export function checksQueue(s: FlowState) {
  const out: { t: Therapist; group: CheckGroup; check: StaffCheck | null; count: number }[] = [];
  for (const t of s.therapists) {
    if (t.status === "inactive" || t.status === "invited") continue;
    const waiting = waitingReview(t);
    const need = requiredChecks(t);
    const find = (look: CheckLook) =>
      need.flatMap((k) => {
        const c = checkOf(t, k);
        return checkLook(c) === look ? [c ?? null] : [];
      });
    if (waiting.length)
      out.push({ t, group: "review", check: waiting[0] ?? null, count: waiting.length });
    else if (find("expired").length)
      out.push({ t, group: "expired", check: find("expired")[0] ?? null, count: 1 });
    else if (find("missing").length || find("rejected").length)
      out.push({
        t,
        group: "missing",
        check: find("missing")[0] ?? find("rejected")[0] ?? null,
        count: 1,
      });
    else if (find("renew").length)
      out.push({ t, group: "renew", check: find("renew")[0] ?? null, count: 1 });
  }
  return out;
}

/** The numbers on the menu badge, the tabs and the Work and approvals card. */
export function hrCounts(s: FlowState) {
  const leave = pendingLeaveList(s).length;
  const hours = pendingHours(s).length;
  const checks = checksQueue(s).length;
  return {
    leave,
    hours,
    checks,
    late: pendingLeaveList(s).filter(notDecidedInTime).length,
    total: leave + hours + checks,
  };
}

export function peopleTotals(s: FlowState) {
  const team = s.therapists.filter((t) => t.status !== "inactive");
  const can = team.filter((t) => newPatients(t).ok);
  const staff = team.filter((t) => t.status !== "invited");
  return {
    all: team.length,
    north: team.filter((t) => t.area === "North").length,
    south: team.filter((t) => t.area === "South").length,
    can: can.length,
    places: can.reduce((n, t) => n + t.room, 0),
    pending: team.filter((t) => t.status === "pending").length,
    invited: team.filter((t) => t.status === "invited").length,
    expired: team.filter((t) => checksSummary(t).expired > 0).length,
    compliant: staff.filter((t) => {
      const c = checksSummary(t);
      return c.current === c.required;
    }).length,
    staff: staff.length,
    cantBook: staff.filter((t) => personBlock(t, { child: false, place: "Telehealth", d: 0 }))
      .length,
    atRisk: staff.reduce((n, t) => n + blockedVisits(s, t).length, 0),
  };
}

/** The one thing admin should do next about this person, most urgent first. */
export function attention(
  s: FlowState,
  t: Therapist,
): { tone: "over" | "watch"; title: string; sub: string; rank: number } | null {
  const c = checksSummary(t);
  const blocked = blockedVisits(s, t);
  if (t.status === "invited")
    return {
      tone: "watch",
      title: "Waiting for documents",
      sub: `Invited · ${plural(c.missing, "check")} still to send`,
      rank: 5,
    };
  if (t.status === "pending" && blocked.length && !c.expired)
    return {
      tone: "over",
      title: `${plural(blocked.length, "visit")} booked before verification`,
      sub: "Move or cover them, or verify the checks first",
      rank: 0,
    };
  if (c.expired) {
    const x = requiredChecks(t)
      .map((k) => checkOf(t, k))
      .find((k) => checkLook(k) === "expired");
    const name = x ? CHECK_SHORT[x.kind] : "A check";
    const v = blocked[0];
    if (v)
      return {
        tone: "over",
        title: `${plural(blocked.length, "visit")} booked after ${name.replace(/^(Registration|Insurance|First|Car)/, (w) => w.toLowerCase())} expired`,
        sub: `${dayShort(v.d)} · ${v.patient} · move ${blocked.length === 1 ? "it" : "them"}`,
        rank: 1,
      };
    return {
      tone: "over",
      title: `${name} expired ${plural(-(x?.expiryD ?? 0), "day")} ago`,
      sub: x?.renewal
        ? "New copy waiting for review"
        : x?.askedD !== undefined
          ? `Renewal requested ${dayShort(x.askedD)} · not received`
          : "Reminder sent · awaiting new copy",
      rank: 2,
    };
  }
  if (t.status === "pending")
    return {
      tone: "watch",
      title: "Documents to verify",
      sub: `${plural(c.review, "document")} waiting for the clinical lead`,
      rank: 3,
    };
  const leave = s.leave.filter((l) => l.therapistId === t.id && l.status === "pending");
  const late = leave.find(notDecidedInTime);
  const hours = s.hoursRequests.find((h) => h.therapistId === t.id && h.status === "pending");
  if (late) {
    const n = leaveVisits(s, late).length;
    const over = late.toD < 0;
    return {
      tone: "over",
      title: `Leave request ${spanLabel(late.fromD, late.toD)} ${over ? "still waiting" : "not decided"}`,
      sub: over
        ? "Those dates have passed · record or decline"
        : n
          ? `${plural(n, "visit")} booked inside it`
          : "It has already started · record or decline",
      rank: 4 + (over ? 0.5 : 0),
    };
  }
  const next = leave[0];
  if (next || hours)
    return {
      tone: "watch",
      title:
        next && hours
          ? "Leave and change of hours waiting"
          : next
            ? "Leave waiting"
            : "Change of hours waiting",
      sub: [
        next ? `Leave ${spanLabel(next.fromD, next.toD)}` : "",
        hours ? `${hours.summary} from ${dayMonth(hours.fromD)}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      rank: 6,
    };
  if (c.review)
    return {
      tone: "watch",
      title: "New document to verify",
      sub: "Waiting for the clinical lead",
      rank: 6,
    };
  return null;
}

/* Changes of hours. */
/** Booked visits that fall outside a new week, one row per patient and time. */
export function visitsOutsideWeek(
  s: FlowState,
  t: Therapist,
  week: DayHours[],
  fromD: number,
  toD: number | null,
) {
  const all = s.visits.filter((v) => {
    if (v.therapistId !== t.id || v.status !== "booked" || v.d < fromD) return false;
    if (toD !== null && v.d > toD) return false;
    const h = week.find((x) => x.wd === weekday(v.d));
    return !h || v.start < h.start || v.start + v.length > h.end;
  });
  const rows = new Map<string, { visit: Visit; all: Visit[] }>();
  for (const v of all.sort((a, b) => a.d - b.d)) {
    const key = `${v.patient}|${weekday(v.d)}|${v.start}`;
    const row = rows.get(key);
    if (row) row.all.push(v);
    else rows.set(key, { visit: v, all: [v] });
  }
  return [...rows.values()];
}
export const hoursRequestVisits = (s: FlowState, h: HoursRequest) => {
  const t = byId(s, h.therapistId);
  return t ? visitsOutsideWeek(s, t, h.week, h.fromD, h.toD) : [];
};

/* Closures. */
export function visitsInClosure(
  s: FlowState,
  c: Pick<Closure, "fromD" | "toD" | "fromMin" | "scope">,
) {
  const ids = new Set(
    s.therapists
      .filter((t) => closureApplies({ ...c, id: "", name: "", message: "", moved: 0 }, t))
      .map((t) => t.id),
  );
  return s.visits.filter(
    (v) =>
      ids.has(v.therapistId) &&
      v.d >= c.fromD &&
      v.d <= c.toD &&
      v.status === "booked" &&
      v.start + v.length > (c.fromMin ?? 0),
  );
}

/* Free times and who else could see a patient. */
const GAP = 15;
/** True when the therapist is working, cleared for the visit and has nothing else then. */
export function isFree(
  s: FlowState,
  t: Therapist,
  d: number,
  start: number,
  length: number,
  ignore?: string,
) {
  if (outsideHours(s, t, d, start, length)) return false;
  return !s.visits.some(
    (v) =>
      v.therapistId === t.id &&
      v.d === d &&
      v.id !== ignore &&
      v.status !== "cancelled" &&
      start < v.start + v.length + GAP &&
      v.start < start + length + GAP,
  );
}

/** The first free time after day `after`, near the visit's usual time. `taken` are times already planned. */
export function nextFree(
  s: FlowState,
  t: Therapist,
  after: number,
  prefer: number,
  length: number,
  taken: { d: number; start: number; length: number }[] = [],
) {
  const tries = [prefer, 14 * 60, 15 * 60 + 30, 13 * 60 + 30, 10 * 60, 11 * 60 + 30, 9 * 60];
  for (let d = after + 1; d < after + 30; d += 1)
    for (const start of tries)
      if (
        isFree(s, t, d, start, length) &&
        !taken.some(
          (x) => x.d === d && start < x.start + x.length + GAP && x.start < start + length + GAP,
        )
      )
        return { d, start };
  return null;
}

/** Colleagues who could see this visit at its own time: same therapy and region, cleared and free. */
export function coversFor(s: FlowState, v: Visit) {
  const own = byId(s, v.therapistId);
  if (!own) return [];
  const need = { program: v.program, child: isChildVisit(s, v), place: v.place, d: v.d };
  return s.therapists.filter(
    (t) =>
      t.id !== own.id &&
      t.discipline === own.discipline &&
      (t.area === own.area || v.place === "Telehealth") &&
      !personBlock(t, need) &&
      canDoService(t, v.service) &&
      isFree(s, t, v.d, v.start, v.length),
  );
}
export const canDoService = (t: Therapist, service: string | undefined) =>
  !service || t.services.some((x) => x.ok && x.name === service);

/** Times already given to other visits in this leave's plan. */
const plannedTimes = (s: FlowState, l: LeaveRequest, except: string) =>
  leaveVisits(s, l).flatMap((v) => {
    const p = l.plans[v.id];
    return v.id !== except && p?.kind === "move" && p.d !== undefined && p.start !== undefined
      ? [{ d: p.d, start: p.start, length: v.length }]
      : [];
  });

/** What the portal would do with a visit nobody has planned yet. */
export function suggestPlan(s: FlowState, l: LeaveRequest, v: Visit): LeavePlan | null {
  const t = byId(s, l.therapistId);
  if (!t) return null;
  const slot = nextFree(s, t, Math.max(l.toD, 0), v.start, v.length, plannedTimes(s, l, v.id));
  if (slot) return { kind: "move", ...slot };
  const cover = coversFor(s, v)[0];
  return cover ? { kind: "cover", therapistId: cover.id, family: "to-ask" } : null;
}

export function planLabel(s: FlowState, l: LeaveRequest, p: LeavePlan) {
  const who = first(byId(s, l.therapistId)?.name ?? "the therapist");
  switch (p.kind) {
    case "cover": {
      const c = byId(s, p.therapistId);
      return {
        label: `Cover by ${c?.name ?? "a colleague"}`,
        sub: p.family
          ? p.family === "agreed"
            ? "New therapist · the family agreed"
            : p.family === "declined"
              ? "The family said no · choose something else"
              : "New therapist · family must agree first"
          : `${c?.discipline ?? ""} · free then`,
      };
    }
    case "move":
      return {
        label: `Move to ${dayShort(p.d ?? 0)}, ${clock(p.start ?? 0)}`,
        sub: `Stays with ${who}`,
      };
    case "telehealth":
      return {
        label: "Telehealth with a colleague",
        sub: `${byId(s, p.therapistId)?.name ?? ""} · same time`,
      };
    case "cancel":
      return { label: "Cancel this visit", sub: "Family is told and offered the next time" };
  }
}

/* Leaving. */
export type Handover = {
  patient: string;
  patientId?: string;
  program?: Program;
  service: string;
  next: Visit | null;
  inProgress: boolean;
};
/** Everyone on a therapist's list who still needs someone after they go. */
export function handoverList(s: FlowState, t: Therapist): Handover[] {
  const names = new Map<string, Handover>();
  for (const v of s.visits
    .filter((x) => x.therapistId === t.id && x.d >= 0 && x.status === "booked")
    .sort((a, b) => a.d - b.d || a.start - b.start)) {
    if (names.has(v.patient)) continue;
    names.set(v.patient, {
      patient: v.patient,
      patientId: v.patientId,
      program: v.program,
      service: v.service ?? SERVICE_NAME[t.discipline],
      next: v,
      inProgress: v.type === "Assessment" && !!v.label?.includes("in progress"),
    });
  }
  for (const p of s.patients)
    if (p.therapistId === t.id && p.status !== "closed" && !names.has(p.name))
      names.set(p.name, {
        patient: p.name,
        patientId: p.id,
        program: p.program,
        service: SERVICE_NAME[t.discipline],
        next: null,
        inProgress: false,
      });
  return [...names.values()];
}

/** Who could take a patient over, best first, and why others in the team can't. */
export function handoverOptions(
  s: FlowState,
  t: Therapist,
  h: Handover,
  chosen: { patient: string; therapistId: string | null }[],
) {
  const given = (id: string) =>
    chosen.filter((c) => c.therapistId === id && c.patient !== h.patient).length;
  const child = h.next ? isChildVisit(s, h.next) : false;
  const place = h.next?.place ?? "Home";
  const list = s.therapists.filter(
    (x) =>
      x.id !== t.id &&
      x.discipline === t.discipline &&
      x.area === t.area &&
      !personBlock(x, { program: h.program, child, place, d: 0 }) &&
      x.status === "active" &&
      !x.leaving &&
      canDoService(x, h.service) &&
      x.room - given(x.id) > 0,
  );
  const worksThen = (x: Therapist) => (h.next ? (hoursOn(x, h.next.d) ? 1 : 0) : 0);
  const special = (x: Therapist) =>
    h.program && x.strengths.some((k) => k.toLowerCase() === h.program?.toLowerCase()) ? 1 : 0;
  return list
    .map((x) => ({ t: x, left: x.room - given(x.id), works: worksThen(x) === 1 }))
    .sort(
      (a, b) => worksThen(b.t) - worksThen(a.t) || special(b.t) - special(a.t) || b.left - a.left,
    );
}
/** The portal's suggestion. An assessment part-way through is left for a person to choose. */
export function suggestHandover(s: FlowState, t: Therapist) {
  const out: { patient: string; therapistId: string | null }[] = [];
  for (const h of handoverList(s, t))
    out.push({
      patient: h.patient,
      therapistId: h.inProgress ? null : (handoverOptions(s, t, h, out)[0]?.t.id ?? null),
    });
  return out;
}

/* Unwell today. */
export type UnwellLength = "today" | "two" | "unsure";
export function unwellSpan(length: UnwellLength) {
  return { fromD: 0, toD: length === "two" ? addBusinessDays(0, 1) : 0 };
}
/** Visits someone unwell can't do: the rest of today, and tomorrow when they said so. */
export function unwellVisits(s: FlowState, therapistId: string, length: UnwellLength) {
  const { toD } = unwellSpan(length);
  return s.visits
    .filter(
      (v) =>
        v.therapistId === therapistId &&
        v.d >= 0 &&
        v.d <= toD &&
        v.status === "booked" &&
        (v.d > 0 || v.start + v.length > nowMin()),
    )
    .sort((a, b) => a.d - b.d || a.start - b.start);
}
/** Working days in a row off sick up to and including this span. */
export function sickRun(s: FlowState, t: Therapist, toD: number) {
  let n = 0;
  for (let d = toD; d > toD - 30; d -= 1) {
    if (!isWorkday(d) || !hoursOn(t, d)) continue;
    const l = s.leave.find(
      (x) =>
        x.therapistId === t.id &&
        x.type === "Personal or carer's leave" &&
        x.status !== "declined" &&
        x.fromD <= d &&
        d <= x.toD,
    );
    if (!l) break;
    n += 1;
  }
  return n;
}

export const daysWaiting = (askedD: number) => businessDaysBetween(askedD, 0);
export const nextHoliday = (from = 0) => {
  const out: { d: number; name: string }[] = [];
  for (let d = from; d < from + 200 && out.length < 4; d += 1) {
    const name = isHoliday(d) && !isWeekend(d) ? holidayName(d) : null;
    if (name) out.push({ d, name });
  }
  return out;
};

/** "in 54 days", "in 11 months", "52 days ago" */
export function timeLeft(d: number) {
  if (d < 0) return `${plural(-d, "day")} ago`;
  if (d === 0) return "today";
  if (d <= 95) return `in ${plural(d, "day")}`;
  const months = Math.round(d / 30.4);
  if (months < 12) return `in ${months} months`;
  const rest = months % 12;
  return `in ${plural(Math.floor(months / 12), "year")}${rest ? ` ${plural(rest, "month")}` : ""}`;
}
