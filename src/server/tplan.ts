import "server-only";
import { registrationOf } from "./registration";
import { can } from "./permissions";
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { generateJson } from "@/lib/ai/engine";
import { AiError, rethrowDisabled } from "@/lib/ai/types";
import { programOf } from "@/lib/live/program";
import { intervalText } from "@/lib/live/ot-flow";
import { slotLabel } from "@/lib/live/time";
import { restrictedDisciplines } from "@/lib/live/records";
import {
  goalCategories,
  planMoves,
  progressShare,
  type GoalDto,
  type GoalState,
  type InterventionDto,
  type BookingPreview,
  type PlanAction,
  type PlanFullDto,
  type PlanRow,
  type PlanState,
  type GasText,
  type PlanOtDto,
  blankGas,
} from "@/lib/live/tplan";
import { otWorkspaces, workspaceKey } from "./plan-home";
import { bookOneSession, bookPlanSessions, planVisits, previewPlanSessions } from "./plan-sessions";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { audit, notify, publish } from "./live";
import { insertTask } from "./operations";
import type { ClientDoc, PlanDoc, UserDoc } from "./models";

/* ------------------------------------------------------------------ storage */

type GoalExt = Omit<
  GoalDto,
  | "id"
  | "description"
  | "baseline"
  | "target"
  | "current"
  | "points"
  | "share"
  | "closure"
  | "category"
  | "shared"
  | "gas"
  | "timeframe"
  | "sourceItem"
> & {
  gas?: GasText;
  timeframe?: string;
  sourceItem?: string;
  closure: { reason: string; note: string; by: string; at: Date } | null;
  points: { value: string; date: Date; source: string; context: string; by: string }[];
  baselineAlternative: string;
};

export interface PlanExtDoc {
  _id: ObjectId;
  ref: string;
  state: PlanState;
  planType: string;
  priorities: string;
  setting: string;
  startDate: string;
  expectedEnd: string;
  informed: string;
  informedNotes: string;
  riskAcknowledged: boolean;
  sources: ObjectId[];
  noAssessmentReason: string;
  goals: Record<string, GoalExt>;
  interventions: InterventionDto[];
  coSign: { by: string; at: Date } | null;
  sharing: {
    shared: boolean;
    recipients: string[];
    goalIds: string[];
    by: string | null;
    at: Date | null;
    acknowledged: Date | null;
  };
  timeline: { at: Date; by: string; action: string; reason: string }[];
  aiGoals: { text: string; at: Date } | null;
  aiPlan?: { at: Date; goals: number; interventions: number } | null;
  aiProgress: { text: string; cautions: string[]; at: Date } | null;
  supersedes: ObjectId | null;
  scenario?: string | null;
  /** The unified OT flow's plan details (docs/unified-ot-assessment-plan.md). */
  ot?: PlanOtDto;
}

const blankPlanOt = (): PlanOtDto => ({
  sessions: null,
  minutes: null,
  interval: "",
  deliveredBy: [],
  actions: [],
  homeProgram: [],
  notes: "",
  order: [],
});

async function exts() {
  const { db } = await collections();
  return db.collection<PlanExtDoc>("planExt");
}

export async function nextPlanRef() {
  const { db } = await collections();
  const c = await db
    .collection<{ _id: string; seq: number }>("counters")
    .findOneAndUpdate(
      { _id: "tplan" },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after" },
    );
  return `TP-${String(100 + (c?.seq ?? 1)).padStart(5, "0")}`;
}

const legacyState = (p: PlanDoc): PlanState =>
  p.status === "Active"
    ? "Active"
    : p.status === "Under Review"
      ? "Under Review"
      : p.status === "Completed"
        ? "Completed"
        : p.status === "Discontinued"
          ? "Discontinued"
          : "Draft";

export function blankPlanExt(
  p: Pick<PlanDoc, "_id" | "status">,
  ref: string,
  state?: PlanState,
): PlanExtDoc {
  return {
    _id: p._id,
    ref,
    state: state ?? legacyState(p as PlanDoc),
    planType: "Initial",
    priorities: "",
    setting: "Home",
    startDate: "",
    expectedEnd: "",
    informed: "Pending",
    informedNotes: "",
    riskAcknowledged: false,
    sources: [],
    noAssessmentReason: "",
    goals: {},
    interventions: [],
    coSign: null,
    sharing: { shared: false, recipients: [], goalIds: [], by: null, at: null, acknowledged: null },
    timeline: [],
    aiGoals: null,
    aiProgress: null,
    supersedes: null,
  };
}

async function extFor(p: PlanDoc) {
  const col = await exts();
  const found = await col.findOne({ _id: p._id });
  if (found) return found;
  const fresh = blankPlanExt(p, await nextPlanRef());
  // A plan started from a signed assessment names it as its source straight away.
  const { assessments } = await collections();
  const source = await assessments.findOne(
    { clientId: p.clientId, needId: p.needId, status: { $in: ["Signed", "Amended"] } },
    { sort: { createdAt: -1 }, projection: { _id: 1 } },
  );
  if (source) fresh.sources = [source._id];
  await col.insertOne(fresh).catch(() => undefined);
  return (await col.findOne({ _id: p._id })) ?? fresh;
}

const legacyStatus = (s: PlanState): PlanDoc["status"] =>
  s === "Active"
    ? "Active"
    : s === "Under Review" || s === "Paused"
      ? "Under Review"
      : s === "Completed"
        ? "Completed"
        : s === "Discontinued" || s === "Superseded"
          ? "Discontinued"
          : "Draft";
const legacyGoal = (s: GoalState): PlanDoc["goals"][number]["status"] =>
  s === "Achieved"
    ? "Achieved"
    : s === "Revised"
      ? "Modified"
      : s === "Discontinued" || s === "Not Achieved"
        ? "Discontinued"
        : "Active";

/* ------------------------------------------------------------------ access */

/** The lead view of treatment plans: the plans.oversight permission. */
const isLead = (u: UserDoc) => u.role === "admin" && can(u, "plans.oversight");

function viewOf(u: UserDoc, p: PlanDoc, discipline: string) {
  if (u.role === "therapist")
    return u.therapistId?.equals(p.therapistId) ? ("edit" as const) : ("none" as const);
  if (u.role !== "admin") return "none" as const;
  if (isLead(u)) return "lead" as const;
  return restrictedDisciplines.includes(discipline) ? ("status" as const) : ("status" as const);
}

/**
 * Clinical Lead co-signature is switched off for now (decided 4 Dec 2026): the treating clinician
 * signs on their own. Set CO_SIGN to true to bring back co-signing for restricted disciplines and
 * graduate clinicians.
 */
const CO_SIGN = false;

async function coSignRequired(p: PlanDoc, discipline: string) {
  if (!CO_SIGN) return false;
  if (restrictedDisciplines.includes(discipline)) return true;
  const { therapists } = await collections();
  const t = await therapists.findOne({ _id: p.therapistId }, { projection: { seniority: 1 } });
  return t?.seniority === "Graduate";
}

/* ------------------------------------------------------------------ derived */

function goalDto(
  g: PlanDoc["goals"][number],
  e: GoalExt | undefined,
  sharedIds: string[],
): GoalDto {
  const x = e ?? defaultGoalExt(g);
  const share = progressShare({
    type: x.type,
    direction: x.direction,
    baseline: g.baseline,
    target: g.target,
    current: g.current || g.baseline,
  });
  return {
    id: g.id,
    title: x.title || g.description.slice(0, 60),
    description: g.description,
    category: g.domain || "Other",
    ownership: x.ownership,
    priority: x.priority,
    horizon: x.horizon,
    horizonReason: x.horizonReason,
    type: x.type,
    direction: x.direction,
    baseline: g.baseline,
    target: g.target,
    current: g.current,
    unit: x.unit,
    instrument: x.instrument,
    context: x.context,
    reviewFrequency: x.reviewFrequency,
    targetDate: x.targetDate,
    state: x.state,
    holdReason: x.holdReason,
    barriers: x.barriers,
    closure: x.closure ? { ...x.closure, at: x.closure.at.toISOString() } : null,
    achievedBy: x.achievedBy,
    interpretation: x.interpretation,
    points: [
      ...g.history.map((h) => ({
        value: h.value,
        date: h.at.toISOString(),
        source: "Signed session note",
        context: h.note,
        by: h.byName,
      })),
      ...x.points.map((p) => ({ ...p, date: p.date.toISOString() })),
    ].sort((a, b) => a.date.localeCompare(b.date)),
    share,
    shared: sharedIds.includes(g.id),
    gas: x.gas ?? blankGas(),
    timeframe: x.timeframe ?? "",
    sourceItem: x.sourceItem ?? "",
  };
}

/**
 * An action with a due date becomes one follow-up task. The key is the patient and the action,
 * so signing a later version of the plan never makes a second one.
 */
