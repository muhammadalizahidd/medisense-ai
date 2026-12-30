import { daysLate, isCounted, openIncidents, openTexts, therapistOf } from "./derive";
import {
  CHECK_SHORT,
  checkLook,
  leaveOn,
  newPatients,
  offLabel,
  personBlock,
  regionOfSuburb,
  waitingReview,
} from "./people";
import {
  businessDaysBetween,
  clock,
  dateOf,
  dayMonth,
  dayShort,
  holidaysBetween,
  mondayOf,
  monthName,
  nowMin,
} from "./time";
import {
  AREAS,
  DISCIPLINES,
  PROGRAMS,
  type Area,
  type Discipline,
  type FlowState,
  type Program,
  type Referral,
  type Task,
  type Therapist,
  type Visit,
} from "./types";

/*
 * The admin Dashboard's figures. Everything is worked out from the shared workflow records with one
 * set of filters, and the lists behind the charts use the same functions, so a count and the list
 * it opens can't disagree.
 */

/* Filters. */
export type Setting = "Home" | "School" | "Telehealth" | "Community" | "Daycare" | "Day program";
export const SETTINGS: Setting[] = [
  "Home",
  "School",
  "Telehealth",
  "Community",
  "Daycare",
  "Day program",
];
export type Period = "today" | "week" | "month" | "date";
export type Filters = {
  period: Period;
  /** The day a date or an earlier week is shown for; 0 is today. */
  d: number;
  region: Area | "all";
  therapy: Discipline | "all";
  program: Program | "all";
  setting: Setting | "all";
  therapist: string;
};
export const NO_FILTERS: Filters = {
  period: "today",
  d: 0,
  region: "all",
  therapy: "all",
  program: "all",
  setting: "all",
  therapist: "all",
};

const oneOf = <T extends string>(list: readonly T[], value: string | null): T | "all" =>
  list.find((x) => x === value) ?? "all";

export function readFilters(q: URLSearchParams): Filters {
  const d = Number(q.get("d") ?? 0);
  const day = Number.isInteger(d) && Math.abs(d) <= 400 ? d : 0;
  const period = (["week", "month", "date"] as const).find((x) => x === q.get("period")) ?? "today";
  return {
    period,
    d: period === "today" ? 0 : day,
    region: oneOf(AREAS, q.get("region")),
    therapy: oneOf(DISCIPLINES, q.get("therapy")),
    program: oneOf(PROGRAMS, q.get("program")),
    setting: oneOf(SETTINGS, q.get("setting")),
    therapist: q.get("therapist") ?? "all",
  };
}

/** The address for a view: only what differs from the default is written. */
export function filterQuery(f: Filters, extra: Record<string, string> = {}) {
  const q = new URLSearchParams(extra);
  if (f.period !== "today") q.set("period", f.period);
  if (f.period !== "today" && f.d !== 0) q.set("d", String(f.d));
  for (const key of ["region", "therapy", "program", "setting", "therapist"] as const)
    if (f[key] !== "all") q.set(key, f[key]);
  return q.toString();
}
export const listHref = (f: Filters, extra: Record<string, string>) =>
  `/admin/home/list?${filterQuery(f, extra)}`;

/** True when something other than the period is chosen. */
export const isNarrowed = (f: Filters) =>
  f.region !== "all" ||
  f.therapy !== "all" ||
  f.program !== "all" ||
  f.setting !== "all" ||
  f.therapist !== "all";

export type Range = { from: number; to: number };
function monthRange(d: number): Range {
  const from = d - (dateOf(d) - 1);
  let to = d;
  while (monthName(to + 1) === monthName(d)) to += 1;
  return { from, to };
}
export function rangeOf(f: Filters): Range {
  if (f.period === "week") return { from: mondayOf(f.d), to: mondayOf(f.d) + 6 };
  if (f.period === "month") return monthRange(f.d);
  return { from: f.d, to: f.d };
}
/** "today", "this week", "in December", "on Tue 15 Dec" */
export function periodWords(f: Filters) {
  if (f.period === "today" || (f.period === "date" && f.d === 0)) return "today";
  if (f.period === "date") return `on ${dayShort(f.d)}`;
  if (f.period === "month") return `in ${monthName(f.d)}`;
  return mondayOf(f.d) === mondayOf(0) ? "this week" : `week of ${dayMonth(mondayOf(f.d))}`;
}

