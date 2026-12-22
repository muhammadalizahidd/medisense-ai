import { builtInRoles } from "@/lib/permissions/catalogue";
import { SUPER_ADMIN_ROLE } from "@/lib/permissions/can";

const OPS_MANAGER = builtInRoles.find((r) => r.slug === "operations-manager")?.name ?? "Operations";

/*
 * The Daily operations report: every morning a review of yesterday (Brisbane time) across ten
 * areas of the care journey. Rules find the problems; AI only writes the short summary; people
 * decide what to do. These are the shared types and the pure parts, so the page and the tests use
 * the same definitions as the server.
 */

export const AREA_IDS = [
  "referrals",
  "patients",
  "capacity",
  "timesheets",
  "visits",
  "plans",
  "notes",
  "billing",
  "comms",
  "access",
] as const;
export type AreaId = (typeof AREA_IDS)[number];

export type AreaDef = {
  id: AreaId;
  /** Plain name people know. */
  name: string;
  /** One line: what this area looks at. */
  what: string;
  /** The team that usually acts on it. */
  team: string;
  /** The rule checks (operations audit templates) that cover it. */
  checks: string[];
};

export const AREAS: AreaDef[] = [
  {
    id: "referrals",
    name: "New referrals",
    what: "Referrals that came in, are stuck, or wait for a therapist or first visit.",
    team: "Intake team",
    checks: ["referrals-stalled", "waiting-therapist"],
  },
  {
    id: "patients",
    name: "Patients and safety",
    what: "New patients and safety concerns that still need a plan.",
    team: "Clinical lead",
    checks: ["safety"],
  },
  {
    id: "capacity",
    name: "Therapist workload",
    what: "Busy caseloads, availability gaps, and registration and checks about to expire.",
    team: "Scheduling team",
    checks: ["caseload", "availability", "credentials"],
  },
  {
    id: "timesheets",
    name: "Timesheets",
    what: "Timesheets not handed in or waiting for approval.",
    team: "Finance team",
    checks: ["timesheets"],
  },
  {
    id: "visits",
    name: "Visits",
    what: "What happened to each visit, and visits with no outcome recorded.",
    team: "Scheduling team",
    checks: ["outcome-missing"],
  },
  {
    id: "plans",
    name: "Assessments and care plans",
    what: "Assessments left open and care plans past their review date.",
    team: "Clinical lead",
    checks: ["assessments-open", "plan-reviews"],
  },
  {
    id: "notes",
    name: "Notes and follow-ups",
    what: "Session notes not signed, and patients with no next visit booked.",
    team: "Therapists",
    checks: ["unsigned-notes", "no-next-visit"],
  },
  {
    id: "billing",
    name: "Billing and funding",
    what: "Invoices past their due date.",
    team: "Finance team",
    checks: ["invoices-overdue"],
  },
  {
    id: "comms",
    name: "Tasks and automation",
    what: "Tasks past due, automation runs that failed and messages sent.",
    team: "Operations team",
    checks: ["tasks-overdue"],
  },
  {
    id: "access",
    name: "Record activity",
    what: "Changes people made in the records yesterday. Counted only, no rules yet.",
    team: "Audit reviewer",
    checks: [],
  },
];

export const areaOf = (check: string): AreaId =>
  AREAS.find((a) => a.checks.includes(check))?.id ?? "comms";

/** Checked: every rule ran. Partial: some did, or the area is only counted. */
export type Coverage = "checked" | "partial" | "not-checked" | "off";
export const coverageLabel: Record<Coverage, string> = {
  checked: "Checked",
  partial: "Partly checked",
  "not-checked": "Not checked",
  off: "Turned off",
};

export type Severity = "high" | "medium" | "low";
export const severityLabel: Record<Severity, string> = {
  high: "Urgent",
  medium: "Soon",
  low: "When you can",
};
const rank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