async function actionFollowUps(
  u: UserDoc,
  client: ClientDoc,
  p: PlanDoc,
  e: PlanExtDoc,
  actions: { id: string; text: string; owner: string; due?: string }[],
  discipline: string,
) {
  const dated = actions.filter((x) => x.due);
  if (!dated.length) return;
  const { therapists } = await collections();
  const t = await therapists.findOne({ _id: p.therapistId }, { projection: { userId: 1 } });
  for (const x of dated) {
    const mine = !x.owner || x.owner === "Therapist";
    await insertTask(u, {
      title: `${x.text}${mine ? "" : ` (${x.owner})`}: ${client.name}`.slice(0, 200),
      category: "Care Coordination",
      status: mine && t ? "Assigned" : "New",
      priority: "Normal",
      urgentReason: "",
      team: "Clinical",
      assigneeId: mine ? (t?.userId ?? null) : null,
      assigneeName: mine && t ? p.therapistName : null,
      related: {
        kind: "Participant",
        ref: client.mrn ?? client.name,
        label: client.name,
        href: `/care/plans/${p._id.toHexString()}`,
      },
      clientId: client._id,
      referralId: null,
      appointmentId: null,
      participant: client.name,
      service: p.support,
      discipline,
      locationType: e.setting,
      dueAt: new Date(`${x.due}T17:00:00+10:00`),
      sla: "Standard",
      visibility: "Team Only",
      source: "Rule",
      ruleCode: "PLAN-ACTION",
      ruleVersion: 1,
      idemKey: `plan-action:${client._id.toHexString()}:${x.id}`,
      suggestion: false,
      scenario: null,
      restrictedNote: null,
      recordingHref: null,
      historyNote: `Action from plan ${e.ref}`,
    }).catch(() => undefined);
  }
}

function defaultGoalExt(g: PlanDoc["goals"][number]): GoalExt {
  const numeric = /^-?\d+(\.\d+)?$/.test(g.baseline) && /^-?\d+(\.\d+)?$/.test(g.target);
  return {
    title: g.description.slice(0, 60),
    ownership: "Shared decision",
    priority: "Medium",
    horizon: "Medium-term",
    horizonReason: "",
    type: numeric ? "Numeric" : "Observation",
    direction: numeric
      ? Number(g.target) >= Number(g.baseline)
        ? "Increase"
        : "Decrease"
      : "Descriptive",
    unit: "",
    instrument: "",
    context: "",
    reviewFrequency: "Every 4 sessions",
    targetDate: "",
    state:
      g.status === "Achieved"
        ? "Achieved"
        : g.status === "Discontinued"
          ? "Discontinued"
          : g.status === "Modified"
            ? "Revised"
            : "In Progress",
    holdReason: "",
    barriers: [],
    closure: null,
    achievedBy: null,
    interpretation: "",
    points: [],
    baselineAlternative: "",
  };
}

function referredBy(source: ClientDoc["referralSource"]): { referrer: string; gp: string } {
  const who = source ? [source.name, source.organisation].filter(Boolean).join(" · ") : "";
  return /^(gp|general practitioner)\b/i.test(source?.role ?? "")
    ? { referrer: "", gp: who }
    : { referrer: who, gp: "" };
}

function blockersOf(p: PlanDoc, e: PlanExtDoc, client: ClientDoc, cs: boolean) {
  const out: string[] = [];
  if (!["Draft", "Pending Review", "Ready for Approval"].includes(e.state)) return out;
  if (e.ot) {
    // Everything in the OT plan is optional (decided 16 Dec 2026). What still blocks a signature
    // would make it wrong or unsafe: dates, a declined plan, precautions and a Lead's co-signature.
    if (p.reviewDate && e.startDate && p.reviewDate < e.startDate)
      out.push("The review date is before the start date.");
    if (e.informed === "Declined")
      out.push("The participant declined: record the decline instead of activating.");
    if ((client.precautions || p.precautions) && !e.riskAcknowledged)
      out.push("Acknowledge the clinical precautions.");
    if (cs && !e.coSign) out.push("Send for Clinical Lead review and co-signature.");
    return out;
  }
  if (!p.indication.trim()) out.push("Write the primary concern and clinical rationale.");
  if (!e.sources.length && !e.noAssessmentReason)
    out.push("Link a source assessment, or record why none applies.");
  const live = p.goals.filter(
    (g) => !["Discontinued", "Revised"].includes((e.goals[g.id] ?? defaultGoalExt(g)).state),
  );
  if (!live.length) out.push("Add at least one goal.");
  for (const g of live) {
    const x = e.goals[g.id] ?? defaultGoalExt(g);
    if (!g.baseline && !x.baselineAlternative)
      out.push(`"${x.title}": add a baseline or a documented alternative.`);
    if (
      ["Numeric", "Time", "Frequency"].includes(x.type) &&
      (!x.unit || !["Increase", "Decrease", "Maintain", "Meet threshold"].includes(x.direction))
    )
      out.push(`"${x.title}": numeric goals need a unit and a direction.`);
    if (x.type === "Validated instrument" && !x.instrument)
      out.push(`"${x.title}": name the instrument and version.`);
  }
  if (!p.frequency.trim()) out.push("Set the recommended frequency.");
  if (!p.reviewDate) out.push("Set a review date.");
  if (p.reviewDate && e.startDate && p.reviewDate < e.startDate)
    out.push("The review date is before the start date.");
  if (e.informed === "Pending" || e.informed === "Capacity / representative review")
    out.push("Record the informed discussion and agreement.");
  if (e.informed === "Declined")
    out.push("The participant declined: record the decline instead of activating.");
  if ((client.precautions || p.precautions) && !e.riskAcknowledged)
    out.push("Acknowledge the clinical precautions.");
  if (cs && !e.coSign) out.push("Send for Clinical Lead review and co-signature.");
  return out;
}

async function load(id: ObjectId) {
  const db = await collections();
  const p = await db.plans.findOne({ _id: id });
  if (!p) throw new UserFacingError("Plan not found.", 404);
  const client = await db.clients.findOne({ _id: p.clientId });
  if (!client) throw new UserFacingError("Plan not found.", 404);
  const need = client.needs.find((n) => n.id === p.needId);
  return { db, p, client, discipline: need?.discipline ?? "Other" };
}

/* ------------------------------------------------------------------ DTO */

export async function planDetail(u: UserDoc, id: ObjectId): Promise<PlanFullDto> {
  const { db, p, client, discipline } = await load(id);
  const v = viewOf(u, p, discipline);
  if (v === "none") throw new UserFacingError("Plan not found.", 404);
  const e = await extFor(p);
  const cs = await coSignRequired(p, discipline);
  const clinical = v !== "status";
  const sourceDocs = await db.assessments.find({ _id: { $in: e.sources } }).toArray();
  const assessExt = await db.db
    .collection<{ _id: ObjectId; ref: string }>("assessExt")
    .find({ _id: { $in: e.sources } })
    .toArray();
  const versions = await db.plans
    .find(
      { clientId: p.clientId, needId: p.needId },
      { projection: { version: 1, status: 1, approved: 1 } },
    )
    .sort({ version: 1 })
    .toArray();
  const vExts = await (
    await exts()
  )
    .find({ _id: { $in: versions.map((x) => x._id) } }, { projection: { state: 1 } })
    .toArray();
  const order = e.ot?.order ?? [];
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  const goals = p.goals
    .map((g) => goalDto(g, e.goals[g.id], e.sharing.goalIds))
    .map((g, i) => ({ g, i }))
    .sort((x, y) => rank(x.g.id) - rank(y.g.id) || x.i - y.i)
    .map((x) => x.g);
  const booked = await db.appointments.countDocuments({
    ...(await planVisits(p)),
    status: { $nin: ["cancelled", "late-cancelled", "rescheduled"] },
  });
  return {
    id: p._id.toHexString(),
    ref: e.ref,
    clientId: client._id.toHexString(),
    participant: client.name,
    participantId: client.mrn ?? "",
    needId: p.needId,
    support: p.support,
    discipline,
    clinician: p.therapistName,
    state: e.state,
    version: p.version,
    planType: e.planType,
    rationale: clinical ? p.indication : "",
    priorities: clinical ? e.priorities : "",
    setting: e.setting,
    startDate: e.startDate,
    reviewDate: p.reviewDate,
    expectedEnd: e.expectedEnd,
    informed: e.informed,
    informedNotes: clinical ? e.informedNotes : "",
    precautions: clinical ? p.precautions || client.precautions || "" : "",
    riskAcknowledged: e.riskAcknowledged,
    frequency: p.frequency,
    duration: p.duration,
    sources: sourceDocs.map((a) => ({
      id: a._id.toHexString(),
      ref: assessExt.find((x) => x._id.equals(a._id))?.ref ?? "Assessment",
      support: a.support,
      status: a.status,
      author: a.therapistName,
      date: (a.signed?.at ?? a.createdAt).toISOString(),
    })),
    noAssessmentReason: e.noAssessmentReason,
    goals: clinical
      ? goals
      : // Readiness roles only count goals; titles, baselines and targets are clinical content.
        goals.map((g, i) => ({
          ...g,
          title: `Goal ${i + 1}`,
          description: "",
          baseline: "",
          target: "",
          current: "",
          instrument: "",
          context: "",
          interpretation: "",
          share: null,
          points: [],
          barriers: [],
          closure: g.closure ? { ...g.closure, note: "" } : null,
          holdReason: "",
        })),
    interventions: clinical
      ? e.interventions
      : e.interventions.map((i) => ({
          ...i,
          dosage: {
            sets: "",
            reps: "",
            distance: "",
            time: "",
            resistance: "",
            assistance: "",
            prompts: "",
          },
          home: null,
          precautions: "",
          stopCriteria: "",
          rationale: "",
        })),
    blockers: blockersOf(p, e, client, cs),
    coSign: { required: cs, by: e.coSign?.by ?? null, at: e.coSign?.at.toISOString() ?? null },
    signed: p.approved ? { by: p.approved.byName, at: p.approved.at.toISOString() } : null,
    sharing: {
      ...e.sharing,
      at: e.sharing.at?.toISOString() ?? null,
      acknowledged: e.sharing.acknowledged?.toISOString() ?? null,
    },
    versions: versions.map((x) => ({
      id: x._id.toHexString(),
      version: x.version,
      state: vExts.find((y) => y._id.equals(x._id))?.state ?? legacyState(x as PlanDoc),
      signedAt: x.approved?.at.toISOString() ?? null,
    })),
    timeline: e.timeline
      .map((h) => ({ ...h, at: h.at.toISOString(), reason: clinical ? h.reason : "" }))
      .reverse(),
    reviews: p.reviews.map((r) => ({
      decision: r.decision,
      notes: clinical ? r.notes : "",
      by: r.byName,
      at: r.at.toISOString(),
    })),
    aiGoals: clinical && e.aiGoals ? { ...e.aiGoals, at: e.aiGoals.at.toISOString() } : null,
    aiPlan: clinical && e.aiPlan ? { ...e.aiPlan, at: e.aiPlan.at.toISOString() } : null,
    aiProgress:
      clinical && e.aiProgress ? { ...e.aiProgress, at: e.aiProgress.at.toISOString() } : null,
    ot: clinical
      ? { ...blankPlanOt(), ...e.ot }
      : { ...blankPlanOt(), sessions: e.ot?.sessions ?? null, interval: e.ot?.interval ?? "" },
    booked,
    patient: {
      dateOfBirth: client.dateOfBirth ? new Date(client.dateOfBirth).toISOString() : null,
      suburb: client.suburb ?? "",
      program: client.funding ?? "",
      ...referredBy(client.referralSource),
    },
    registration: await registrationOf(p.therapistId),
    contacts: [
      "Participant",
      ...(client.contacts ?? [])
        .filter((c) => c.state === "Verified" && c.contactAllowed)
        .map((c) => `${c.name} (${c.role})`),
    ],
    restricted: restrictedDisciplines.includes(discipline),
    canEdit:
      v === "edit" &&
      [
        "Draft",
        "Pending Review",
        "Ready for Approval",
        "Active",
        "Under Review",
        "Paused",
      ].includes(e.state),
    canShare:
      v === "edit" &&
      Boolean(p.approved) &&
      ["Active", "Under Review", "Completed", "Superseded", "Discontinued"].includes(e.state),
    canCoSign: v === "lead" && cs && e.state === "Pending Review",
    view: clinical ? "clinical" : "status",
    moves: [...planMoves[e.state]],
  };
}