const fitsTherapist = (t: Therapist | undefined, f: Filters) =>
  (f.region === "all" || t?.area === f.region) &&
  (f.therapy === "all" || t?.discipline === f.therapy) &&
  (f.therapist === "all" || t?.id === f.therapist);
const fitsProgram = (p: Program | undefined, f: Filters) => f.program === "all" || p === f.program;
const byTherapist = (s: FlowState, id: string | null | undefined, f: Filters) =>
  fitsTherapist(therapistOf(s, id), f);

export const therapistsIn = (s: FlowState, f: Filters) =>
  s.therapists.filter((t) => fitsTherapist(t, f));

/* Visits. */
export const settingOf = (v: Pick<Visit, "place" | "venue">): Setting => v.venue ?? v.place;

export type Kind =
  | "Sessions"
  | "Initial assessments"
  | "Review assessments"
  | "Plan reviews"
  | "Case conferences"
  | "Discharges";
export const KINDS: Kind[] = [
  "Sessions",
  "Initial assessments",
  "Review assessments",
  "Plan reviews",
  "Case conferences",
  "Discharges",
];
export function kindOf(v: Pick<Visit, "type" | "reassess">): Kind {
  switch (v.type) {
    case "Session":
      return "Sessions";
    case "Assessment":
      return v.reassess ? "Review assessments" : "Initial assessments";
    case "Review":
      return "Plan reviews";
    case "Case conference":
      return "Case conferences";
    case "Discharge":
      return "Discharges";
  }
}

export function visitsIn(s: FlowState, f: Filters, r: Range = rangeOf(f)) {
  const ids = new Set(therapistsIn(s, f).map((t) => t.id));
  return s.visits.filter(
    (v) =>
      v.d >= r.from &&
      v.d <= r.to &&
      isCounted(v) &&
      ids.has(v.therapistId) &&
      fitsProgram(v.program, f) &&
      (f.setting === "all" || settingOf(v) === f.setting),
  );
}

const tally = <K extends string>(
  keys: readonly K[],
  visits: Visit[],
  of: (v: Visit) => K | undefined,
) => {
  const n = new Map<K, number>(keys.map((k) => [k, 0]));
  for (const v of visits) {
    const k = of(v);
    if (k !== undefined) n.set(k, (n.get(k) ?? 0) + 1);
  }
  return keys.map((key) => ({ key, n: n.get(key) ?? 0 }));
};
export const settingCounts = (visits: Visit[]) => tally(SETTINGS, visits, settingOf);
export const kindCounts = (visits: Visit[]) => tally(KINDS, visits, kindOf);
/** Every therapy with visits in the period, busiest first. */
export const therapyCounts = (s: FlowState, visits: Visit[]) =>
  tally(DISCIPLINES, visits, (v) => therapistOf(s, v.therapistId)?.discipline)
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);

/** Active patients by program. A caseload has no setting, so that filter doesn't change it. */
export function programCounts(s: FlowState, f: Filters, visits: Visit[]) {
  const list = therapistsIn(s, f);
  const ids = new Set(list.map((t) => t.id));
  const seen = s.people?.filter((p) => p.therapistIds.some((id) => ids.has(id)));
  return PROGRAMS.filter((p) => f.program === "all" || p === f.program).map((program) => ({
    program,
    visits: visits.filter((v) => v.program === program).length,
    patients: seen
      ? seen.filter((p) => p.program === program).length
      : list.reduce((n, t) => n + (t.mix.find((m) => m.program === program)?.n ?? 0), 0),
  }));
}
export const patientTotal = (s: FlowState, f: Filters) =>
  programCounts(s, f, []).reduce((n, p) => n + p.patients, 0);

