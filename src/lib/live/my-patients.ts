import type { Program } from "./program";

/**
 * The therapist's "My patients" list. Everything here is worked out from the therapist's own
 * therapy for the patient; other therapies show on the patient's profile only. No finance field
 * ever reaches these rows (the screen spec forbids amounts, invoices and prices).
 */

export const stageKinds = ["Assessment", "Sessions", "Review due", "Discharge"] as const;
export type StageKind = (typeof stageKinds)[number];

export type NeedKind =
  | "access-notes"
  | "falls-risk"
  | "precaution"
  | "consent"
  | "address"
  | "note-late"
  | "plan-review"
  | "change-request"
  | "assessment-sign"
  | "report-sign"
  | "discharge-report"
  | "follow-ups"
  | "ready";

export type ActionKind =
  "Prepare" | "Open" | "Book next" | "Finish" | "Start review" | "Write notes";

export type Tone = "healthy" | "watch" | "over" | "neutral";

/** What the server gathers for one patient, for this therapist's therapy only. */
export type PatientFacts = {
  id: string;
  name: string;
  mrn: string;
  age: string;
  suburb: string;
  program: Program;
  therapy: string;
  /** The patient's precautions line (alerts included), or null. */
  precaution: string | null;
  fallsRisk: boolean;
  assessment: { id: string; status: string; visited: boolean } | null;
  plan: {
    status: string;
    reviewDate: string | null;
    goals: { id: string; status: string }[];
  } | null;
  /** The latest signed or open OT review for this therapy. */
  review: { outcome: string; signed: boolean; reportSigned: boolean } | null;
  sessions: { done: number; total: number };
  /** GAS ratings per goal, oldest first. */
  gas: Record<string, number[]>;
  next: {
    visitId: string;
    at: string;
    purpose: string;
    setting: string;
    index: number | null;
    total: number | null;
    accessNotes: boolean;
    consentToConfirm: boolean;
    addressToCheck: boolean;
    changeRequest: boolean;
    safetyRead: boolean;
  } | null;
  /** Where this therapy is usually delivered, for the Setting filter when nothing is booked. */
  location: string;
  notesLate: { count: number; visitId: string | null };
  /** A visit booked or attended in the working week Today shows. */
  seenThisWeek?: boolean;
  followUps: number;
  conversationId: string | null;
};

export type MyPatientRow = {
  id: string;
  name: string;
  mrn: string;
  mrnShort: string;
  age: string;
  suburb: string;
  program: Program;
  therapy: string;
  setting: string;
  stage: {
    kind: StageKind;
    detail: string;
    /** Five steps: assessment, plan, sessions, review, discharge. */
    step: number;
    tone: "current" | "watch";
  };
  next: {
    visitId: string;
    at: string;
    label: string;
    setting: string;
  } | null;
  noVisitBooked: boolean;
  noMoreVisits: boolean;
  goals: { label: string; tone: Tone; plain: boolean };
  needs: { kind: NeedKind; label: string; tone: Tone }[];
  needsSomething: boolean;
  action: {
    kind: ActionKind;
    primary: boolean;
    /** Where it goes; null when it opens booking on this page. */
    href: string | null;
  };
  group: "week" | "no-visit" | "other";
  safety: { precaution: string | null; readForNext: boolean };
  firstVisit: boolean;
  conversationId: string | null;
};

export type MyPatientsDto = {
  now: string;
  discipline: string;
  requests: number;
  rows: MyPatientRow[];
};

const DAY = 86_400_000;

/** "MRN-…0003": the last four digits are what people say aloud. */
export function shortMrn(mrn: string) {
  const tail = /(\d{4})$/.exec(mrn)?.[1];
  return tail ? `MRN-…${tail}` : mrn;
}

/** Monday 00:00 of the week after `now`, in Brisbane (UTC+10, no daylight saving). */
export function weekEnd(now: number) {
  const local = new Date(now + 10 * 3_600_000);
  const weekday = (local.getUTCDay() + 6) % 7;
  const monday = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return monday + (7 - weekday) * DAY - 10 * 3_600_000;
}

const signedAssessment = (status: string) => status === "Signed" || status === "Amended";