/** Every plan on file. Counts on the Dashboard and Clinical are made from this list. */
const LIST_MOST = 5000;
export async function planList(u: UserDoc): Promise<PlanRow[]> {
  const db = await collections();
  const mine = u.role === "therapist";
  const plans = await db.plans
    .find(mine ? { therapistId: u.therapistId ?? new ObjectId() } : {})
    .sort({ updatedAt: -1 })
    .limit(LIST_MOST)
    .toArray();
  const extMap = new Map(
    (await (await exts()).find({ _id: { $in: plans.map((p) => p._id) } }).toArray()).map((e) => [
      e._id.toHexString(),
      e,
    ]),
  );
  const clientIds = [...new Set(plans.map((p) => p.clientId.toHexString()))].map(
    (x) => new ObjectId(x),
  );
  const clients = await db.clients
    .find(
      mine
        ? { "needs.therapistId": u.therapistId ?? new ObjectId() }
        : { $or: [{ _id: { $in: clientIds } }, { "needs.status": "assigned" }] },
    )
    .toArray();
  const byId = new Map(clients.map((c) => [c._id.toHexString(), c]));
  const today = new Date(Date.now() + 10 * 3_600_000).toISOString().slice(0, 10);
  const homes = await otWorkspaces(plans);
  const rows: PlanRow[] = [];
  for (const p of plans) {
    const c = byId.get(p.clientId.toHexString()) ?? (await db.clients.findOne({ _id: p.clientId }));
    if (!c) continue;
    const discipline = c.needs.find((n) => n.id === p.needId)?.discipline ?? "Other";
    let e = extMap.get(p._id.toHexString());
    if (!e) e = await extFor(p);
    const states = p.goals.map((g) => (e.goals[g.id] ?? defaultGoalExt(g)).state);
    rows.push({
      id: p._id.toHexString(),
      ref: e.ref,
      clientId: c._id.toHexString(),
      participant: c.name,
      participantId: c.mrn ?? "",
      needId: p.needId,
      support: p.support,
      discipline,
      clinician: p.therapistName,
      program: programOf(c.funding, c.dateOfBirth),
      state: e.state,
      version: p.version,
      goals: p.goals.length,
      achieved: states.filter((s) => s === "Achieved").length,
      reviewDate: p.reviewDate,
      reviewOverdue: Boolean(
        p.reviewDate && p.reviewDate < today && ["Active", "Under Review"].includes(e.state),
      ),
      shared: e.sharing.shared,
      restricted: restrictedDisciplines.includes(discipline),
      updatedAt: p.updatedAt.toISOString(),
      planned: e.ot?.sessions ?? 0,
      assessmentId: homes.get(workspaceKey(p)) ?? null,
    });
  }
  const team = new Map(
    (await db.therapists.find({}, { projection: { name: 1 } }).toArray()).map((t) => [
      t._id.toHexString(),
      t.name,
    ]),
  );
  // Episodes accepted for treatment with no plan yet (section 3: Not Started).
  for (const c of clients) {
    for (const n of c.needs.filter(
      (x) =>
        x.status === "assigned" &&
        x.therapistId &&
        (!mine || x.therapistId.equals(u.therapistId ?? new ObjectId())),
    )) {
      if (plans.some((p) => p.clientId.equals(c._id) && p.needId === n.id)) continue;
      rows.push({
        id: null,
        ref: "—",
        clientId: c._id.toHexString(),
        participant: c.name,
        participantId: c.mrn ?? "",
        needId: n.id,
        support: n.support,
        discipline: n.discipline,
        clinician: team.get(n.therapistId?.toHexString() ?? "") ?? "",
        program: programOf(c.funding, c.dateOfBirth),
        state: "Not Started",
        version: 0,
        goals: 0,
        achieved: 0,
        reviewDate: "",
        reviewOverdue: false,
        shared: false,
        restricted: restrictedDisciplines.includes(n.discipline),
        updatedAt: c.createdAt.toISOString(),
        planned: 0,
        assessmentId: null,
      });
    }
  }
  return rows;
}