/* The number strip. */
export type Change = { by: number; than: string } | null;
export function headlineNumbers(s: FlowState, f: Filters) {
  const range = rangeOf(f);
  const now = visitsIn(s, f, range);
  const count = (list: Visit[], k: Kind[]) => list.filter((v) => k.includes(kindOf(v))).length;
  const oneDay = range.from === range.to;
  // A month reaches back further than the records, so only days and weeks are compared.
  const before =
    f.period === "month" ? null : visitsIn(s, f, { from: range.from - 7, to: range.to - 7 });
  const than = oneDay
    ? `last ${dayShort(range.from).slice(0, 3)}`
    : mondayOf(range.from) === mondayOf(0)
      ? "last week"
      : "the week before";
  const change = (a: number, b: number | null): Change =>
    b === null || !before?.length ? null : { by: a - b, than };
  const sessions = count(now, ["Sessions"]);
  const done = now.filter((v) => v.status === "done" || v.status === "dna").length;
  const telehealth = now.filter((v) => settingOf(v) === "Telehealth").length;
  const due = tasksIn(s, f).filter((t) => t.dueD <= Math.max(range.to, 0));
  const monday = mondayOf(0);
  return {
    visits: now.length,
    visitsChange: change(now.length, before?.length ?? null),
    done,
    initial: count(now, ["Initial assessments"]),
    review: count(now, ["Review assessments"]),
    sessions,
    sessionsChange: change(sessions, before ? count(before, ["Sessions"]) : null),
    telehealth,
    telehealthShare: now.length ? Math.round((telehealth / now.length) * 100) : 0,
    patients: patientTotal(s, f),
    newPatients: funnelRows(s, f).filter(
      (r) => r.firstVisitD !== undefined && r.firstVisitD >= monday,
    ).length,
    tasksDue: due.length,
    tasksOverdue: due.filter((t) => t.dueD < 0).length,
  };
}

/* Eight weeks of visits. */
export function weeklyVisits(s: FlowState, f: Filters) {
  const monday = mondayOf(0);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = monday - (7 - i) * 7;
    const list = visitsIn(s, f, { from, to: from + 6 });
    return {
      d: from,
      label: dayMonth(from),
      visits: list.length,
      sessions: list.filter((v) => v.type === "Session").length,
    };
  });
  return {
    weeks,
    average: Math.round(weeks.reduce((n, w) => n + w.visits, 0) / weeks.length),
    thisWeek: weeks.at(-1)?.visits ?? 0,
    holiday: holidaysBetween(monday, monday + 4).length > 0,
  };
}

/* The team today. */
export type TeamState = "working" | "off" | "leave" | "unwell" | "blocked";
export const UNWELL_VIA = "I'm unwell today";
export const isUnwell = (s: FlowState, t: Therapist) => {
  const l = leaveOn(s, t.id, 0);
  return l?.via === UNWELL_VIA;
};
export function teamState(s: FlowState, t: Therapist): TeamState {
  if (t.status !== "active") return "blocked";
  if (isUnwell(s, t)) return "unwell";
  const off = offLabel(s, t);
  if (off === "leave") return "leave";
  if (off) return "off";
  // The same rule as the team count on Work and approvals: an expired check stops all visits.
  return personBlock(t, { child: false, place: "Telehealth", d: 0 }) ? "blocked" : "working";
}
export function teamToday(s: FlowState, f: Filters) {
  const list = therapistsIn(s, f).map((t) => ({ therapist: t, state: teamState(s, t) }));
  const n = (state: TeamState) => list.filter((x) => x.state === state).length;
  return {
    list,
    total: list.length,
    working: n("working"),
    off: n("off"),
    leave: n("leave"),
    unwell: n("unwell"),
    blocked: n("blocked"),
  };
}

/* Free places. */
export const roomTone = (n: number) => (n >= 10 ? "healthy" : n >= 5 ? "watch" : "over");
/** Free places someone can be offered now; none while a check stops new patients. */
export const placesFree = (t: Therapist) =>
  newPatients(t).ok ? Math.max(0, t.limit - t.caseload) : 0;
export function roomFor(s: FlowState, f: Filters) {
  const list = therapistsIn(s, f).filter(
    (t) => f.program === "all" || t.programs.includes(f.program),
  );
  const areas = AREAS.filter((a) => f.region === "all" || a === f.region);
  const rows = DISCIPLINES.filter((d) => list.some((t) => t.discipline === d)).map(
    (discipline) => ({
      discipline,
      cells: areas.map((area) => {
        const team = list.filter((t) => t.discipline === discipline && t.area === area);
        return { area, team: team.length, n: team.reduce((n, t) => n + placesFree(t), 0) };
      }),
    }),
  );
  return {
    list,
    areas,
    rows,
    total: rows.reduce((n, r) => n + r.cells.reduce((m, c) => m + c.n, 0), 0),
  };
}