/** How a finding changed since the last report. */
export type Change = "new" | "still-open" | "worse" | "better" | "resolved" | "unverified";
export const changeLabel: Record<Change, string> = {
  new: "New today",
  "still-open": "Still open",
  worse: "Got worse",
  better: "Better, still open",
  resolved: "Fixed",
  unverified: "Couldn't recheck",
};

type Keyed = { key: string; check: string; severity: Severity };

/**
 * Compares today's findings with the last report's. A finding whose check didn't run today stays
 * as "couldn't recheck" instead of counting as fixed: a failed check proves nothing.
 */
export function compareFindings<T extends Keyed>(
  now: T[],
  before: T[],
  ranToday: ReadonlySet<string>,
): { open: (T & { change: Change; before: Severity | null })[]; fixed: T[] } {
  const prev = new Map(before.map((f) => [f.key, f]));
  const nowKeys = new Set(now.map((f) => f.key));
  const open = now.map((f) => {
    const p = prev.get(f.key);
    const change: Change = !p
      ? "new"
      : rank[f.severity] < rank[p.severity]
        ? "worse"
        : rank[f.severity] > rank[p.severity]
          ? "better"
          : "still-open";
    return { ...f, change, before: p?.severity ?? null };
  });
  const unverified = before
    .filter((f) => !nowKeys.has(f.key) && !ranToday.has(f.check))
    .map((f) => ({ ...f, change: "unverified" as const, before: f.severity }));
  const fixed = before.filter((f) => !nowKeys.has(f.key) && ranToday.has(f.check));
  return { open: [...open, ...unverified], fixed };
}

/** "21:00" → "9:00 pm". */
export function timeLabel(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const hour = (((h ?? 0) + 11) % 12) + 1;
  return `${hour}:${String(m ?? 0).padStart(2, "0")} ${(h ?? 0) < 12 ? "am" : "pm"}`;
}

/** Every whole hour of the day, the times the daily report can be set to run. */
export const RUN_TIMES = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

/** Whether the scheduled report is due: on or after the chosen hour, Brisbane time. */
export function reportDue(runTime: string, brisbaneHour: number) {
  return brisbaneHour >= Number(runTime.split(":")[0] ?? 6);
}

/** Days to act, by how urgent a finding is, unless someone set a due date. */
export const DEFAULT_DUE_DAYS: Record<Severity, number> = { high: 1, medium: 3, low: 7 };