/** AT-01: a plan from an assigned episode, without creating another participant. */
export async function createPlan13(u: UserDoc, clientId: ObjectId, needId: string) {
  const db = await collections();
  if (u.role !== "therapist" || !u.therapistId)
    throw new UserFacingError("Only the assigned therapist creates a plan.", 409);
  const client = await db.clients.findOne({ _id: clientId });
  const need = client?.needs.find((n) => n.id === needId);
  if (!client || !need || !need.therapistId?.equals(u.therapistId))
    throw new UserFacingError("This service isn't assigned to you.", 409);
  const open = await db.plans.findOne({
    clientId,
    needId,
    status: { $in: ["Draft", "Active", "Under Review", "Revised"] },
  });
  if (open) return { id: open._id.toHexString() };
  const signed = await db.assessments
    .find({ clientId, needId, status: { $in: ["Signed", "Amended"] } })
    .sort({ createdAt: -1 })
    .toArray();
  const t = await db.therapists.findOne({ _id: u.therapistId });
  const now = new Date();
  const p: PlanDoc = {
    _id: new ObjectId(),
    clientId,
    needId,
    therapistId: u.therapistId,
    therapistName: t?.name ?? u.name,
    support: need.support,
    status: "Draft",
    version: 1,
    indication: signed[0]?.findings.slice(0, 2000) ?? "",
    goals: [],
    interventions: "",
    precautions: client.precautions ?? "",
    frequency: need.frequency ?? "",
    duration: "",
    reviewDate: "",
    approved: null,
    reviews: [],
    progressSummary: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.plans.insertOne(p);
  const e = blankPlanExt(p, await nextPlanRef(), "Draft");
  e.sources = signed.slice(0, 1).map((a) => a._id);
  e.setting =
    (need.location as string) === "Telehealth"
      ? "Telehealth"
      : (need.location as string) === "School"
        ? "School"
        : "Home";
  e.timeline.push({ at: now, by: u.name, action: "Plan created (Draft)", reason: "" });
  await (await exts()).insertOne(e);
  await audit(u, `Created ${need.support} treatment plan ${e.ref}`, clientId);
  return { id: p._id.toHexString() };
}

/* ------------------------------------------------------------------ actions */

const num = (s: string) => /^-?\d+(\.\d+)?$/.test(s.trim());

export async function planAction(u: UserDoc, id: ObjectId, action: PlanAction) {
  const { db, p, client, discipline } = await load(id);
  const v = viewOf(u, p, discipline);
  const e = await extFor(p);
  const col = await exts();
  const cs = await coSignRequired(p, discipline);
  const now = new Date();
  const setE: Partial<PlanExtDoc> = {};
  const setP: Partial<PlanDoc> = {};
  let note = "";
  let reason = "";
  // Set when signing: the sessions are booked once the signature is saved.
  let bookOnSign = false;
  const moveTo = (to: PlanState) => {
    if (!planMoves[e.state].includes(to))
      throw new UserFacingError(`A ${e.state} plan can't move to ${to}.`, 409);
    setE.state = to;
    setP.status = legacyStatus(to);
  };
  const signedLocked = !["Draft", "Pending Review", "Ready for Approval"].includes(e.state);

  if (action.type === "co-sign") {
    if (v !== "lead") throw new UserFacingError("Only a Clinical Lead co-signs.", 409);
    if (e.state !== "Pending Review")
      throw new UserFacingError("Nothing is waiting for co-signature.", 409);
    setE.coSign = { by: u.name, at: now };
    moveTo("Ready for Approval");
    note = `Reviewed and co-signed by ${u.name}`;
    reason = action.note;
  } else {
    if (v !== "edit")
      throw new UserFacingError("Only the treating clinician changes this plan.", 409);
    // A closed plan is read-only, except for what the patient sees of it in their history.
    const sharingOnly = ["share", "revoke"].includes(action.type) && Boolean(p.approved);
    if (["Superseded", "Completed", "Discontinued"].includes(e.state) && !sharingOnly)
      throw new UserFacingError("This plan is closed and read-only.", 409);
    const draftOnly = [
      "header",
      "goal",
      "intervention",
      "goal-gas",
      "goal-remove",
      "intervention-remove",
    ].includes(action.type);
    if (draftOnly && signedLocked)
      throw new UserFacingError(
        "A signed plan isn't edited directly. Use Revise to create a new version.",
        409,
      );
    switch (action.type) {
      case "header": {
        if (action.reviewDate && action.startDate && action.reviewDate < action.startDate)
          throw new UserFacingError("The review date can't be before the start date.");
        Object.assign(setE, {
          planType: action.planType,
          priorities: action.priorities,
          setting: action.setting,
          startDate: action.startDate,
          expectedEnd: action.expectedEnd,
          informed: action.informed,
          informedNotes: action.informedNotes,
          riskAcknowledged: action.riskAcknowledged,
          noAssessmentReason: action.noAssessmentReason,
        });
        Object.assign(setP, {
          indication: action.rationale,
          reviewDate: action.reviewDate,
          frequency: action.frequency,
          duration: action.duration,
        });
        note = "Plan details saved";
        break;
      }
      case "goal": {
        const g = action.goal;
        if (["Numeric", "Time", "Frequency"].includes(g.type)) {
          if (!g.unit) throw new UserFacingError("A numeric goal needs a unit.");
          if (g.baseline && !num(g.baseline))
            throw new UserFacingError("The baseline must be a number in the goal's unit.");
          if (g.target && !num(g.target))
            throw new UserFacingError("The target must be a number in the goal's unit.");
          if (!["Increase", "Decrease", "Maintain", "Meet threshold"].includes(g.direction))
            throw new UserFacingError(
              "Choose whether the goal increases, decreases, maintains or meets a threshold.",
            );
        }
        if (g.type === "Validated instrument" && !g.instrument)
          throw new UserFacingError("Name the instrument and version.");
        if (!g.baseline && !g.baselineAlternative)
          throw new UserFacingError(
            "Add a baseline, or document an alternative (for example: not yet measurable).",
          );
        if (g.horizon === "Not specified" && !g.horizonReason)
          throw new UserFacingError("Say why no time horizon is set.");
        if (g.targetDate && e.startDate && g.targetDate < e.startDate)
          throw new UserFacingError("The target date is before the plan start.");
        const gid = g.id || randomUUID();
        const existing = p.goals.find((x) => x.id === gid);
        const base = {
          id: gid,
          description: g.description,
          domain: g.category,
          measure:
            g.type === "Validated instrument"
              ? g.instrument
              : `${g.type}${g.unit ? ` (${g.unit})` : ""}`,
          baseline: g.baseline,
          target: g.target,
          current: existing?.current ?? g.baseline,
          status: existing?.status ?? "Active",
          rationale: g.context,
          history: existing?.history ?? [],
        };
        setP.goals = existing ? p.goals.map((x) => (x.id === gid ? base : x)) : [...p.goals, base];
        const prev = e.goals[gid];
        setE.goals = {
          ...e.goals,
          [gid]: {
            ...(prev ?? defaultGoalExt(base)),
            title: g.title,
            ownership: g.ownership,
            priority: g.priority,
            horizon: g.horizon,
            horizonReason: g.horizonReason,
            type: g.type,
            direction: g.direction,
            unit: g.unit,
            instrument: g.instrument,
            context: g.context,
            reviewFrequency: g.reviewFrequency,
            targetDate: g.targetDate,
            baselineAlternative: g.baselineAlternative,
            sourceItem: g.sourceItem ?? prev?.sourceItem,
            state: prev?.state ?? "Not Started",
          },
        };
        note = `${existing ? "Goal updated" : "Goal added"}: ${g.title}`;
        break;
      }
      case "goal-state": {
        const g = p.goals.find((x) => x.id === action.goalId);
        if (!g) throw new UserFacingError("Goal not found.", 404);
        const x = e.goals[g.id] ?? defaultGoalExt(g);
        if (action.state === "On Hold" && action.reason.length < 3)
          throw new UserFacingError("Give the reason for putting the goal on hold.");
        // AT-27: a goal is achieved only when the therapist confirms it with evidence.
        if (action.state === "Achieved" && (!action.confirm || action.reason.length < 3))
          throw new UserFacingError("Confirm the goal is achieved and cite the evidence.");
        setE.goals = {
          ...e.goals,
          [g.id]: {
            ...x,
            state: action.state,
            holdReason: action.state === "On Hold" ? action.reason : "",
            achievedBy: action.state === "Achieved" ? u.name : x.achievedBy,
            interpretation: action.reason || x.interpretation,
          },
        };
        setP.goals = p.goals.map((y) =>
          y.id === g.id ? { ...y, status: legacyGoal(action.state) } : y,
        );
        note = `Goal "${x.title}" → ${action.state}`;
        reason = action.reason;
        break;
      }
      case "goal-close": {
        const g = p.goals.find((x) => x.id === action.goalId);
        if (!g) throw new UserFacingError("Goal not found.", 404);
        const x = e.goals[g.id] ?? defaultGoalExt(g);
        if (action.note.length < 3) throw new UserFacingError("Record why the goal is closing.");
        const state: GoalState =
          action.reason === "Met"
            ? "Achieved"
            : action.reason === "Partially met"
              ? "Partially Achieved"
              : action.reason === "Not met"
                ? "Not Achieved"
                : "Discontinued";
        setE.goals = {
          ...e.goals,
          [g.id]: {
            ...x,
            state,
            closure: { reason: action.reason, note: action.note, by: u.name, at: now },
          },
        };
        setP.goals = p.goals.map((y) => (y.id === g.id ? { ...y, status: legacyGoal(state) } : y));
        note = `Goal closed: ${x.title} (${action.reason})`;
        reason = action.note;
        break;
      }
      case "barrier": {
        const g = p.goals.find((x) => x.id === action.goalId);
        if (!g) throw new UserFacingError("Goal not found.", 404);
        const x = e.goals[g.id] ?? defaultGoalExt(g);
        setE.goals = {
          ...e.goals,
          [g.id]: { ...x, barriers: [...x.barriers, { type: action.barrier, note: action.note }] },
        };
        note = `Barrier on "${x.title}": ${action.barrier}`;
        break;
      }
      case "measure": {
        const g = p.goals.find((x) => x.id === action.goalId);
        if (!g) throw new UserFacingError("Goal not found.", 404);
        const x = e.goals[g.id] ?? defaultGoalExt(g);
        if (["Numeric", "Time", "Frequency"].includes(x.type) && !num(action.value))
          throw new UserFacingError(`Enter a number in ${x.unit || "the goal's unit"}.`);
        setE.goals = {
          ...e.goals,
          [g.id]: {
            ...x,
            points: [
              ...x.points,
              {
                value: action.value,
                date: now,
                source: action.source,
                context: action.context,
                by: u.name,
              },
            ],
            interpretation: action.interpretation || x.interpretation,
            state: x.state === "Not Started" ? "In Progress" : x.state,
          },
        };
        setP.goals = p.goals.map((y) => (y.id === g.id ? { ...y, current: action.value } : y));
        // AT-27: reaching the target only marks a candidate; the clinician confirms.
        const share = progressShare({
          type: x.type,
          direction: x.direction,
          baseline: g.baseline,
          target: g.target,
          current: action.value,
        });
        note = `Measurement on "${x.title}": ${action.value}${x.unit ? ` ${x.unit}` : ""}${share !== null && share >= 1 ? " (target reached: confirm achievement)" : ""}`;
        break;
      }
      case "intervention": {
        const i = action.intervention;
        const goalIds = new Set(p.goals.map((g) => g.id));
        if (i.goalIds.some((g) => !goalIds.has(g)))
          throw new UserFacingError("Link interventions to goals in this plan.");
        if (i.dosage.reps && !num(i.dosage.reps))
          throw new UserFacingError("Repetitions must be a number.");
        if (i.dosage.sets && !num(i.dosage.sets))
          throw new UserFacingError("Sets must be a number.");
        if (i.mode === "Telehealth" && /manual|hands-on|transfer practice/i.test(i.name))
          throw new UserFacingError(
            "This intervention may not suit telehealth: confirm the modality or choose in person.",
          );
        const iid = i.id || randomUUID();
        const item: InterventionDto = { ...i, id: iid };
        setE.interventions = e.interventions.some((x) => x.id === iid)
          ? e.interventions.map((x) => (x.id === iid ? item : x))
          : [...e.interventions, item];
        setP.interventions = (setE.interventions ?? []).map((x) => x.name).join("; ");
        note = `Intervention ${e.interventions.some((x) => x.id === iid) ? "updated" : "added"}: ${i.name}`;
        break;
      }
      case "goal-gas": {
        const g = p.goals.find((x) => x.id === action.goalId);
        if (!g) throw new UserFacingError("Goal not found.", 404);
        const x = e.goals[g.id] ?? defaultGoalExt(g);
        setE.goals = {
          ...e.goals,
          [g.id]: { ...x, gas: action.gas, timeframe: action.timeframe },
        };
        note = `Goal attainment levels saved: ${x.title}`;
        break;
      }
      case "goal-remove": {
        const g = p.goals.find((x) => x.id === action.goalId);
        if (!g) throw new UserFacingError("Goal not found.", 404);
        const title = e.goals[g.id]?.title ?? g.description.slice(0, 60);
        setP.goals = p.goals.filter((x) => x.id !== g.id);
        const rest = { ...e.goals };
        delete rest[g.id];
        setE.goals = rest;
        setE.interventions = e.interventions
          .map((i) => ({ ...i, goalIds: i.goalIds.filter((id) => id !== g.id) }))
          .filter((i) => i.goalIds.length);
        setP.interventions = (setE.interventions ?? []).map((i) => i.name).join("; ");
        note = `Goal removed: ${title}`;
        break;
      }
      case "intervention-remove": {
        const i = e.interventions.find((x) => x.id === action.id);
        if (!i) throw new UserFacingError("Intervention not found.", 404);
        setE.interventions = e.interventions.filter((x) => x.id !== i.id);
        setP.interventions = setE.interventions.map((x) => x.name).join("; ");
        note = `Intervention removed: ${i.name}`;
        break;
      }
      case "ot-plan": {
        // Actions, the home program and notes stay editable on an active plan; the schedule
        // is part of what the patient agreed, so it changes only in a draft.
        const scheduleChange =
          action.sessions !== undefined ||
          action.minutes !== undefined ||
          action.interval !== undefined ||
          action.days !== undefined ||
          action.time !== undefined ||
          action.deliveredBy !== undefined ||
          action.order !== undefined;
        if (scheduleChange && signedLocked)
          throw new UserFacingError(
            "A signed plan isn't edited directly. Use Revise to create a new version.",
            409,
          );
        const cur = { ...blankPlanOt(), ...e.ot };
        const next: PlanOtDto = {
          ...cur,
          ...(action.sessions !== undefined ? { sessions: action.sessions } : {}),
          ...(action.minutes !== undefined ? { minutes: action.minutes } : {}),
          ...(action.interval !== undefined ? { interval: action.interval } : {}),
          ...(action.days !== undefined ? { days: [...new Set(action.days)].sort() } : {}),
          ...(action.time !== undefined ? { time: action.time } : {}),
          ...(action.deliveredBy !== undefined ? { deliveredBy: action.deliveredBy } : {}),
          ...(action.actions !== undefined ? { actions: action.actions } : {}),
          ...(action.homeProgram !== undefined ? { homeProgram: action.homeProgram } : {}),
          ...(action.notes !== undefined ? { notes: action.notes } : {}),
          ...(action.order !== undefined ? { order: action.order } : {}),
        };
        setE.ot = next;
        if (scheduleChange) {
          setP.frequency = next.interval
            ? `${intervalText(next.interval, next.days)}${next.sessions ? `, ${next.sessions} sessions` : ""}`
            : p.frequency;
          setP.duration = next.minutes ? `${next.minutes} minutes` : p.duration;
        }
        note =
          action.sessions !== undefined
            ? `Sessions planned: ${action.sessions ?? "not set"}`
            : action.actions !== undefined
              ? "Plan actions saved"
              : action.homeProgram !== undefined
                ? "Home program saved"
                : action.notes !== undefined
                  ? "Plan notes saved"
                  : "Plan details saved";
        break;
      }
      case "book-sessions": {
        if (!["Active", "Under Review"].includes(e.state))
          throw new UserFacingError("Sign the plan before booking its sessions.", 409);
        const o = { ...blankPlanOt(), ...e.ot };
        if (!o.sessions || !o.interval)
          throw new UserFacingError("Set the number of sessions and how often first.", 409);
        // Once a session is booked the series keeps the plan's first date, so a second booking
        // only fills the gaps in the same rhythm.
        const keep = Boolean(e.startDate) && (await planBookedCount(p)) > 0;
        const start = keep ? e.startDate : action.start;
        const res = await bookPlanSessions(u, p, {
          start,
          time: action.time,
          sessions: o.sessions,
          everyDays: everyDaysOf(o.interval),
          days: o.interval === "Weekly" ? (o.days ?? []) : [],
          minutes: o.minutes,
          telehealth: e.setting === "Telehealth",
          ownDates: keep,
        });
        note = bookingNote(res);
        // The first booking settles when the series starts, so the plan shows the dates booked.
        await col.updateOne(
          { _id: p._id },
          {
            ...(res.before === 0 && res.booked.length
              ? { $set: { startDate: start, ot: { ...o, time: action.time } } }
              : {}),
            $push: { timeline: { at: now, by: u.name, action: note, reason: "" } },
          },
        );
        await audit(u, `Plan ${e.ref}: ${note}`, client._id);
        return {
          ok: true,
          booked: res.booked.map((d) => d.toISOString()),
          moved: res.moved,
          skipped: res.skipped.map((x) => ({ at: x.at.toISOString(), reason: x.reason })),
        };
      }
      case "book-one": {
        if (!["Active", "Under Review"].includes(e.state))
          throw new UserFacingError("Sign the plan before booking its sessions.", 409);
        const o = { ...blankPlanOt(), ...e.ot };
        if (!o.sessions) throw new UserFacingError("Set the number of sessions first.", 409);
        const at = await bookOneSession(u, p, new Date(action.start), {
          sessions: o.sessions,
          minutes: o.minutes,
          telehealth: e.setting === "Telehealth",
        });
        note = `Booked one session for ${slotLabel(at)}, chosen from the free times offered`;
        await col.updateOne(
          { _id: p._id },
          { $push: { timeline: { at: now, by: u.name, action: note, reason: "" } } },
        );
        await audit(u, `Plan ${e.ref}: ${note}`, client._id);
        return { ok: true, booked: [at.toISOString()] };
      }
      case "move": {
        if (action.to === "Pending Review") {
          if (!cs)
            throw new UserFacingError("This service doesn't need a Clinical Lead review.", 409);
        }
        if (action.to === "Ready for Approval") {
          const left = blockersOf(p, { ...e, state: "Draft" }, client, cs).filter(
            (b) => !b.startsWith("Send for Clinical Lead"),
          );
          if (left.length)
            throw new UserFacingError(`Not ready: ${left.slice(0, 3).join(" ")}`, 409);
          if (cs && !e.coSign)
            throw new UserFacingError("Send it for Clinical Lead review first.", 409);
        }
        if (action.to === "Paused" && action.reason.length < 3)
          throw new UserFacingError("Give the hold reason.");
        if (action.to === "Discontinued" && action.reason.length < 3)
          throw new UserFacingError("Record the rationale for discontinuing.");
        moveTo(action.to);
        note = `${e.state} → ${action.to}`;
        reason = action.reason;
        break;
      }
      case "sign": {
        if (e.state !== "Ready for Approval")
          throw new UserFacingError("Validate the plan first (Ready for Approval).", 409);
        const left = blockersOf(p, { ...e, state: "Draft" }, client, cs);
        if (left.length)
          throw new UserFacingError(`Before signing: ${left.slice(0, 3).join(" ")}`, 409);
        moveTo("Active");
        setP.approved = { byName: u.name, at: now };
        for (const [gid, x] of Object.entries(e.goals))
          if (x.state === "Not Started")
            setE.goals = { ...(setE.goals ?? e.goals), [gid]: { ...x, state: "In Progress" } };
        if (e.supersedes) {
          // A newly signed version replaces the previous one, which stays read-only (AT-13).
          await col.updateOne(
            { _id: e.supersedes },
            {
              $set: { state: "Superseded" },
              $push: {
                timeline: {
                  at: now,
                  by: u.name,
                  action: `Superseded by version ${p.version}`,
                  reason: "",
                },
              },
            },
          );
          await db.plans.updateOne(
            { _id: e.supersedes },
            { $set: { status: "Discontinued", updatedAt: now } },
          );
        }
        await insertTask(u, {
          title: `Arrange agreed appointments: ${client.name} (${p.support}, ${p.frequency || "as planned"})`,
          category: "Scheduling",
          status: "New",
          priority: "Normal",
          urgentReason: "",
          team: "Scheduling",
          assigneeId: null,
          assigneeName: null,
          related: {
            kind: "Participant",
            ref: client.mrn ?? client.name,
            label: client.name,
            href: `/care/plans/${p._id.toHexString()}`,
          },
          clientId: client._id,
          referralId: null,
          appointmentId: null,
          participant: client.name,
          service: p.support,
          discipline,
          locationType: e.setting,
          dueAt: new Date(now.getTime() + 2 * 86_400_000),
          sla: "Standard",
          visibility: "Internal",
          source: "Rule",
          ruleCode: "AUT-06",
          ruleVersion: 1,
          idemKey: `plan-activated:${p._id.toHexString()}:v${p.version}`,
          restrictedNote: null,
          recordingHref: null,
          suggestion: false,
          scenario: null,
          checklist: [
            { label: "Book the agreed frequency" },
            { label: "Check service readiness and funding" },
          ],
          historyNote: `Plan ${e.ref} v${p.version} activated`,
        }).catch(() => undefined);
        await actionFollowUps(u, client, p, e, e.ot?.actions ?? [], discipline);
        note = `Signed and activated by ${u.name} (version ${p.version})`;
        bookOnSign = true;
        break;
      }
      case "review": {
        if (!["Active", "Under Review", "Paused"].includes(e.state))
          throw new UserFacingError("Only an active plan is reviewed.", 409);
        if (action.decision === "Continue" && !action.nextReviewDate)
          throw new UserFacingError("Set the next review date.");
        if (action.decision === "Revise") {
          await reviseVersion(u, p, e, action.notes);
          note = "Reviewed: revise (new draft version created)";
        } else {
          const to: PlanState =
            action.decision === "Continue"
              ? "Active"
              : action.decision === "Pause"
                ? "Paused"
                : action.decision === "Complete"
                  ? "Completed"
                  : "Discontinued";
          if (to !== e.state) moveTo(to);
          if (action.decision === "Continue") setP.reviewDate = action.nextReviewDate;
          note = `Reviewed: ${action.decision}`;
          if (to === "Completed" || to === "Discontinued") {
            await insertTask(u, {
              title: `Closure checks: ${client.name} (${p.support})`,
              category: "Care Coordination",
              status: "New",
              priority: "Normal",
              urgentReason: "",
              team: "Finance",
              assigneeId: null,
              assigneeName: null,
              related: {
                kind: "Participant",
                ref: client.mrn ?? client.name,
                label: client.name,
                href: `/care/plans/${p._id.toHexString()}`,
              },
              clientId: client._id,
              referralId: null,
              appointmentId: null,
              participant: client.name,
              service: p.support,
              discipline,
              locationType: null,
              dueAt: new Date(now.getTime() + 3 * 86_400_000),
              sla: "Standard",
              visibility: "Team Only",
              source: "Rule",
              ruleCode: "AUT-13",
              ruleVersion: 1,
              idemKey: null,
              restrictedNote: null,
              recordingHref: null,
              suggestion: false,
              scenario: null,
              checklist: [
                { label: "Check service records" },
                { label: "Close outstanding operational items" },
              ],
              historyNote: `Plan ${to.toLowerCase()}`,
            }).catch(() => undefined);
          }
        }
        await db.plans.updateOne(
          { _id: p._id },
          {
            $push: {
              reviews: {
                decision:
                  action.decision === "Pause"
                    ? "Continue"
                    : action.decision === "Complete"
                      ? "Discharge"
                      : action.decision === "Discontinue"
                        ? "Transfer"
                        : action.decision,
                notes: action.notes,
                byName: u.name,
                at: now,
              },
            },
          },
        );
        reason = action.notes;
        break;
      }
      case "revise": {
        if (!["Active", "Under Review", "Paused"].includes(e.state))
          throw new UserFacingError("Only a signed plan is revised.", 409);
        const nid = await reviseVersion(u, p, e, action.reason);
        note = "New draft version created";
        reason = action.reason;
        await col.updateOne(
          { _id: p._id },
          { $push: { timeline: { at: now, by: u.name, action: note, reason } } },
        );
        return { ok: true, id: nid };
      }
      case "decline": {
        // Case H: the participant declines; the decision and next steps are recorded.
        setE.informed = "Declined";
        setE.informedNotes = action.notes;
        if (!["Discontinued"].includes(e.state)) {
          setE.state = "Discontinued";
          setP.status = "Discontinued";
        }
        note = "Participant declined the proposed plan; closed without treatment";
        reason = action.notes;
        break;
      }
      case "share": {
        // A finished or replaced plan can still be shared, so the patient has it in their history.
        if (
          !["Active", "Under Review", "Completed", "Superseded", "Discontinued"].includes(e.state)
        )
          throw new UserFacingError("Share once the plan is signed and active.", 409);
        const allowed = new Set([
          "Participant",
          ...(client.contacts ?? [])
            .filter((c) => c.state === "Verified" && c.contactAllowed)
            .map((c) => `${c.name} (${c.role})`),
        ]);
        if (action.recipients.some((r) => !allowed.has(r)))
          throw new UserFacingError("Share only with verified, authorised recipients.", 409);
        setE.sharing = {
          shared: true,
          recipients: action.recipients,
          goalIds: action.goalIds,
          by: u.name,
          at: now,
          acknowledged: null,
        };
        note = `Shared ${action.goalIds.length} goal(s) with ${action.recipients.join(", ")}`;
        await notify([client.userId], {
          title: "Your treatment goals are ready to view",
          body: `${action.goalIds.length} goal${action.goalIds.length === 1 ? "" : "s"} for ${p.support.toLowerCase()}.`,
          href: "/mobile/patient",
        });
        break;
      }
      case "revoke":
        setE.sharing = { ...e.sharing, shared: false };
        note = "Sharing revoked";
        break;
      case "ai-goals": {
        const out = await aiGoals(p, client.name, action.notes);
        setE.aiGoals = { text: out, at: now };
        note = "AI drafted goal wording (needs your edit)";
        break;
      }
      case "ai-plan": {
        if (signedLocked)
          throw new UserFacingError("A signed plan isn't redrafted. Use Revise first.", 409);
        // The source assessment: the one this plan cites, or the latest signed one for the service.
        const source =
          (e.sources.length
            ? await db.assessments.findOne({ _id: e.sources[0] })
            : await db.assessments.findOne(
                {
                  clientId: p.clientId,
                  support: p.support,
                  status: { $in: ["Signed", "Amended"] },
                },
                { sort: { createdAt: -1 } },
              )) ?? null;
        const draft = await aiPlanDraft(p, client, source, action.notes);
        const start = e.startDate || now.toISOString().slice(0, 10);
        const addDays = (n: number) =>
          new Date(Date.parse(`${start}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
        const goals = draft.goals.map((g) => ({ ...g, id: randomUUID() as string }));
        setP.goals = goals.map((g) => ({
          id: g.id,
          description: g.description,
          domain: g.category,
          measure: "Observation",
          baseline: g.baseline,
          target: g.target,
          current: g.baseline,
          status: "Active",
          rationale: g.why,
          history: [],
        }));
        setE.goals = Object.fromEntries(
          goals.map((g) => [
            g.id,
            {
              ...defaultGoalExt({
                id: g.id,
                description: g.description,
                domain: g.category,
                measure: "Observation",
                baseline: g.baseline,
                target: g.target,
                current: g.baseline,
                status: "Active",
                rationale: g.why,
                history: [],
              }),
              title: g.title,
              ownership: "Shared decision" as const,
              priority: g.priority,
              horizon: g.weeks <= 12 ? ("Short-term" as const) : ("Medium-term" as const),
              type: "Observation" as const,
              direction: "Descriptive" as const,
              context: g.why,
              reviewFrequency: "Every 4 sessions" as const,
              targetDate: addDays(g.weeks * 7),
              state: "Not Started" as const,
            },
          ]),
        );
        setE.interventions = draft.interventions
          .map((i) => ({
            id: randomUUID(),
            name: i.name,
            goalIds: i.goals
              .map((n) => goals[n - 1]?.id)
              .filter((x): x is string => typeof x === "string"),
            rationale: i.why,
            mode: (e.setting === "Telehealth"
              ? "Telehealth"
              : "In person") as InterventionDto["mode"],
            sessionsPerWeek: i.sessionsPerWeek,
            minutes: i.minutes,
            weeks: draft.weeks,
            dosage: {
              sets: "",
              reps: "",
              distance: "",
              time: "",
              resistance: "",
              assistance: "",
              prompts: "",
            },
            home: i.homeProgram
              ? {
                  activity: i.homeProgram,
                  instructions: "",
                  frequency: "",
                  equipment: "",
                  carer: "",
                }
              : null,
            precautions: "",
            stopCriteria: "",
            status: "Planned" as const,
          }))
          .filter((i) => i.goalIds.length > 0);
        setP.interventions = (setE.interventions ?? []).map((x) => x.name).join("; ");
        if (!p.indication.trim() && draft.rationale) setP.indication = draft.rationale;
        if (!p.frequency.trim()) setP.frequency = draft.frequency;
        if (!p.duration?.trim()) setP.duration = `${draft.weeks} weeks`;
        if (!p.reviewDate) setP.reviewDate = addDays(Math.min(draft.weeks, 8) * 7);
        if (!e.startDate) setE.startDate = start;
        if (!e.sources.length && source) setE.sources = [source._id];
        setE.aiPlan = {
          at: now,
          goals: goals.length,
          interventions: setE.interventions?.length ?? 0,
        };
        note = `AI drafted ${goals.length} goals and ${setE.interventions?.length ?? 0} interventions (needs your review)`;
        break;
      }
      case "ai-progress": {
        const out = await aiProgress(p, e);
        setE.aiProgress = { ...out, at: now };
        note = "AI progress summary drafted";
        break;
      }
    }
  }
  if (Object.keys(setP).length)
    await db.plans.updateOne({ _id: p._id }, { $set: { ...setP, updatedAt: now } });
  await col.updateOne(
    { _id: p._id },
    { $set: setE, $push: { timeline: { at: now, by: u.name, action: note, reason } } },
  );
  await audit(u, `Plan ${e.ref}: ${note}`, client._id);
  const { users } = await collections();
  await publish(
    (
      await users
        .find({ role: { $in: ["admin", "therapist"] } }, { projection: { _id: 1 } })
        .toArray()
    ).map((x) => x._id),
    "care",
    { clientId: client._id.toHexString(), plan: p._id.toHexString() },
  );
  if (bookOnSign) return { ok: true, ...(await bookSigned(u, p, { ...e, ...setE })) };
  return { ok: true };
}

const everyDaysOf = (interval: string) =>
  interval === "Fortnightly" ? 14 : interval === "Monthly" ? 28 : 7;

/** "Booked 6 sessions (1 moved); 2 need a time", or why nothing was booked. */
function bookingNote(res: { booked: Date[]; moved: number; skipped: unknown[] }) {
  const n = res.booked.length;
  if (!n && !res.skipped.length) return "Nothing to book: every planned session is booked";
  return [
    `Booked ${n} session${n === 1 ? "" : "s"}${res.moved ? ` (${res.moved} at a nearby time)` : ""}`,
    res.skipped.length ? `${res.skipped.length} need a time` : "",
  ]
    .filter(Boolean)
    .join("; ");
}

async function planBookedCount(p: PlanDoc) {
  const db = await collections();
  return db.appointments.countDocuments({
    ...(await planVisits(p)),
    status: { $nin: ["cancelled", "late-cancelled", "rescheduled"] },
  });
}

/**
 * What booking the plan's sessions would do, for the plan's schedule and the Book card: the
 * start dates the chosen weekday offers and each session still to book. Read only.
 */
export async function planBookingPreview(
  u: UserDoc,
  id: ObjectId,
  q: { day: number | null; time: string; start: string },
): Promise<BookingPreview | null> {
  const { p, discipline } = await load(id);
  const v = viewOf(u, p, discipline);
  if (v === "none" || v === "status") throw new UserFacingError("Plan not found.", 404);
  const e = await extFor(p);
  const o = { ...blankPlanOt(), ...e.ot };
  if (!o.sessions || !o.interval) return null;
  const weekly = o.interval === "Weekly" ? (o.days ?? []) : [];
  const own = /^\d{4}-\d{2}-\d{2}$/.test(e.startDate)
    ? new Date(`${e.startDate}T00:00:00Z`).getUTCDay()
    : null;
  const day = q.day ?? o.days?.[0] ?? own ?? 1;
  const booked = (await planBookedCount(p)) > 0;
  return previewPlanSessions(p, {
    day,
    time: q.time || o.time || "10:00",
    // A day other than the plan's own starts afresh on that day.
    start: booked ? e.startDate : q.start || (q.day === null || q.day === own ? e.startDate : ""),
    sessions: o.sessions,
    everyDays: everyDaysOf(o.interval),
    days: q.day !== null && o.interval === "Weekly" ? [q.day] : weekly,
    minutes: o.minutes,
    telehealth: e.setting === "Telehealth",
    booked,
  });
}

/**
 * Books a just-signed plan's sessions from the schedule agreed in the draft: the first date, the
 * weekday for weekly sessions, the time and the length. A booking problem never undoes the
 * signature: the plan stays signed and the dates still to book are reported.
 */
async function bookSigned(u: UserDoc, p: PlanDoc, e: PlanExtDoc) {
  const o = { ...blankPlanOt(), ...e.ot };
  if (!o.sessions || !o.interval || !e.startDate || !o.time)
    return { booked: [] as string[], skipped: [] as string[], bookingNote: "" };
  try {
    const res = await bookPlanSessions(u, p, {
      start: e.startDate,
      time: o.time,
      sessions: o.sessions,
      everyDays: everyDaysOf(o.interval),
      days: o.interval === "Weekly" ? (o.days ?? []) : [],
      minutes: o.minutes,
      telehealth: e.setting === "Telehealth",
      ownDates: true,
    });
    const note = `${bookingNote(res)} on signing`;
    const col = await exts();
    await col.updateOne(
      { _id: p._id },
      { $push: { timeline: { at: new Date(), by: u.name, action: note, reason: "" } } },
    );
    return {
      booked: res.booked.map((d) => d.toISOString()),
      moved: res.moved,
      skipped: res.skipped.map((x) => ({ at: x.at.toISOString(), reason: x.reason })),
      bookingNote: "",
    };
  } catch (err) {
    return {
      booked: [] as string[],
      skipped: [] as string[],
      bookingNote:
        err instanceof UserFacingError ? err.message : "The sessions couldn't be booked.",
    };
  }
}

async function reviseVersion(u: UserDoc, p: PlanDoc, e: PlanExtDoc, reason: string) {
  const db = await collections();
  const open = await db.plans.findOne({
    clientId: p.clientId,
    needId: p.needId,
    version: p.version + 1,
  });
  if (open) return open._id.toHexString();
  const now = new Date();
  const copy: PlanDoc = {
    ...p,
    _id: new ObjectId(),
    version: p.version + 1,
    status: "Draft",
    approved: null,
    reviews: [],
    createdAt: now,
    updatedAt: now,
  };
  await db.plans.insertOne(copy);
  const ne: PlanExtDoc = {
    ...e,
    _id: copy._id,
    ref: e.ref,
    state: "Draft",
    planType: "Revised",
    coSign: null,
    supersedes: p._id,
    sharing: { ...e.sharing, shared: false },
    timeline: [
      {
        at: now,
        by: u.name,
        action: `Version ${copy.version} drafted from version ${p.version}`,
        reason,
      },
    ],
    aiGoals: null,
    aiProgress: null,
  };
  await (await exts()).insertOne(ne);
  return copy._id.toHexString();
}

/** A review's decision for one goal, as it changes the next version of the plan. */
export type GoalChange = {
  goalId: string;
  decision: string;
  measured: string;
  wording: string;
  target: string;
  by: string;
};

/**
 * Carries a review's decisions into the draft made from the reviewed plan. Only a draft is touched,
 * and applying the same decisions twice gives the same draft.
 */
export async function carryReview(u: UserDoc, id: ObjectId, changes: GoalChange[]) {
  const db = await collections();
  const col = await exts();
  const [plan, ext] = await Promise.all([db.plans.findOne({ _id: id }), col.findOne({ _id: id })]);
  if (!plan || !ext || ext.state !== "Draft") return;
  const now = new Date();
  const goals = { ...ext.goals };
  const next = plan.goals.map((g) => {
    const c = changes.find((x) => x.goalId === g.id);
    if (!c) return g;
    const x = goals[g.id] ?? defaultGoalExt(g);
    const carried = { ...g, baseline: c.measured || g.baseline };
    if (c.decision === "Modify") {
      goals[g.id] = {
        ...x,
        title: c.wording ? c.wording.slice(0, 120) : x.title,
        targetDate: c.by || x.targetDate,
      };
      return {
        ...carried,
        description: c.wording || g.description,
        target: c.target || g.target,
      };
    }
    if (c.decision === "Achieved" || c.decision === "Stop") {
      const reason = c.decision === "Achieved" ? "Achieved at review" : "Stopped at review";
      goals[g.id] = {
        ...x,
        state: c.decision === "Achieved" ? "Achieved" : "Discontinued",
        achievedBy: c.decision === "Achieved" ? u.name : x.achievedBy,
        closure: { reason, note: c.wording, by: u.name, at: now },
      };
      return g;
    }
    return carried;
  });
  await db.plans.updateOne({ _id: id }, { $set: { goals: next, updatedAt: now } });
  await col.updateOne({ _id: id }, { $set: { goals } });
}

/* ------------------------------------------------------------------ AI (section 12) */

async function aiGoals(p: PlanDoc, name: string, notes: string) {
  try {
    const out = await generateJson("plan-goals", {
      system:
        "You help an allied health clinician word treatment goals. Turn their notes into 2-4 draft SMART goal statements in plain words, using the participant's priorities. Do not invent baselines, targets, numbers, doses or diagnoses: leave a [baseline] or [target] placeholder where the clinician must decide. The clinician edits and approves every goal.",
      user: `Participant: ${name}. Service: ${p.support}.\nClinician notes:\n${notes}`,
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["goals"],
        properties: { goals: { type: "array", items: { type: "string" } } },
      },
      schemaName: "plan_goals",
      maxTokens: 700,
    });
    return (JSON.parse(out.text) as { goals: string[] }).goals
      .map((g, i) => `${i + 1}. ${g}`)
      .join("\n");
  } catch (error) {
    rethrowDisabled(error);
    if (error instanceof AiError)
      throw new UserFacingError(`AI isn't available right now: ${error.message}`, 409);
    throw new UserFacingError("The AI answer couldn't be read. Try again.", 409);
  }
}

type DraftGoal = {
  title: string;
  description: string;
  category: (typeof goalCategories)[number];
  priority: "High" | "Medium" | "Low";
  baseline: string;
  target: string;
  weeks: number;
  why: string;
};

/**
 * A whole draft plan from the signed assessment: goals worded with the participant's own priorities,
 * baselines taken from the findings, and the interventions for each. The clinician checks it all
 * before signing; nothing here is a clinical decision on its own.
 */
async function aiPlanDraft(
  p: PlanDoc,
  client: ClientDoc,
  source: { findings: string; _id: ObjectId } | null,
  notes: string,
) {
  const db = await collections();
  const [referral, ext] = await Promise.all([
    db.referrals.findOne(
      { clientId: p.clientId },
      { sort: { createdAt: -1 }, projection: { data: 1 } },
    ),
    source
      ? db.db
          .collection<{
            observations: {
              domain: string;
              notes: string;
              performance: string;
              accepted: boolean;
            }[];
          }>("assessExt")
          .findOne({ _id: source._id }, { projection: { observations: 1 } })
      : null,
  ]);
  const facts = [
    ...(notes.trim() ? [`[clinician notes] ${notes.trim()}`] : []),
    ...(source ? [`[assessment report] ${source.findings}`] : []),
    ...(ext?.observations ?? [])
      .filter((o) => o.accepted)
      .map((o) => `[assessment finding: ${o.domain}] ${o.notes} (ability: ${o.performance})`),
    ...(referral?.data
      ? [
          `[referral goals] ${referral.data.goals || "none given"}`,
          `[referral diagnosis] ${referral.data.clinical.diagnosis || "not given"}`,
        ]
      : []),
    ...(client.precautions ? [`[precaution] ${client.precautions}`] : []),
  ];
  try {
    const out = await generateJson("plan-draft", {
      system: [
        "You are an experienced allied health clinician drafting a treatment plan for a colleague to check and sign.",
        "Write 2 to 4 SMART goals in plain words, centred on what the participant wants (their referral goals) and the problems the assessment found. Each goal says who will do what, how well and by when.",
        "Keep each baseline and target under 100 characters. Baseline: the current level, taken only from the assessment facts (quote them briefly). Target: the realistic level to reach. Never invent a measurement, score or number the facts don't give; describe levels in words instead (for example 'showers with supervision' to 'showers independently with a rail').",
        "Then the interventions: 1 to 2 per goal, named concretely (for example 'Bathroom equipment prescription: shower chair and rail'), each linked by number to its goals, with sessions per week, minutes per session and an optional home program.",
        "Also give a one-paragraph clinical rationale, the visit frequency (for example 'Weekly') and the plan length in weeks.",
        "Stay within the service's own discipline. Never recommend food or fluid textures, swallowing techniques, medicines or diets; where those matter, the intervention is a referral to the right discipline.",
        "Use only the facts given. Never diagnose. The clinician edits and signs.",
      ].join(" "),
      user: JSON.stringify({
        participant: client.name,
        service: `${p.support}`,
        categories: goalCategories,
        facts,
      }),
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["rationale", "frequency", "weeks", "goals", "interventions"],
        properties: {
          rationale: { type: "string" },
          frequency: { type: "string" },
          weeks: { type: "integer" },
          goals: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: [
                "title",
                "description",
                "category",
                "priority",
                "baseline",
                "target",
                "weeks",
                "why",
              ],
              properties: {
                title: { type: "string" },
                description: { type: "string" },
                category: { type: "string", enum: [...goalCategories] },
                priority: { type: "string", enum: ["High", "Medium", "Low"] },
                baseline: { type: "string" },
                target: { type: "string" },
                weeks: { type: "integer" },
                why: { type: "string" },
              },
            },
          },
          interventions: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "goals", "why", "sessionsPerWeek", "minutes", "homeProgram"],
              properties: {
                name: { type: "string" },
                goals: { type: "array", items: { type: "integer" } },
                why: { type: "string" },
                sessionsPerWeek: { type: "number" },
                minutes: { type: "integer" },
                homeProgram: { type: "string" },
              },
            },
          },
        },
      },
      schemaName: "plan_draft",
      maxTokens: 2600,
    });
    const d = JSON.parse(out.text) as {
      rationale: string;
      frequency: string;
      weeks: number;
      goals: DraftGoal[];
      interventions: {
        name: string;
        goals: number[];
        why: string;
        sessionsPerWeek: number;
        minutes: number;
        homeProgram: string;
      }[];
    };
    // Cut at a word, never mid-word, when a field runs long.
    const clip = (s: string, n: number) => {
      const x = s.trim();
      if (x.length <= n) return x;
      const cut = x.slice(0, n - 1);
      return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), n / 2)).trimEnd()}…`;
    };
    const goals = d.goals.slice(0, 4).map((g) => ({
      title: clip(g.title, 120),
      description: clip(g.description, 600),
      category: goalCategories.includes(g.category) ? g.category : ("Other" as const),
      priority: g.priority,
      baseline: clip(g.baseline, 120) || "Not yet measured",
      target: clip(g.target, 120),
      weeks: Math.min(52, Math.max(2, Math.round(g.weeks) || 8)),
      why: clip(g.why, 300),
    }));
    if (!goals.length)
      throw new UserFacingError("AI couldn't draft goals from the record yet.", 409);
    return {
      rationale: clip(d.rationale, 3000),
      frequency: clip(d.frequency, 60) || "Weekly",
      weeks: Math.min(52, Math.max(2, Math.round(d.weeks) || 8)),
      goals,
      interventions: d.interventions.slice(0, 8).map((i) => ({
        name: clip(i.name, 160),
        goals: i.goals.filter((n) => n >= 1 && n <= goals.length),
        why: clip(i.why, 600),
        sessionsPerWeek: Math.min(14, Math.max(0, i.sessionsPerWeek || 1)),
        minutes: Math.min(480, Math.max(0, Math.round(i.minutes) || 60)),
        homeProgram: clip(i.homeProgram, 200),
      })),
    };
  } catch (error) {
    if (error instanceof UserFacingError) throw error;
    rethrowDisabled(error);
    if (error instanceof AiError)
      throw new UserFacingError(`AI isn't available right now: ${error.message}`, 409);
    throw new UserFacingError("The AI answer couldn't be read. Try again.", 409);
  }
}