/* Referrals over the last 30 days, the same window as the Referrals inbox. */
export type FunnelStage = "received" | "accepted" | "matched" | "visited";
export const FUNNEL: { stage: FunnelStage; label: string }[] = [
  { stage: "received", label: "Received" },
  { stage: "accepted", label: "Accepted" },
  { stage: "matched", label: "Matched" },
  { stage: "visited", label: "First visit" },
];
export type FunnelRow = {
  id: string;
  patient: string;
  program: Program;
  discipline: Discipline;
  area: Area;
  therapistId?: string;
  receivedD: number;
  stage: FunnelStage;
  /** Where it is now, in words. */
  now: string;
  firstVisitD?: number;
  href?: string;
};
export const FUNNEL_DAYS = 30;

const STAGE_WORDS: Record<Referral["stage"], string> = {
  "needs-review": "Needs review",
  "needs-info": "Needs info",
  ready: "Ready to match",
  waitlisted: "Waitlisted",
  declined: "Declined",
  matched: "Matched",
};

function liveRow(s: FlowState, r: Referral): FunnelRow {
  const visit = r.offer?.visitId ? s.visits.find((v) => v.id === r.offer?.visitId) : undefined;
  const visited = r.stage === "matched" && visit?.status === "done";
  return {
    id: r.id,
    patient: `${r.first} ${r.last}`,
    program: r.program,
    discipline: r.services[0]?.discipline ?? "OT",
    area: regionOfSuburb(r.suburb),
    therapistId: r.offer?.therapistId,
    receivedD: r.receivedD,
    stage: visited
      ? "visited"
      : r.stage === "matched"
        ? "matched"
        : r.stage === "ready"
          ? "accepted"
          : "received",
    now: visited
      ? "First visit done"
      : r.offer?.status === "waiting"
        ? "Offer waiting"
        : STAGE_WORDS[r.stage],
    firstVisitD: visited ? visit?.d : undefined,
    href:
      r.stage === "matched" || r.stage === "ready"
        ? `/care/intake?who=${r.id}`
        : `/care/intake?who=${r.id}`,
  };
}

const fitsReferral = (r: FunnelRow, f: Filters) =>
  (f.region === "all" || r.area === f.region) &&
  (f.therapy === "all" || r.discipline === f.therapy) &&
  fitsProgram(r.program, f) &&
  (f.therapist === "all" || r.therapistId === f.therapist);

export function funnelRows(s: FlowState, f: Filters): FunnelRow[] {
  const past = s.pastReferrals.map((r): FunnelRow => ({
    ...r,
    stage: r.firstVisitD !== undefined ? "visited" : "matched",
    now:
      r.firstVisitD !== undefined ? `First visit ${dayShort(r.firstVisitD)}` : "First visit booked",
  }));
  return [...s.referrals.map((r) => liveRow(s, r)), ...past]
    .filter((r) => r.receivedD >= -FUNNEL_DAYS && fitsReferral(r, f))
    .sort((a, b) => b.receivedD - a.receivedD);
}
const rank = (stage: FunnelStage) => FUNNEL.findIndex((x) => x.stage === stage);
/** Referrals that got at least as far as a stage. */
export const reached = (rows: FunnelRow[], stage: FunnelStage) =>
  rows.filter((r) => rank(r.stage) >= rank(stage));

/** Referrals waiting at one stage now, whenever they came in; "matched" means an offer is out. */
export const openReferrals = (s: FlowState, f: Filters, stage: string) =>
  s.referrals
    .filter((r) =>
      stage === "matched"
        ? r.offer?.status === "waiting" || r.offer?.status === "suggested"
        : r.stage === stage,
    )
    .map((r) => liveRow(s, r))
    .filter((row) => fitsReferral(row, f));

