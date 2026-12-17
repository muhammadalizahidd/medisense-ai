import type { AssessRow } from "./assess";
import type { MyPatientRow } from "./my-patients";
import { programOf, type Program } from "./program";
import type { ReportRow } from "./progress";
import type { SessionRow } from "./sessions";
import type { PlanRow } from "./tplan";

/*
 * The therapist's Clinical list: one row per piece of clinical work, built from the lists each
 * module already serves (sessions, assessments, plans, reports). Nothing here decides what may
 * be signed: the server still refuses. This file only works out the next step, what is late and
 * what blocks signing, so the cards, tabs, filters and saved views all count the same rows.
 */

export const workTypes = [
  "assessment",
  "session",
  "plan",
  "review",
  "discharge",
  "report",
] as const;
export type WorkType = (typeof workTypes)[number];

export const workLabel: Record<WorkType, string> = {
  assessment: "Assessment",
  session: "Session",
  plan: "Plan & goals",
  review: "Review",
  discharge: "Discharge",
  report: "Report",
};
export const workPlural: Record<WorkType, string> = {
  assessment: "Assessments",
  session: "Sessions",
  plan: "Plans & goals",
  review: "Reviews",
  discharge: "Discharges",
  report: "Reports",
};

export const statusIds = [
  "booked",
  "in-progress",
  "note",
  "sign",
  "blocked",
  "late",
  "signed",
] as const;
export type StatusId = (typeof statusIds)[number];
export const statusLabel: Record<StatusId, string> = {
  booked: "Booked",
  "in-progress": "In progress",
  note: "Note to write",
  sign: "To sign",
  blocked: "Can't sign yet",
  late: "Late",
  signed: "Signed",
};

/** Green done, amber current, red blocked or overdue, grey not started. */
export type Step = "done" | "current" | "late" | "todo";
export type Tone = "over" | "watch" | "plain";

export type WorkItem = {
  id: string;
  type: WorkType;
  patientId: string;
  patient: string;
  mrn: string;
  suburb: string;
  detail: string;
  program: Program;
  therapy: string;
  therapist: string;
  /** Only the therapist's own therapy can be edited and signed. */
  mine: boolean;
  setting: string | null;
  place: string;
  visitAt: string | null;
  dueAt: string | null;
  dueText: string;
  dueNote: string;
  dueTone: Tone;
  steps: Step[];
  stage: string;
  stageNote: string;
  action: { label: string; href: string; quiet?: boolean } | null;
  statuses: StatusId[];
  blocker: { text: string; href: string } | null;
  waiting: boolean;
  /** For sorting: late first, then today, then by due date. */
  rank: number;
};

/** What the server sends for other therapists working with the same patients. */
export type TeamVisit = {
  id: string;
  clientId: string;
  participant: string;
  mrn: string;
  suburb: string;
  funding: string;
  dateOfBirth: string | null;
  therapist: string;
  discipline: string;
  purpose: string;
  mode: string;
  start: string;
  stage: "booked" | "note" | "signed";
};
export type ClinicalTeamDto = { rows: TeamVisit[] };

/* ------------------------------------------------------------------ Brisbane time */