/** "Mon 9 Dec" style, for "Overdue 9 Dec". */
function dayMonth(iso: string) {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function stageOf(f: PatientFacts, today: string): MyPatientRow["stage"] {
  if ((f.review?.signed && f.review.outcome === "Discharge") || f.plan?.status === "Completed") {
    return {
      kind: "Discharge",
      detail: f.review && !f.review.reportSigned ? "Report to send" : "Report sent",
      step: 4,
      tone: "current",
    };
  }
  if (!f.plan) {
    const a = f.assessment;
    if (a && !signedAssessment(a.status) && a.visited) {
      return {
        kind: "Assessment",
        detail: a.status === "Awaiting Review" ? "With reviewer" : "Report to sign",
        step: 0,
        tone: "watch",
      };
    }
    if (a && signedAssessment(a.status)) {
      return { kind: "Assessment", detail: "Plan to write", step: 1, tone: "current" };
    }
    return { kind: "Assessment", detail: "First visit", step: 0, tone: "current" };
  }
  const { done, total } = f.sessions;
  const overdue = f.plan.reviewDate !== null && f.plan.reviewDate.slice(0, 10) <= today;
  const reviewOpen = f.review !== null && !f.review.signed;
  if (overdue || reviewOpen || (total > 0 && done >= total)) {
    return {
      kind: "Review due",
      detail:
        overdue && f.plan.reviewDate
          ? `Overdue ${dayMonth(f.plan.reviewDate)}`
          : `After session ${done}`,
      step: 3,
      tone: "watch",
    };
  }
  return {
    kind: "Sessions",
    detail: total > 0 ? `${done} of ${total}` : "None booked yet",
    step: 2,
    tone: "current",
  };
}

export function goalsOf(f: PatientFacts, stage: StageKind): MyPatientRow["goals"] {
  if (!f.plan) {
    return f.next
      ? { label: "After assessment", tone: "neutral", plain: true }
      : { label: "—", tone: "neutral", plain: true };
  }
  const goals = f.plan.goals.filter((g) => g.status !== "Discontinued");
  if (!goals.length) return { label: "No goals yet", tone: "neutral", plain: true };
  const met = goals.filter((g) => g.status === "Achieved").length;
  if (met === goals.length || (stage === "Discharge" && met > 0))
    return { label: `${met} met`, tone: "healthy", plain: false };
  const rated = goals.filter((g) => (f.gas[g.id] ?? []).length > 0);
  const slow = rated.filter((g) => ((f.gas[g.id] ?? []).at(-1) ?? 0) <= -1).length;
  if (slow) return { label: `${slow} slow`, tone: "watch", plain: false };
  if (rated.length) return { label: `${rated.length} on track`, tone: "healthy", plain: false };
  return { label: "Not measured", tone: "neutral", plain: false };
}

export function needsOf(f: PatientFacts, stage: MyPatientRow["stage"]): MyPatientRow["needs"] {
  const out: MyPatientRow["needs"] = [];
  const n = f.next;
  if (n?.accessNotes) out.push({ kind: "access-notes", label: "Access notes", tone: "watch" });
  if (f.fallsRisk) out.push({ kind: "falls-risk", label: "Falls risk", tone: "over" });
  else if (f.precaution) out.push({ kind: "precaution", label: "Precaution", tone: "over" });
  if (n?.consentToConfirm)
    out.push({ kind: "consent", label: "Consent to confirm", tone: "watch" });
  if (n?.addressToCheck) out.push({ kind: "address", label: "Address to check", tone: "over" });
  if (f.notesLate.count)
    out.push({
      kind: "note-late",
      label: `${f.notesLate.count} note${f.notesLate.count === 1 ? "" : "s"} late`,
      tone: "over",
    });
  if (stage.kind === "Review due")
    out.push({ kind: "plan-review", label: "Plan review", tone: "watch" });
  if (n?.changeRequest)
    out.push({ kind: "change-request", label: "Change request", tone: "watch" });
  if (stage.kind === "Assessment" && stage.detail === "Report to sign")
    out.push({ kind: "assessment-sign", label: "Assessment to sign", tone: "watch" });
  if (f.review?.signed && !f.review.reportSigned) {
    out.push(
      f.review.outcome === "Discharge"
        ? { kind: "discharge-report", label: "Discharge report", tone: "watch" }
        : { kind: "report-sign", label: "Report to sign", tone: "watch" },
    );
  }
  if (f.followUps)
    out.push({
      kind: "follow-ups",
      label: `${f.followUps} task${f.followUps === 1 ? "" : "s"}`,
      tone: "watch",
    });
  if (!out.length) out.push({ kind: "ready", label: "Ready", tone: "healthy" });
  return out;
}

/** Notes late, a review due, or something waiting for the therapist's signature (decision P4). */
const somethingKinds: ReadonlySet<NeedKind> = new Set([
  "note-late",
  "plan-review",
  "assessment-sign",
  "report-sign",
  "discharge-report",
]);

function purposeLabel(n: NonNullable<PatientFacts["next"]>) {
  if (/assessment/i.test(n.purpose)) return n.purpose.replace("Assessment", "assessment");
  if (/review/i.test(n.purpose)) return "Review";
  if (/conference|meeting/i.test(n.purpose)) return "Case conference";
  if (/discharge/i.test(n.purpose)) return "Discharge";
  return n.index && n.total ? `Session ${n.index} of ${n.total}` : "Session";
}

export function actionOf(
  f: PatientFacts,
  stage: MyPatientRow["stage"],
  needs: MyPatientRow["needs"],
  inWeek: boolean,
): MyPatientRow["action"] {
  const has = (k: NeedKind) => needs.some((x) => x.kind === k);
  const profile = `/therapist/patients/${f.id}`;
  if (has("discharge-report") || has("report-sign"))
    return { kind: "Finish", primary: true, href: `${profile}/review` };
  if (has("assessment-sign") && f.assessment)
    return { kind: "Finish", primary: true, href: `/therapist/assessments/${f.assessment.id}` };
  if (stage.kind === "Review due" && !f.next)
    return { kind: "Start review", primary: true, href: `${profile}/review` };
  if (f.plan && !f.next && stage.kind !== "Discharge")
    return { kind: "Book next", primary: true, href: null };
  if (f.next && inWeek && stage.kind !== "Review due")
    return { kind: "Prepare", primary: true, href: `/therapist/schedule?visit=${f.next.visitId}` };
  if (f.notesLate.count && f.notesLate.visitId)
    return {
      kind: "Write notes",
      primary: false,
      href: f.notesLate.visitId.startsWith("visit-")
        ? `/therapist/sessions/${f.notesLate.visitId.slice(6)}`
        : `/therapist/documentation/${f.notesLate.visitId}`,
    };
  return { kind: "Open", primary: false, href: profile };
}

export function rowOf(f: PatientFacts, now: number): MyPatientRow {
  const today = new Date(now + 10 * 3_600_000).toISOString().slice(0, 10);
  const stage = stageOf(f, today);
  const needs = needsOf(f, stage);
  const inWeek = f.seenThisWeek ?? (f.next !== null && Date.parse(f.next.at) < weekEnd(now));
  const noVisitBooked = f.plan !== null && !f.next && stage.kind !== "Discharge";
  return {
    id: f.id,
    name: f.name,
    mrn: f.mrn,
    mrnShort: shortMrn(f.mrn),
    age: f.age,
    suburb: f.suburb,
    program: f.program,
    therapy: f.therapy,
    setting: f.next?.setting ?? f.location,
    stage,
    next: f.next
      ? {
          visitId: f.next.visitId,
          at: f.next.at,
          label: purposeLabel(f.next),
          setting: f.next.setting,
        }
      : null,
    noVisitBooked,
    noMoreVisits: !f.next && stage.kind === "Discharge",
    goals: goalsOf(f, stage.kind),
    needs,
    needsSomething: needs.some((x) => somethingKinds.has(x.kind)),
    action: actionOf(f, stage, needs, inWeek),
    group: inWeek ? "week" : noVisitBooked ? "no-visit" : "other",
    safety: { precaution: f.precaution, readForNext: f.next?.safetyRead ?? false },
    firstVisit: stage.kind === "Assessment" && stage.detail === "First visit",
    conversationId: f.conversationId,
  };
}

const groupOrder = { week: 0, "no-visit": 1, other: 2 } as const;

/** Seeing this week, then active plans with nothing booked, then everyone else; soonest first. */
export function sortRows(rows: MyPatientRow[]) {
  return [...rows].sort(
    (a, b) =>
      groupOrder[a.group] - groupOrder[b.group] ||
      (a.next ? Date.parse(a.next.at) : Infinity) - (b.next ? Date.parse(b.next.at) : Infinity) ||
      a.name.localeCompare(b.name),
  );
}

export type Tab = "all" | "week" | "todo" | "no-visit" | "precautions";

export function inTab(r: MyPatientRow, tab: Tab) {
  switch (tab) {
    case "week":
      return r.group === "week";
    case "todo":
      return r.needsSomething;
    case "no-visit":
      return r.noVisitBooked;
    case "precautions":
      return r.safety.precaution !== null;
    default:
      return true;
  }
}

export const programShort: Partial<Record<Program, string>> = {
  NDIS: "NDIS",
  "Aged Care": "Aged",
  "Workers Comp": "WC",
  "Early Childhood": "EC",
  Private: "Private",
  DVA: "DVA",
  Other: "Other",
};

/** The figures on the five cards. */
export function summarise(rows: MyPatientRow[]) {
  const week = rows.filter((r) => r.group === "week");
  const byProgram = new Map<Program, number>();
  for (const r of rows) byProgram.set(r.program, (byProgram.get(r.program) ?? 0) + 1);
  return {
    all: rows.length,
    byProgram: [...byProgram.entries()].sort((a, b) => b[1] - a[1]),
    week: week.length,
    weekAssessments: week.filter((r) => /assessment/i.test(r.next?.label ?? "")).length,
    weekSessions: week.filter((r) => !/assessment/i.test(r.next?.label ?? "")).length,
    todo: rows.filter((r) => r.needsSomething).length,
    noVisit: rows.filter((r) => r.noVisitBooked).length,
    precautions: rows.filter((r) => r.safety.precaution !== null).length,
  };
}