export function referralFunnel(s: FlowState, f: Filters) {
  const rows = funnelRows(s, f);
  const waits = rows.flatMap((r) =>
    r.firstVisitD === undefined ? [] : [businessDaysBetween(r.receivedD, r.firstVisitD)],
  );
  const at = (stage: string) => openReferrals(s, f, stage).length;
  return {
    steps: FUNNEL.map((x) => ({ ...x, n: reached(rows, x.stage).length })),
    daysToVisit: waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : null,
    review: at("needs-review"),
    info: at("needs-info"),
    toMatch: at("ready"),
    offers: at("matched"),
  };
}

/* Tasks. */
export function tasksIn(s: FlowState, f: Filters) {
  return s.tasks.filter((t) => {
    if (t.done || !fitsProgram(t.program, f)) return false;
    const narrowed = f.region !== "all" || f.therapy !== "all" || f.therapist !== "all";
    return !narrowed || byTherapist(s, t.therapistId, f);
  });
}
export type Bucket = "overdue" | "today" | "later";
export const bucketOf = (t: Task): Bucket =>
  t.dueD < 0 ? "overdue" : t.dueD === 0 ? "today" : "later";
export function taskCounts(s: FlowState, f: Filters) {
  const open = tasksIn(s, f);
  const n = (b: Bucket) => open.filter((t) => bucketOf(t) === b).length;
  return {
    open: open.length,
    overdue: n("overdue"),
    today: n("today"),
    later: n("later"),
    noOwner: open.filter((t) => !t.owner).length,
  };
}

/* What needs attention. */
export type NeedId =
  | "incidents"
  | "unwell"
  | "not-started"
  | "texts"
  | "expired"
  | "notes"
  | "reports"
  | "leave"
  | "documents"
  | "offers";
export type NeedItem = { id: string; title: string; sub: string; href: string };
export type Need = {
  id: NeedId;
  label: string;
  group: "act" | "late" | "waiting";
  /** The screen that works this queue. */
  href: string;
  items: NeedItem[];
};

/** Whether the person may open a page. */
export type Opens = (href: string) => boolean;
const opensAll: Opens = () => true;

/** Visits an unwell therapist still has today: each needs cover, a move or a cancellation. */
export const visitsToCover = (s: FlowState, therapistId: string) =>
  s.visits.filter((v) => v.d === 0 && v.therapistId === therapistId && v.status === "booked");

/** Minutes after the start time before a visit counts as not started. */
const START_GRACE = 10;
export const notStarted = (s: FlowState, v: Visit) => {
  if (v.d !== 0 || v.status !== "booked" || v.startedMin !== undefined) return false;
  const t = therapistOf(s, v.therapistId);
  return v.start + START_GRACE <= nowMin() && !(t && isUnwell(s, t));
};