async function aiProgress(p: PlanDoc, e: PlanExtDoc) {
  const facts = p.goals.flatMap((g, gi) => {
    const x = e.goals[g.id] ?? defaultGoalExt(g);
    return [
      `[G${gi + 1}] ${x.title}: ${x.type}, ${x.direction}, baseline ${g.baseline} ${x.unit}, target ${g.target} ${x.unit}, status ${x.state}`,
      ...x.points.map(
        (pt, pi) =>
          `[G${gi + 1}.${pi + 1}] ${pt.date.toISOString().slice(0, 10)} ${pt.value} ${x.unit} (${pt.source}; ${pt.context})`,
      ),
      ...g.history.map(
        (h, hi) =>
          `[G${gi + 1}.S${hi + 1}] ${h.at.toISOString().slice(0, 10)} ${h.value} (signed session note)`,
      ),
    ];
  });
  try {
    const out = await generateJson("plan-progress", {
      system:
        "Summarise progress against each goal from the documented measurements only, citing the bracketed tags. It is not a recovery score. Do not compare measurements taken with different methods or units, do not compute percentages for categorical goals, and flag thin or non-comparable data as cautions. The clinician interprets and approves.",
      user: facts.join("\n"),
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["summary", "cautions"],
        properties: {
          summary: { type: "string" },
          cautions: { type: "array", items: { type: "string" } },
        },
      },
      schemaName: "plan_progress",
      maxTokens: 900,
    });
    const parsed = JSON.parse(out.text) as { summary: string; cautions: string[] };
    return { text: parsed.summary, cautions: parsed.cautions.slice(0, 5) };
  } catch (error) {
    rethrowDisabled(error);
    if (error instanceof AiError)
      throw new UserFacingError(`AI isn't available right now: ${error.message}`, 409);
    throw new UserFacingError("The AI answer couldn't be read. Try again.", 409);
  }
}