const OFFSET = 10 * 3_600_000;
const DAY = 86_400_000;
const TZ = "Australia/Brisbane";
const dayKey = (ms: number) => Math.floor((ms + OFFSET) / DAY);
const weekdayNum = (ms: number) => new Date(ms + OFFSET).getUTCDay();
export const isoDay = (ms: number) => new Date(ms + OFFSET).toISOString().slice(0, 10);
const fmt = (ms: number | string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(ms));
export const shortDay = (ms: number | string) =>
  fmt(ms, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
const clock = (ms: number | string) =>
  fmt(ms, { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ").toLowerCase();

/** The end of the nth business day after `from`, so a Friday visit's note is due on Tuesday. */
export function addBusinessDays(from: number, n: number) {
  let t = from;
  let left = n;
  while (left > 0) {
    t += DAY;
    const w = weekdayNum(t);
    if (w !== 0 && w !== 6) left -= 1;
  }
  return t;
}

export function businessDaysLate(due: number, now: number) {
  let t = due;
  let n = 0;
  while (dayKey(t) < dayKey(now)) {
    t += DAY;
    const w = weekdayNum(t);
    if (w !== 0 && w !== 6) n += 1;
  }
  return n;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The due column: how late, due today, or the date; the word says what is due. */
function due(
  dueMs: number | null,
  now: number,
  what: string,
  business = false,
): Pick<WorkItem, "dueAt" | "dueText" | "dueNote" | "dueTone"> {
  if (dueMs === null) return { dueAt: null, dueText: "—", dueNote: "", dueTone: "plain" };
  const dueAt = new Date(dueMs).toISOString();
  const diff = dayKey(now) - dayKey(dueMs);
  if (diff > 0) {
    const n = business ? Math.max(1, businessDaysLate(dueMs, now)) : diff;
    return {
      dueAt,
      dueText: shortDay(dueMs),
      dueNote: `${what} ${plural(n, business ? "business day" : "day")} late`,
      dueTone: "over",
    };
  }
  if (diff === 0) return { dueAt, dueText: "Today", dueNote: `${what} due`, dueTone: "watch" };
  return { dueAt, dueText: shortDay(dueMs), dueNote: `${what} due`, dueTone: "plain" };
}

/* ------------------------------------------------------------------ helpers */

const THERAPY_SHORT: Record<string, string> = {
  "Occupational Therapy": "OT",
  "Speech Pathology": "Speech",
  Physiotherapy: "Physio",
  "Exercise Physiology": "Exercise Phys",
  "Trauma Therapy": "Trauma",
};
export const therapyShort = (d: string) => THERAPY_SHORT[d] ?? d;

export function settingKind(raw: string): string {
  const l = raw.toLowerCase();
  if (l.includes("tele")) return "Telehealth";
  if (l.includes("school")) return "School";
  if (l.includes("daycare")) return "Daycare";
  if (l.includes("day program")) return "Day Program";
  if (l.includes("community") || l === "other") return "Community";
  return "Home";
}

const isAssessmentVisit = (p: string) =>
  p === "Initial Assessment" || p === "Assessment Continuation";
const isReviewVisit = (p: string) => p === "Review" || p === "Reassessment";

const rankOf = (tone: Tone, dueMs: number | null, waiting: boolean) =>
  waiting ? 4e15 : (tone === "over" ? 0 : tone === "watch" ? 1e14 : 2e14) + (dueMs ?? 1e14 - 1);

type Lookup = {
  patients: Map<string, MyPatientRow>;
  now: number;
  therapy: string;
  /** Assessment and review visits by patient, for the Visit column and "is it booked". */
  visits: Map<string, SessionRow[]>;
};

function who(l: Lookup, mrn: string, raw: string | undefined) {
  const p = l.patients.get(mrn);
  return {
    patientId: p?.id ?? "",
    suburb: p?.suburb ?? "",
    program: p?.program ?? programOf(raw),
  };
}

const href = {
  session: (id: string) => `/therapist/sessions/${id}`,
  assessment: (id: string) => `/therapist/assessments/${id}`,
  plan: (id: string) => `/therapist/plans/${id}`,
  report: (id: string) => `/therapist/progress/reports/${id}`,
};

function nextVisit(l: Lookup, mrn: string, test: (p: string) => boolean) {
  const list = (l.visits.get(mrn) ?? []).filter((v) => test(v.purpose));
  const ahead = list
    .filter((v) => new Date(v.start).getTime() >= l.now - 12 * 3_600_000 && !gone(v))
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  return ahead ?? list.sort((a, b) => b.start.localeCompare(a.start))[0] ?? null;
}
const gone = (v: SessionRow) => v.attendance === "Cancelled" || v.attendance === "No Show";

function sessionLabel(r: SessionRow) {
  if (r.series) return `Session ${r.series.index} of ${r.series.total}`;
  if (r.purpose === "Care Coordination") return "Coordination";
  return "Visit";
}

/* ------------------------------------------------------------------ the builders */

function fromSession(r: SessionRow, l: Lookup): WorkItem | null {
  if (r.attendance === "Cancelled" || r.attendance === "No Show" || r.attendance === "Safety Stop")
    return null;
  if (isAssessmentVisit(r.purpose) || isReviewVisit(r.purpose)) return null;
  const startMs = new Date(r.start).getTime();
  const endMs = new Date(r.end).getTime();
  const sameDay = dayKey(startMs) === dayKey(l.now);
  const open = href.session(r.id);
  const base = {
    id: `session:${r.id}`,
    type: "session" as const,
    ...who(l, r.participantId, r.program),
    program: r.group,
    patient: r.participant,
    mrn: r.participantId,
    detail: `${sessionLabel(r)} · ${therapyShort(r.discipline)}`,
    therapy: r.discipline,
    therapist: r.therapist,
    mine: r.canEdit,
    setting: settingKind(r.mode),
    place: r.place,
    visitAt: r.start,
    blocker: null as WorkItem["blocker"],
    waiting: false,
  };
  const make = (
    p: Partial<WorkItem> & Pick<WorkItem, "steps" | "stage" | "stageNote" | "statuses">,
    d: Pick<WorkItem, "dueAt" | "dueText" | "dueNote" | "dueTone">,
    dueMs: number | null,
  ): WorkItem => ({
    ...base,
    action: null,
    ...d,
    ...p,
    rank: rankOf(d.dueTone, dueMs, p.waiting ?? false),
  });
  const upcoming = r.attendance === "Scheduled" || r.attendance === "Confirmed";
  if (upcoming) {
    const late = endMs < l.now;
    const d = late
      ? due(endMs, l.now, "visit")
      : sameDay
        ? { dueAt: r.start, dueText: "Today", dueNote: clock(r.start), dueTone: "watch" as const }
        : {
            dueAt: r.start,
            dueText: shortDay(r.start),
            dueNote: clock(r.start),
            dueTone: "plain" as const,
          };
    return make(
      {
        steps: ["todo", "todo", "todo", "todo"],
        stage: late ? "To close off" : sameDay ? `Today ${clock(r.start)}` : "Booked",
        stageNote: late
          ? "attendance not recorded"
          : r.attendance === "Confirmed"
            ? "patient confirmed"
            : "consent to confirm",
        statuses: late ? ["booked", "late"] : ["booked"],
        action: {
          label: late ? "Close off" : sameDay ? "Start visit" : "Prepare",
          href: open,
          quiet: !sameDay,
        },
      },
      d,
      startMs,
    );
  }
  if (r.attendance === "In Progress" || r.attendance === "Arrived") {
    const late = endMs < l.now;
    return make(
      {
        steps: ["done", late ? "late" : "current", "todo", "todo"],
        stage: "In progress",
        stageNote: late ? "visit not ended" : "visit under way",
        statuses: late ? ["in-progress", "late"] : ["in-progress"],
        action: { label: "Continue", href: open },
      },
      due(endMs, l.now, "visit"),
      endMs,
    );
  }
  // The visit happened: what is left is results, the note and the signature.
  const noteDue = addBusinessDays(endMs, 2);
  const noResults = Boolean(r.goals && r.goals.total > 0 && r.goals.done === 0);
  if (r.record === "Signed" || r.record === "Amended") {
    if (l.now - endMs > 7 * DAY) return null;
    return make(
      {
        steps: ["done", "done", "done", "done"],
        stage: "Signed",
        stageNote: "note locked",
        statuses: ["signed"],
        action: { label: "Open", href: open, quiet: true },
      },
      { dueAt: null, dueText: shortDay(r.start), dueNote: "visit", dueTone: "plain" },
      null,
    );
  }
  const d = due(noteDue, l.now, "note", true);
  const late = d.dueTone === "over";
  const lateTag: StatusId[] = late ? ["late"] : [];
  if (r.record === "Not Started" && noResults)
    return make(
      {
        steps: ["done", "done", late ? "late" : "current", "todo"],
        stage: "Results to record",
        stageNote: "then note",
        statuses: ["in-progress", ...lateTag],
        action: { label: "Record", href: open },
      },
      d,
      noteDue,
    );
  if (r.record === "Not Started")
    return make(
      {
        steps: ["done", "done", "done", late ? "late" : "current"],
        stage: "Write note",
        stageNote: "results recorded",
        statuses: ["note", ...lateTag],
        action: { label: "Write note", href: open },
      },
      d,
      noteDue,
    );
  if (noResults)
    return make(
      {
        steps: ["done", "done", "late", "todo"],
        stage: "Can't sign yet",
        stageNote: "goal results not recorded",
        statuses: ["blocked", ...lateTag],
        blocker: { text: "Goal results not recorded", href: open },
        action: { label: "Record", href: open },
      },
      d,
      noteDue,
    );
  return make(
    {
      steps: ["done", "done", "done", late ? "late" : "current"],
      stage: "Note to sign",
      stageNote: "draft ready",
      statuses: ["sign", ...lateTag],
      action: { label: "Review & sign", href: open },
    },
    d,
    noteDue,
  );
}

const assessmentLabel = (purpose: string) =>
  purpose === "Initial" || !purpose ? "Initial assessment" : `${purpose} assessment`;

function fromAssessment(r: AssessRow, l: Lookup): WorkItem | null {
  if (r.status === "Cancelled") return null;
  const open = href.assessment(r.id);
  const visit = nextVisit(l, r.participantId, isAssessmentVisit);
  const dueMs = r.due ? new Date(r.due).getTime() : null;
  const signed = r.status === "Finalised" || r.status === "Amended";
  const mine = true;
  const base = {
    id: `assessment:${r.id}`,
    type: "assessment" as const,
    ...who(l, r.participantId, r.program),
    patient: r.participant,
    mrn: r.participantId,
    detail: `${assessmentLabel(r.purpose)} · ${therapyShort(r.discipline)}`,
    therapy: r.discipline,
    therapist: r.clinician,
    mine,
    setting: settingKind(r.mode),
    place: r.place,
    visitAt: visit?.start ?? null,
    blocker: null as WorkItem["blocker"],
    waiting: false,
  };
  if (signed) {
    const at = r.signedAt ? new Date(r.signedAt).getTime() : 0;
    if (!at || l.now - at > 7 * DAY) return null;
    return {
      ...base,
      steps: ["done", "done", "done", "done"],
      stage: "Signed",
      stageNote: "report locked",
      action: { label: "Open", href: open, quiet: true },
      statuses: ["signed"],
      dueAt: null,
      dueText: shortDay(at),
      dueNote: "signed",
      dueTone: "plain",
      rank: 5e15,
    };
  }
  const d = due(dueMs, l.now, r.status === "Pending Signature" ? "report" : "note", true);
  const late = d.dueTone === "over";
  const lateTag: StatusId[] = late ? ["late"] : [];
  const unsafe = r.risk === "Unknown" || r.risk === "Concern";
  const riskText = r.risk === "Unknown" ? "Safety screen not complete" : "Safety concern open";
  const item = (
    p: Pick<WorkItem, "steps" | "stage" | "stageNote" | "statuses" | "action"> & Partial<WorkItem>,
  ): WorkItem => ({ ...base, ...d, ...p, rank: rankOf(d.dueTone, dueMs, p.waiting ?? false) });
  if (r.status === "Requested" || r.status === "Ready") {
    const today = visit ? dayKey(new Date(visit.start).getTime()) === dayKey(l.now) : false;
    return item({
      steps: ["todo", "todo", "todo", "todo"],
      stage: visit ? "Booked" : "Not booked",
      stageNote: r.status === "Ready" ? "ready to begin" : "consent to confirm",
      statuses: ["booked", ...lateTag],
      action: { label: today ? "Start visit" : "Prepare", href: open, quiet: !today },
    });
  }
  if (r.status === "In Progress" || r.status === "Paused") {
    return item({
      steps: ["done", late ? "late" : "current", "todo", "todo"],
      stage: r.status === "Paused" ? "Paused" : `Capturing · ${r.progress}%`,
      stageNote: "note not drafted",
      statuses: ["in-progress", ...lateTag],
      action: { label: r.status === "Paused" ? "Resume" : "Continue", href: open },
    });
  }
  if (r.status === "Pending Review") {
    return item({
      steps: ["done", "done", late ? "late" : "current", "todo"],
      stage: "Report drafted",
      stageNote: "waiting for review",
      statuses: ["sign", ...lateTag],
      action: { label: "Review", href: open },
    });
  }
  // Pending Signature: the report is written, and only a safety gap can stop the signature.
  return item({
    steps: ["done", "done", "done", unsafe || late ? "late" : "current"],
    stage: unsafe ? "Can't sign yet" : "Report to sign",
    stageNote: unsafe ? riskText.toLowerCase() : "draft ready · all items done",
    statuses: unsafe ? ["blocked", ...lateTag] : ["sign", ...lateTag],
    blocker: unsafe ? { text: riskText, href: open } : null,
    action: { label: unsafe ? "Open" : "Review & sign", href: open },
  });
}

const openPlan = ["Not Started", "Draft", "Pending Review", "Ready for Approval"];

function fromPlan(r: PlanRow, l: Lookup, assessments: AssessRow[]): WorkItem[] {
  if (!r.id) return [];
  const open = href.plan(r.id);
  const items: WorkItem[] = [];
  const common = {
    patient: r.participant,
    mrn: r.participantId,
    ...who(l, r.participantId, undefined),
    therapy: r.discipline,
    therapist: r.clinician,
    mine: true,
    setting: null,
    place: "",
    visitAt: null,
    blocker: null as WorkItem["blocker"],
  };
  if (openPlan.includes(r.state)) {
    const unsigned = assessments.some(
      (a) =>
        a.participantId === r.participantId &&
        a.needId === r.needId &&
        a.status !== "Finalised" &&
        a.status !== "Amended" &&
        a.status !== "Cancelled",
    );
    const waiting = r.state === "Not Started" && unsigned;
    const d = waiting
      ? {
          dueAt: null,
          dueText: "—",
          dueNote: "3 business days after sign",
          dueTone: "plain" as const,
        }
      : { dueAt: null, dueText: "—", dueNote: "", dueTone: "plain" as const };
    const steps: Step[] =
      r.state === "Not Started"
        ? ["todo", "todo", "todo", "todo"]
        : r.state === "Draft"
          ? ["done", "current", "todo", "todo"]
          : r.state === "Pending Review"
            ? ["done", "done", "current", "todo"]
            : ["done", "done", "done", "current"];
    const goalsLine = `${plural(r.goals, "goal")} drafted`;
    items.push({
      ...common,
      id: `plan:${r.id}`,
      type: "plan",
      detail: `Treatment plan · ${therapyShort(r.discipline)}`,
      steps,
      stage: waiting
        ? "Waiting"
        : r.state === "Not Started"
          ? "Plan to start"
          : r.state === "Draft"
            ? "Drafting plan"
            : r.state === "Pending Review"
              ? "Plan in review"
              : "Plan to sign",
      stageNote: waiting ? "starts when assessment is signed" : goalsLine,
      statuses: waiting
        ? ["in-progress"]
        : r.state === "Ready for Approval" || r.state === "Pending Review"
          ? ["sign"]
          : ["in-progress"],
      waiting,
      action: waiting
        ? null
        : {
            label:
              r.state === "Ready for Approval"
                ? "Review & sign"
                : r.state === "Not Started"
                  ? "Start plan"
                  : r.state === "Pending Review"
                    ? "Review"
                    : "Continue",
            href: open,
          },
      ...d,
      rank: rankOf("plain", null, waiting),
    });
  }
  const reviewMs = r.reviewDate ? new Date(r.reviewDate).getTime() : null;
  if (
    (r.state === "Active" || r.state === "Under Review") &&
    reviewMs !== null &&
    reviewMs < l.now + 14 * DAY
  ) {
    const visit = nextVisit(l, r.participantId, isReviewVisit);
    const booked = Boolean(
      visit && !gone(visit) && new Date(visit.start).getTime() >= l.now - 12 * 3_600_000,
    );
    const d = due(reviewMs, l.now, "review", true);
    const late = d.dueTone === "over";
    const today =
      booked && visit ? dayKey(new Date(visit.start).getTime()) === dayKey(l.now) : false;
    items.push({
      ...common,
      ...d,
      id: `review:${r.id}`,
      type: "review",
      waiting: false,
      detail: `Plan review · ${therapyShort(r.discipline)}`,
      visitAt: booked && visit ? visit.start : null,
      setting: booked && visit ? settingKind(visit.mode) : null,
      place: booked && visit ? visit.place : "",
      steps: ["done", "done", late ? "late" : booked ? "current" : "todo", "todo"],
      stage: late && !booked ? "Review overdue" : booked ? "Review booked" : "Review due",
      stageNote: booked
        ? `${r.achieved} of ${r.goals} goals achieved`
        : `${r.achieved} of ${r.goals} goals achieved · not booked`,
      statuses: [booked ? "booked" : "in-progress", ...(late ? (["late"] as StatusId[]) : [])],
      action: booked
        ? { label: today ? "Start visit" : "Prepare", href: open, quiet: !today }
        : { label: "Book review", href: open },
      rank: rankOf(d.dueTone, reviewMs, false),
    });
  }
  return items;
}

function fromReport(r: ReportRow, l: Lookup): WorkItem | null {
  if (r.status === "Signed" || r.status === "Released" || r.status === "Superseded") return null;
  if (r.status === "Withdrawn") return null;
  const open = href.report(r.id);
  const dueMs = r.dueAt ? new Date(r.dueAt).getTime() : null;
  const discharge = r.type === "Discharge summary";
  const d = due(dueMs, l.now, discharge ? "discharge" : "report", true);
  const late = d.dueTone === "over";
  const lateTag: StatusId[] = late ? ["late"] : [];
  const gaps = r.gaps > 0 && (r.status === "Draft" || r.status === "Changes Requested");
  const common = {
    id: `report:${r.id}`,
    type: discharge ? ("discharge" as const) : ("report" as const),
    patient: r.participant,
    mrn: r.participantId,
    ...who(l, r.participantId, undefined),
    detail: `${r.type} · ${therapyShort(r.discipline)}`,
    therapy: r.discipline,
    therapist: r.author,
    mine: true,
    setting: null,
    place: "",
    visitAt: null,
    waiting: false,
    ...d,
    rank: rankOf(d.dueTone, dueMs, false),
  };
  if (r.status === "Requested")
    return {
      ...common,
      steps: ["todo", "todo", "todo", "todo"],
      stage: discharge ? "Report to write" : "To write",
      stageNote: r.purpose || "from your signed notes",
      statuses: ["in-progress", ...lateTag],
      blocker: null,
      action: { label: "Start draft", href: open },
    };
  if (r.status === "In Review")
    return {
      ...common,
      steps: ["done", "done", "current", "todo"],
      stage: "Report to sign",
      stageNote: "draft ready",
      statuses: ["sign", ...lateTag],
      blocker: null,
      action: { label: "Review & sign", href: open },
    };
  return {
    ...common,
    steps: ["done", gaps ? "late" : "current", "todo", "todo"],
    stage: gaps
      ? "Can't sign yet"
      : r.status === "Changes Requested"
        ? "Changes requested"
        : "Drafting",
    stageNote: gaps ? `${plural(r.gaps, "section")} empty` : "report in draft",
    statuses: gaps ? ["blocked", ...lateTag] : ["in-progress", ...lateTag],
    blocker: gaps ? { text: `${plural(r.gaps, "required section")} empty`, href: open } : null,
    action: { label: "Continue", href: open },
  };
}

function fromTeam(v: TeamVisit, l: Lookup): WorkItem {
  const startMs = new Date(v.start).getTime();
  const type: WorkType = isAssessmentVisit(v.purpose)
    ? "assessment"
    : isReviewVisit(v.purpose)
      ? "review"
      : "session";
  const kind = type === "assessment" ? "Assessment" : type === "review" ? "Review" : "Visit";
  const p = l.patients.get(v.mrn);
  return {
    id: `team:${v.id}`,
    type,
    patientId: v.clientId,
    patient: v.participant,
    mrn: v.mrn,
    suburb: v.suburb,
    detail: `${kind} · ${therapyShort(v.discipline)}`,
    program: p?.program ?? programOf(v.funding, v.dateOfBirth),
    therapy: v.discipline,
    therapist: v.therapist,
    mine: false,
    setting: settingKind(v.mode),
    place: "",
    visitAt: v.start,
    dueAt: new Date(startMs).toISOString(),
    dueText: shortDay(startMs),
    dueNote: clock(startMs),
    dueTone: "plain",
    steps:
      v.stage === "signed"
        ? ["done", "done", "done", "done"]
        : v.stage === "note"
          ? ["done", "done", "done", "current"]
          : ["todo", "todo", "todo", "todo"],
    stage: v.stage === "signed" ? "Signed" : v.stage === "note" ? "Note in progress" : "Booked",
    stageNote: `${v.therapist}`,
    action: { label: "Open", href: `/therapist/patients/${v.clientId}`, quiet: true },
    statuses: v.stage === "signed" ? ["signed"] : v.stage === "note" ? ["note"] : ["booked"],
    blocker: null,
    waiting: false,
    rank: rankOf("plain", startMs, false),
  };
}

export type ClinicalInput = {
  sessions: SessionRow[];
  assessments: AssessRow[];
  plans: PlanRow[];
  reports: ReportRow[];
  patients: MyPatientRow[];
  team: TeamVisit[];
  now: number;
};

export type ClinicalList = {
  mine: WorkItem[];
  team: WorkItem[];
  /** The therapist's own therapy, as the lists name it. */
  therapy: string;
};

export function buildClinical(input: ClinicalInput): ClinicalList {
  const { now } = input;
  const visits = new Map<string, SessionRow[]>();
  for (const s of input.sessions)
    visits.set(s.participantId, [...(visits.get(s.participantId) ?? []), s]);
  const therapy =
    input.patients[0]?.therapy ??
    input.sessions[0]?.discipline ??
    input.assessments[0]?.discipline ??
    "Occupational Therapy";
  const l: Lookup = {
    patients: new Map(input.patients.map((p) => [p.mrn, p])),
    now,
    therapy,
    visits,
  };
  const mine = [
    ...input.sessions.map((s) => fromSession(s, l)),
    ...input.assessments.map((a) => fromAssessment(a, l)),
    ...input.plans.flatMap((p) => fromPlan(p, l, input.assessments)),
    ...input.reports.map((r) => fromReport(r, l)),
  ].filter((x): x is WorkItem => x !== null);
  return { mine, team: input.team.map((v) => fromTeam(v, l)), therapy };
}

/* ------------------------------------------------------------------ filters */

export const dateIds = ["overdue", "today", "week", "next7", "custom"] as const;
export type DateId = (typeof dateIds)[number];
export const dateLabel: Record<DateId, string> = {
  overdue: "Overdue",
  today: "Today",
  week: "This week",
  next7: "Next 7 days",
  custom: "Custom",
};
export type GroupBy = "therapy" | "type" | "patient" | "due";
export type SortBy = "due" | "patient" | "visit";

export type Filters = {
  q: string;
  tab: "all" | WorkType;
  /** Empty means any date. */
  date: DateId | "";
  from: string;
  to: string;
  types: WorkType[];
  /** Therapies shown; the therapist's own therapy by default. */
  therapies: string[];
  programs: Program[];
  settings: string[];
  statuses: StatusId[];
  owner: "me" | "shared";
  group: GroupBy;
  sort: SortBy;
};

export const defaultFilters = (therapy: string): Filters => ({
  q: "",
  tab: "all",
  date: "",
  from: "",
  to: "",
  types: [],
  therapies: [therapy],
  programs: [],
  settings: [],
  statuses: [],
  owner: "me",
  group: "therapy",
  sort: "due",
});

/** Number of filters beyond the defaults, for the Filters button. */
export function activeCount(f: Filters, therapy: string) {
  const d = defaultFilters(therapy);
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  return [
    f.date !== "",
    f.types.length > 0,
    !same(f.therapies, d.therapies),
    f.programs.length > 0,
    f.settings.length > 0,
    f.statuses.length > 0,
    f.owner !== "me",
  ].filter(Boolean).length;
}

function inDate(i: WorkItem, f: Filters, now: number) {
  if (!f.date) return true;
  if (f.date === "overdue") return i.statuses.includes("late");
  const at = new Date(i.dueAt ?? i.visitAt ?? 0).getTime();
  if (!at) return false;
  const today = dayKey(now);
  const k = dayKey(at);
  if (f.date === "today") return k === today;
  if (f.date === "next7") return k >= today && k < today + 7;
  if (f.date === "week") {
    const w = (weekdayNum(now) + 6) % 7;
    return k >= today - w && k < today - w + 7;
  }
  const from = f.from ? Math.floor(Date.parse(f.from) / DAY) : -Infinity;
  const to = f.to ? Math.floor(Date.parse(f.to) / DAY) : Infinity;
  return k >= from && k <= to;
}

/** The facets a filter option can count: the list filtered by everything except that facet. */
export type Facet = "types" | "therapies" | "programs" | "settings" | "statuses" | "date" | "tab";

export function pool(list: ClinicalList, f: Filters): WorkItem[] {
  if (f.owner === "shared") return list.team;
  // A team therapy ticked in the Therapy filter brings that therapy's (view only) work in.
  return [...list.mine, ...list.team.filter((i) => f.therapies.includes(i.therapy))];
}

export function matchItems(
  items: WorkItem[],
  f: Filters,
  now: number,
  skip: Facet[] = [],
): WorkItem[] {
  const q = f.q.trim().toLowerCase();
  const wantSigned = f.statuses.includes("signed");
  return items.filter(
    (i) =>
      (!q || `${i.patient} ${i.mrn} ${i.suburb}`.toLowerCase().includes(q)) &&
      (skip.includes("tab") || f.tab === "all" || i.type === f.tab) &&
      (skip.includes("types") || !f.types.length || f.types.includes(i.type)) &&
      (skip.includes("therapies") ||
        f.owner === "shared" ||
        !f.therapies.length ||
        f.therapies.includes(i.therapy)) &&
      (skip.includes("programs") || !f.programs.length || f.programs.includes(i.program)) &&
      (skip.includes("settings") ||
        !f.settings.length ||
        (i.setting && f.settings.includes(i.setting))) &&
      (skip.includes("statuses")
        ? true
        : f.statuses.length
          ? f.statuses.some((s) => i.statuses.includes(s))
          : !i.statuses.includes("signed") || wantSigned) &&
      (skip.includes("date") || inDate(i, f, now)),
  );
}

export function sortItems(items: WorkItem[], by: SortBy) {
  const list = [...items];
  if (by === "patient")
    return list.sort((a, b) => a.patient.localeCompare(b.patient) || a.rank - b.rank);
  if (by === "visit")
    return list.sort(
      (a, b) => (a.visitAt ?? "9").localeCompare(b.visitAt ?? "9") || a.rank - b.rank,
    );
  return list.sort((a, b) => a.rank - b.rank || a.patient.localeCompare(b.patient));
}

export type Group = { key: string; title: string; note: string; items: WorkItem[]; mine: boolean };

export function groupItems(
  items: WorkItem[],
  by: GroupBy,
  ownTherapy: string,
  now: number,
): Group[] {
  const map = new Map<string, WorkItem[]>();
  const keyOf = (i: WorkItem) => {
    if (by === "type") return workPlural[i.type];
    if (by === "patient") return i.patient;
    if (by === "due")
      return i.statuses.includes("late")
        ? "Late"
        : i.dueTone === "watch"
          ? "Today"
          : i.dueAt && dayKey(new Date(i.dueAt).getTime()) < dayKey(now) + 8
            ? "This week"
            : "Later";
    return i.therapy;
  };
  for (const i of items) map.set(keyOf(i), [...(map.get(keyOf(i)) ?? []), i]);
  const groups = [...map].map(([key, list]) => ({
    key,
    title: key,
    note: "",
    items: list,
    mine: by === "therapy" ? key === ownTherapy : list.every((x) => x.mine),
  }));
  const dueOrder = ["Late", "Today", "This week", "Later"];
  return groups.sort((a, b) =>
    by === "due"
      ? dueOrder.indexOf(a.key) - dueOrder.indexOf(b.key)
      : a.mine === b.mine
        ? a.title.localeCompare(b.title)
        : a.mine
          ? -1
          : 1,
  );
}

export const lateCount = (items: WorkItem[]) =>
  items.filter((i) => i.statuses.includes("late")).length;

/** The card line under each count: what needs the therapist. */
export function needLine(items: WorkItem[]) {
  const n = (s: StatusId) => items.filter((i) => i.statuses.includes(s)).length;
  const parts: string[] = [];
  if (n("sign")) parts.push(`${n("sign")} to sign`);
  const late = items.filter((i) => i.statuses.includes("late")).length;
  if (late) parts.push(`${late} late`);
  const notes = n("note");
  if (notes) parts.push(plural(notes, "note") + " to write");
  if (n("blocked")) parts.push(`${n("blocked")} can't sign yet`);
  const waiting = items.filter((i) => i.waiting).length;
  if (!parts.length && waiting)
    return waiting === items.length ? "all waiting on sign-off" : `${waiting} waiting`;
  if (!parts.length && items.length) return "nothing late";
  return parts.slice(0, 2).join(" · ") || "nothing open";
}

/** One-click filter sets with live counts. */
export type SavedView = {
  id: string;
  label: string;
  apply: (f: Filters) => Filters;
  builtin: boolean;
};

export const builtinViews: SavedView[] = [
  {
    id: "late-notes",
    label: "Late notes",
    builtin: true,
    apply: (f) => ({ ...f, tab: "all", statuses: ["note"], date: "overdue" }),
  },
  {
    id: "to-sign",
    label: "To sign",
    builtin: true,
    apply: (f) => ({ ...f, tab: "all", statuses: ["sign"] }),
  },
  {
    id: "telehealth",
    label: "Telehealth this week",
    builtin: true,
    apply: (f) => ({ ...f, tab: "all", settings: ["Telehealth"], date: "week" }),
  },
  {
    id: "workers",
    label: "Workers Comp",
    builtin: true,
    apply: (f) => ({ ...f, tab: "all", programs: ["Workers Comp"] }),
  },
];