/** The queues this person works: a queue shows only when their role opens the screen behind it. */
export function needs(s: FlowState, f: Filters, opens: Opens = opensAll): Need[] {
  const team = therapistsIn(s, f);
  const name = (id: string) => therapistOf(s, id)?.name ?? "";
  const mine = (id: string | undefined, program?: Program) =>
    byTherapist(s, id, f) && fitsProgram(program, f);
  // Registration, leave and unwell belong to a person, so the program filter doesn't narrow them.
  const unwell = team.filter((t) => isUnwell(s, t) && visitsToCover(s, t.id).length > 0);
  const toCover = unwell.reduce((n, t) => n + visitsToCover(s, t.id).length, 0);
  const reports = s.clinical.filter((l) => byTherapist(s, l.therapistId, f));
  const start = s.visits.filter((v) => notStarted(s, v) && mine(v.therapistId, v.program));

  const list: Need[] = [
    {
      id: "incidents",
      label: "Incidents to review",
      group: "act",
      href: "/care/oversight",
      items: openIncidents(s)
        .filter((i) => mine(i.therapistId, i.program))
        .map((i) => ({ id: i.id, title: i.patient, sub: i.title, href: "/care/oversight" })),
    },
    {
      id: "unwell",
      label: `Therapist unwell · ${toCover} visit${toCover === 1 ? "" : "s"}`,
      group: "act",
      href: listHref({ ...NO_FILTERS, therapist: unwell[0]?.id ?? "all" }, { show: "cover" }),
      items: unwell.map((t) => ({
        id: t.id,
        title: t.name,
        sub: `${visitsToCover(s, t.id).length} visits today need cover or a new time`,
        href: listHref({ ...NO_FILTERS, therapist: t.id }, { show: "cover" }),
      })),
    },
    {
      id: "not-started",
      label: "Visit not started",
      group: "act",
      href: listHref(f, { show: "not-started" }),
      items: start.map((v) => ({
        id: v.id,
        title: v.patient,
        sub: `Due ${clock(v.start)} · ${name(v.therapistId)}`,
        href: listHref(f, { show: "not-started" }),
      })),
    },
    {
      id: "texts",
      label: "Failed texts",
      group: "act",
      href: "/care/operations/failed-texts",
      items: openTexts(s)
        .filter((t) => {
          const visit = s.visits.find((v) => v.patient === t.patient);
          const narrowed = f.region !== "all" || f.therapy !== "all" || f.therapist !== "all";
          return fitsProgram(t.program, f) && (!narrowed || byTherapist(s, visit?.therapistId, f));
        })
        .map((t) => ({
          id: t.id,
          title: t.patient,
          sub: `${t.message} · to ${t.to.name}`,
          href: `/care/operations/failed-texts?id=${t.id}`,
        })),
    },
    {
      id: "expired",
      label: "Checks expired",
      group: "act",
      href: "/care/hr?tab=checks",
      items: team
        .map((t) => ({ t, checks: t.checks.filter((c) => checkLook(c) === "expired") }))
        .filter((x) => x.checks.length > 0)
        .map(({ t, checks }) => ({
          id: t.id,
          title: t.name,
          sub: checks.map((c) => CHECK_SHORT[c.kind]).join(", "),
          href: `/care/therapists/${t.id}`,
        })),
    },
    {
      id: "notes",
      label: "Notes late",
      group: "late",
      href: "/care/operations/close-off",
      items: s.closeOff
        .filter((c) => daysLate(c.bdAgo) > 0 && byTherapist(s, c.therapistId, f))
        .map((c) => ({
          id: c.id,
          title: c.patient,
          sub: `${name(c.therapistId)} · ${daysLate(c.bdAgo)} business day${daysLate(c.bdAgo) === 1 ? "" : "s"} late`,
          href: "/care/operations/close-off",
        })),
    },
    {
      id: "reports",
      label: "Reports overdue",
      group: "late",
      href: "/care/oversight",
      items: reports.flatMap((l) =>
        Array.from({ length: l.reports }, (_, i) => ({
          id: `${l.therapistId}-${i}`,
          title: l.items.filter((x) => x.kind === "report")[i]?.title ?? "Report not signed",
          sub: name(l.therapistId),
          href: "/care/oversight",
        })),
      ),
    },
    {
      id: "leave",
      label: "Leave waiting",
      group: "late",
      href: "/care/hr",
      items: s.leave
        .filter((l) => l.status === "pending" && byTherapist(s, l.therapistId, f))
        .map((l) => ({
          id: l.id,
          title: name(l.therapistId),
          sub: `${dayShort(l.fromD)} – ${dayShort(l.toD)}`,
          href: "/care/hr",
        })),
    },
    {
      id: "documents",
      label: "Documents to verify",
      group: "waiting",
      href: "/care/hr?tab=checks",
      items: team
        .filter((t) => waitingReview(t).length > 0)
        .map((t) => ({
          id: t.id,
          title: t.name,
          sub: waitingReview(t)
            .map((c) => CHECK_SHORT[c.kind])
            .join(", "),
          href: `/care/therapists/${t.id}`,
        })),
    },
    {
      id: "offers",
      label: "Offer waiting",
      group: "waiting",
      href: "/care/intake",
      items: s.referrals
        .filter(
          (r) =>
            (r.offer?.status === "waiting" || r.offer?.status === "suggested") &&
            mine(r.offer.therapistId, r.program),
        )
        .map((r) => ({
          id: r.id,
          title: `${r.first} ${r.last}`,
          sub: `Offered to ${name(r.offer?.therapistId ?? "")} · answer by ${dayShort(r.offer?.answerByD ?? 0)}`,
          href: `/care/intake?who=${r.id}`,
        })),
    },
  ];
  return (
    list
      // Unwell and not-started visits are worked from a Dashboard list, but they are scheduling work.
      .filter((n) => opens(n.href.startsWith("/admin/home/list") ? "/care/schedule" : n.href))
      .map((n) => ({
        ...n,
        items: n.items.map((i) => (opens(i.href) ? i : { ...i, href: n.href })),
      }))
  );
}