/** Every number the summary may quote must come from the facts it was given. */
export function numbersAllowed(text: string, facts: unknown) {
  const allowed = new Set((JSON.stringify(facts).match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
  return (text.match(/\d+(?:\.\d+)?/g) ?? []).every((n) => allowed.has(Number(n)));
}

/* ------------------------------------------------------------------ DTOs */

/** Where a visit happened, in the words staff use. */
export const PLACES = [
  "Home",
  "School",
  "Telehealth",
  "Daycare",
  "Day program",
  "Community",
] as const;
export type Place = (typeof PLACES)[number];
export const placeLabel: Record<Place, string> = {
  Home: "Home visit",
  School: "School visit",
  Telehealth: "Telehealth",
  Daycare: "Daycare visit",
  "Day program": "Day program visit",
  Community: "Community visit",
};

/** A telehealth visit is telehealth wherever the service usually happens; otherwise the site wins. */
export function placeOf(
  modality: string | null | undefined,
  site?: string | null,
  usual?: string | null,
): Place {
  if (modality === "Telehealth") return "Telehealth";
  const where = (site ?? usual ?? "Home").toLowerCase();
  if (where.startsWith("school")) return "School";
  if (where.startsWith("daycare")) return "Daycare";
  if (where.startsWith("day program")) return "Day program";
  if (where.startsWith("other") || where.startsWith("community")) return "Community";
  return "Home";
}

/** "Occupational Therapy · Home visit": the two things people want to know about any visit. */
export const visitKind = (therapy: string, place: Place) => `${therapy} · ${placeLabel[place]}`;

export type TherapyRow = {
  therapy: string;
  planned: number;
  completed: number;
  cancelled: number;
  missed: number;
  /** Visits by place. Missing on reports made before places were counted. */
  places?: Partial<Record<Place, number>>;
};

export type PlaceRow = {
  place: Place;
  planned: number;
  completed: number;
  therapies: { therapy: string; count: number }[];
};

/** One visit on the day, so people can see exactly which visits happened and where. */
export type VisitLine = {
  id: string;
  ref: string;
  start: string;
  patient: string;
  patientId: string;
  therapist: string;
  therapy: string;
  place: Place;
  status: "done" | "cancelled" | "did-not-attend" | "booked";
};

export const visitStatusLabel: Record<VisitLine["status"], string> = {
  done: "Done",
  cancelled: "Cancelled",
  "did-not-attend": "Did not attend",
  booked: "Booked",
};

export type Activity = {
  visits: {
    planned: number;
    completed: number;
    cancelled: number;
    lateCancelled: number;
    missed: number;
    telehealth: number;
    inPerson: number;
    therapists: number;
    patients: number;
  };
  therapies: TherapyRow[];
  /** Missing on reports made before places were counted. */
  places?: PlaceRow[];
  /** Every visit on the day. Missing on reports made before visits were listed. */
  visitList?: VisitLine[];
  referrals: { received: number; accepted: number };
  notesSigned: number;
  newPatients: number;
  tasks: { created: number; completed: number };
  invoicesIssued: number;
  timesheetsSubmitted: number;
  automation: { runs: number; failed: number };
  messagesSent: number;
  recordChanges: number;
};

export type ReportFinding = {
  key: string;
  check: string;
  checkName: string;
  area: AreaId;
  subject: string;
  detail: string;
  href: string;
  severity: Severity;
  before: Severity | null;
  change: Change;
  since: string | null;
  owner: string;
  due: string;
  /** What staff did about it (shared by every report the finding appears in). */
  action: FindingActionDto | null;
};

export type FindingActionDto = {
  state: "open" | "acknowledged" | "override";
  owner: string | null;
  due: string | null;
  overrideReason: string | null;
  task: { id: string; ref: string } | null;
  notes: { text: string; by: string; at: string }[];
  history: { action: string; by: string; at: string }[];
};

export type AreaResult = {
  id: AreaId;
  coverage: Coverage;
  /** Records the area's rules looked at, when known (findings plus records that passed). */
  open: number;
  fresh: number;
  fixed: number;
  urgent: number;
  checks: { id: string; name: string; ran: boolean; count: number }[];
  note: string;
};

export type Narrative = {
  status: "ready" | "checked-out" | "off" | "failed";
  headline: string;
  points: string[];
  actions: { text: string; team: string; keys: string[] }[];
  at: string;
};

export type DailyReportSummary = {
  id: string;
  day: string;
  dayLabel: string;
  revision: number;
  status: "complete" | "partial" | "failed";
  trigger: "schedule" | "manual";
  byName: string;
  generatedAt: string;
  counts: { open: number; fresh: number; fixed: number; urgent: number; worse: number };
  coverage: { checked: number; total: number };
  visitsCompleted: number;
};

export type DailyReport = DailyReportSummary & {
  cutoff: string;
  window: { from: string; to: string };
  comparison: { id: string; day: string; dayLabel: string; older: boolean } | null;
  activity: Activity;
  areas: AreaResult[];
  findings: ReportFinding[];
  fixed: ReportFinding[];
  narrative: Narrative;
  runId: string;
};

export type DailySettings = {
  runTime: string;
  recipients: string[];
  areas: Record<AreaId, boolean>;
  dueDays: Record<Severity, number>;
  version: number;
  updatedBy: string | null;
  updatedAt: string | null;
};

export const DEFAULT_SETTINGS: DailySettings = {
  runTime: "06:00",
  recipients: [SUPER_ADMIN_ROLE, OPS_MANAGER],
  areas: Object.fromEntries(AREA_IDS.map((a) => [a, true])) as Record<AreaId, boolean>,
  dueDays: DEFAULT_DUE_DAYS,
  version: 0,
  updatedBy: null,
  updatedAt: null,
};