/** Where a row goes: its own screen, or the matching list when filters have narrowed the count. */
export function needHref(n: Need, f: Filters) {
  if (n.items.length === 1 && n.items[0]) return n.items[0].href;
  return isNarrowed(f) && !n.href.startsWith("/admin/home/list")
    ? listHref(f, { show: "need", id: n.id })
    : n.href;
}

/* The status line. */
export function todayStatus(s: FlowState, f: Filters, opens: Opens = opensAll) {
  const all = needs(s, f, opens);
  const items = (id: NeedId) => all.find((n) => n.id === id)?.items ?? [];
  const decide = new Set(
    openIncidents(s)
      .filter((i) => i.reportable === "unsure")
      .map((i) => i.id),
  );
  const incidents = items("incidents").filter((i) => decide.has(i.id));
  // A referral must have an owner within 1 business day.
  const noOwner =
    isNarrowed(f) || !opens("/care/intake")
      ? []
      : s.referrals
          .filter(
            (r) =>
              !r.owner &&
              (r.stage === "needs-review" || r.stage === "needs-info") &&
              businessDaysBetween(r.receivedD, 0) >= 1,
          )
          .map((r) => ({
            id: r.id,
            title: `${r.first} ${r.last}`,
            sub: `Referral with no owner · waiting ${businessDaysBetween(r.receivedD, 0)} business days`,
            href: `/care/intake?who=${r.id}`,
          }));
  const unwell = items("unwell");
  const late = items("not-started");
  const list = [...unwell, ...late, ...incidents, ...noOwner];
  const reasons = [
    unwell.length === 1
      ? `${unwell[0]?.title} is unwell`
      : unwell.length > 1
        ? `${unwell.length} therapists are unwell`
        : null,
    late.length ? `${late.length} visit${late.length === 1 ? " has" : "s have"} not started` : null,
    incidents.length
      ? `${incidents.length} incident${incidents.length === 1 ? " is" : "s are"} waiting for review`
      : null,
    noOwner.length
      ? `${noOwner.length} referral${noOwner.length === 1 ? " has" : "s have"} no owner`
      : null,
  ].filter((x): x is string => x !== null);
  const by = Math.min(Math.max(Math.ceil((nowMin() + 1) / 60), 9), 17);
  return {
    list,
    level:
      list.length === 0
        ? ("good" as const)
        : list.length <= 6
          ? ("mostly" as const)
          : ("behind" as const),
    by: `${by > 12 ? by - 12 : by} ${by >= 12 ? "pm" : "am"}`,
    reasons: reasons.join(", "),
  };
}

/* Search across the workflow, for the box in the header. */
export type Found = { id: string; label: string; sub: string; href: string };
export function searchFlow(s: FlowState, text: string, opens: Opens = opensAll): Found[] {
  const q = text.trim().toLowerCase();
  if (q.length < 2) return [];
  const has = (x: string) => x.toLowerCase().includes(q);
  return [
    ...s.patients
      .filter((p) => has(p.name))
      .map((p) => ({
        id: `p-${p.id}`,
        label: p.name,
        sub: `Patient · ${p.program} · ${p.suburb}`,
        href: `/care/records/${p.id}`,
      })),
    ...s.referrals
      .filter((r) => has(`${r.first} ${r.last}`) || has(r.id))
      .map((r) => ({
        id: `r-${r.id}`,
        label: `${r.first} ${r.last}`,
        sub: `Referral ${r.id} · ${STAGE_WORDS[r.stage]}`,
        href: `/care/intake?who=${r.id}`,
      })),
    ...s.therapists
      .filter((t) => has(t.name))
      .map((t) => ({
        id: `t-${t.id}`,
        label: t.name,
        sub: `Therapist · ${t.discipline} · Brisbane ${t.area}`,
        href: `/care/therapists/${t.id}`,
      })),
  ]
    .filter((x) => opens(x.href))
    .slice(0, 8);
}
