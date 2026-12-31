import { z } from "zod";
import type { Program } from "./program";

/**
 * Module 13: treatment plans and goals. Plans turn approved assessment findings and participant
 * priorities into goals, interventions and reviews. Nothing here prescribes: the clinician sets
 * every target, dose and decision, and signed versions never change in place.
 */

export const planStates = [
  "Not Started",
  "Draft",
  "Pending Review",
  "Ready for Approval",
  "Active",
  "Under Review",
  "Paused",
  "Superseded",
  "Completed",
  "Discontinued",
] as const;
export type PlanState = (typeof planStates)[number];

/** Section 3: only these moves are allowed. */
export const planMoves: Record<PlanState, readonly PlanState[]> = {
  "Not Started": ["Draft"],
  Draft: ["Pending Review", "Ready for Approval", "Discontinued"],
  "Pending Review": ["Draft", "Ready for Approval"],
  "Ready for Approval": ["Draft", "Active", "Pending Review"],
  Active: ["Under Review", "Paused", "Superseded", "Completed", "Discontinued"],
  "Under Review": ["Active", "Paused", "Superseded", "Completed", "Discontinued"],
  Paused: ["Active", "Under Review", "Completed", "Discontinued"],
  Superseded: [],
  Completed: [],
  Discontinued: [],
};

export const planTypes = [
  "Initial",
  "Revised",
  "Maintenance",
  "Transitional",
  "Discharge planning",
] as const;
export const settings = [
  "Home",
  "School",
  "Daycare",
  "Day Program",
  "Community",
  "Telehealth",
  "Mixed",
] as const;
export const informedStates = [
  "Agreed",
  "Declined",
  "Pending",
  "Capacity / representative review",
] as const;
export const goalCategories = [
  "Self-care",
  "Mobility",
  "Communication",
  "Cognition",
  "Participation",
  "Behavioural health",
  "Exercise",
  "Nutrition",
  "Continence",
  "Wound/skin",
  "Home environment",
  "Equipment",
  "Other",
] as const;
export const ownerships = ["Participant", "Clinician", "Shared decision"] as const;
export const goalPriorities = ["High", "Medium", "Low"] as const;
export const horizons = ["Short-term", "Medium-term", "Long-term", "Not specified"] as const;
export const measureTypes = [
  "Numeric",
  "Ordinal",
  "Categorical",
  "Time",
  "Frequency",
  "Observation",
  "Validated instrument",
  "Narrative",
] as const;
export const directions = [
  "Increase",
  "Decrease",
  "Maintain",
  "Meet threshold",
  "Descriptive",
] as const;
export const reviewFrequencies = [
  "Every session",
  "Every 4 sessions",
  "Every 8 sessions",
  "By date",
  "Clinician judgement",
] as const;
export const goalStates = [
  "Not Started",
  "In Progress",
  "Achieved",
  "Partially Achieved",
  "Not Achieved",
  "On Hold",
  "Revised",
  "Discontinued",
] as const;
export type GoalState = (typeof goalStates)[number];
export const barrierTypes = [
  "Environmental",
  "Health",
  "Attendance",
  "Resources",
  "Carer",
  "Equipment",
  "Other",
] as const;
export const closures = [
  "Met",
  "Partially met",
  "Not met",
  "No longer relevant",
  "Discontinued",
  "Unassessable",
] as const;
export const activityStates = [
  "Planned",
  "Active",
  "Completed",
  "Paused",
  "Replaced",
  "Discontinued",
] as const;
export const deliveryModes = ["In person", "Telehealth", "Home program", "Group", "Mixed"] as const;
export const reviewDecisions13 = [
  "Continue",
  "Revise",
  "Pause",
  "Complete",
  "Discontinue",
] as const;

/** Units a numeric goal can use; categories never get a percentage (AT-21, AT-24). */
export const units = [
  "m",
  "s",
  "min",
  "reps",
  "kg",
  "degrees",
  "%",
  "/10",
  "times/week",
  "steps",
  "words",
  "accuracy %",
  "cm",
  "mm",
] as const;

/**
 * Progress towards a numeric target as a share of the intended change. Only for numeric, time or
 * frequency goals that increase or decrease; never a recovery score (section 6).
 */
export function progressShare(g: {
  type: string;
  direction: string;
  baseline: string;
  target: string;
  current: string;
}) {
  if (!["Numeric", "Time", "Frequency"].includes(g.type)) return null;
  if (g.direction !== "Increase" && g.direction !== "Decrease") return null;
  const b = Number(g.baseline);
  const t = Number(g.target);
  const c = Number(g.current);
  if (![b, t, c].every(Number.isFinite) || t === b) return null;
  const share = (c - b) / (t - b);
  return Math.max(-1, Math.min(1.5, share));
}

/* ------------------------------------------------------------------ DTOs */

export type MeasurementPoint = {
  value: string;
  date: string;
  source: string;
  context: string;
  by: string;
};
export type GoalDto = {
  id: string;
  title: string;
  description: string;
  category: string;
  ownership: string;
  priority: string;
  horizon: string;
  horizonReason: string;
  type: string;
  direction: string;
  baseline: string;
  target: string;
  current: string;
  unit: string;
  instrument: string;
  context: string;
  reviewFrequency: string;
  targetDate: string;
  state: GoalState;
  holdReason: string;
  barriers: { type: string; note: string }[];
  closure: { reason: string; note: string; by: string; at: string } | null;
  achievedBy: string | null;
  interpretation: string;
  points: MeasurementPoint[];
  share: number | null;
  shared: boolean;
  /** What each goal attainment level looks like, -2 to +2, in the therapist's words. */
  gas: GasText;
  timeframe: string;
  /** The assessment activity the baseline was measured on; that baseline is then fixed. */
  sourceItem: string;
};
export type GasText = Record<"-2" | "-1" | "0" | "1" | "2", string>;
export const blankGas = (): GasText => ({ "-2": "", "-1": "", "0": "", "1": "", "2": "" });

/** The unified OT flow's plan details: sessions typed in by the therapist, actions and home program. */
export type PlanOtDto = {
  sessions: number | null;
  minutes: number | null;
  interval: string;
  /** Weekdays (0 Sunday to 6 Saturday) for weekly sessions; empty means the first session's day. */
  days?: number[];
  /** Start time of every session, "HH:MM"; the sessions are booked when the plan is signed. */
  time?: string;
  deliveredBy: string[];
  actions: {
    id: string;
    text: string;
    owner: string;
    due?: string;
    goalId?: string;
    status?: "Done";
  }[];
  homeProgram: string[];
  notes: string;
  order: string[];
};
export type InterventionDto = {
  id: string;
  name: string;
  goalIds: string[];
  rationale: string;
  mode: string;
  sessionsPerWeek: number;
  minutes: number;
  weeks: number;
  dosage: {
    sets: string;
    reps: string;
    distance: string;
    time: string;
    resistance: string;
    assistance: string;
    prompts: string;
  };
  home: {
    activity: string;
    instructions: string;
    frequency: string;
    equipment: string;
    carer: string;
  } | null;
  precautions: string;
  stopCriteria: string;
  status: string;
};
export type PlanTimeline = { at: string; by: string; action: string; reason: string };

export type PlanFullDto = {
  id: string;
  ref: string;
  clientId: string;
  participant: string;
  participantId: string;
  needId: string;
  support: string;
  discipline: string;
  clinician: string;
  state: PlanState;
  version: number;
  planType: string;
  rationale: string;
  priorities: string;
  setting: string;
  startDate: string;
  reviewDate: string;
  expectedEnd: string;
  informed: string;
  informedNotes: string;
  precautions: string;
  riskAcknowledged: boolean;
  frequency: string;
  duration: string;
  sources: {
    id: string;
    ref: string;
    support: string;
    status: string;
    author: string;
    date: string;
  }[];
  noAssessmentReason: string;
  goals: GoalDto[];
  interventions: InterventionDto[];
  blockers: string[];
  coSign: { required: boolean; by: string | null; at: string | null };
  signed: { by: string; at: string } | null;
  sharing: {
    shared: boolean;
    recipients: string[];
    goalIds: string[];
    by: string | null;
    at: string | null;
    acknowledged: string | null;
  };
  versions: { id: string; version: number; state: PlanState; signedAt: string | null }[];
  timeline: PlanTimeline[];
  reviews: { decision: string; notes: string; by: string; at: string }[];
  aiGoals: { text: string; at: string } | null;
  /** When AI last drafted the goals and interventions; the clinician checks them before signing. */
  aiPlan: { at: string; goals: number; interventions: number } | null;
  aiProgress: { text: string; cautions: string[]; at: string } | null;
  ot: PlanOtDto;
  /** Sessions booked from this plan. */
  booked: number;
  /** What the printed plan says about the patient and who signs it. */
  patient: {
    dateOfBirth: string | null;
    suburb: string;
    program: string;
    referrer: string;
    gp: string;
  };
  registration: { body: string; number: string } | null;
  contacts: string[];
  restricted: boolean;
  canEdit: boolean;
  /** Signed, so its therapist may choose what the patient sees, even after it ended. */
  canShare: boolean;
  canCoSign: boolean;
  view: "clinical" | "status";
  moves: PlanState[];
};

/** A session booked from a plan, with the goal attainment ratings its note recorded. */
export type PlanSessionRow = {
  id: string;
  ref: string;
  start: string;
  end: string;
  modality: string;
  attendance: string;
  record: string;
  /** Goal id to GAS level (-2 to +2), from the session's goal ratings. */
  gas: Record<string, number>;
  /** Goal id to the figure measured in the session, in the goal's own unit. */
  results: Record<string, string>;
  /** The patient arrived late. */
  late: boolean;
  /** How the home program went, as recorded on the note step. */
  home: string;
  note: string;
  recording: string;
};

/** How a session's goal rating is stored: an ordinal result on the "GAS" unit. */
export const GAS_UNIT = "GAS";

export type PlanRow = {
  id: string | null;
  ref: string;
  clientId: string;
  participant: string;
  participantId: string;
  needId: string;
  support: string;
  discipline: string;
  clinician: string;
  /** The program it is counted under, as visits are. */
  program: Program;
  state: PlanState;
  version: number;
  goals: number;
  achieved: number;
  reviewDate: string;
  reviewOverdue: boolean;
  shared: boolean;
  restricted: boolean;
  updatedAt: string;
  /** Sessions the plan sets out, 0 when not set yet. */
  planned: number;
  /** The OT assessment whose workspace holds this plan, null when there is none. */
  assessmentId: string | null;
};

/** Where a plan opens: its OT workspace's plan tab, or the standalone plan page for the rest. */
export const planHref = (x: Pick<PlanRow, "id" | "assessmentId">) =>
  x.assessmentId
    ? `/therapist/assessments/${x.assessmentId}?tab=plan`
    : `/therapist/plans/${x.id ?? ""}`;

/**
 * One date still to book, as the therapist's diary takes it: at the usual time, moved to the
 * nearest free time, or not placed, with the reason and free times to choose from instead.
 */
export type BookingSlot = {
  wanted: string;
  start: string | null;
  state: "usual" | "moved" | "conflict";
  reason: string;
  alternatives: string[];
};

/** A date the series could start on, with why it can't when it can't. */
export type StartOption = { date: string; ok: boolean; reason: string };

/** What booking a plan's sessions would do, worked out before anything is booked. */
export type BookingPreview = {
  day: number;
  time: string;
  /** The weekdays the plan's therapist works, as Date.getUTCDay (0 Sunday). */
  workDays: number[];
  starts: StartOption[];
  /** The first date the dates below are worked out from. */
  start: string;
  /** True once a session is booked: the series then keeps its first date. */
  fixedStart: boolean;
  left: number;
  slots: BookingSlot[];
};

/* ------------------------------------------------------------------ actions */

const t = (n: number) => z.string().trim().max(n);
const day = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);
export const goalInput = z.object({
  id: t(60).optional(),
  title: t(120).min(3, "Give the goal a short title"),
  description: t(600).min(10, "Describe the functional outcome"),
  category: z.enum(goalCategories),
  ownership: z.enum(ownerships),
  priority: z.enum(goalPriorities),
  horizon: z.enum(horizons),
  horizonReason: t(300),
  type: z.enum(measureTypes),
  direction: z.enum(directions),
  baseline: t(120),
  target: t(120),
  unit: t(60),
  sourceItem: t(160).optional(),
  instrument: t(120),
  context: t(300),
  reviewFrequency: z.enum(reviewFrequencies),
  targetDate: day,
  baselineAlternative: t(300),
});
export const interventionInput = z.object({
  id: t(60).optional(),
  name: t(160).min(3),
  goalIds: z.array(t(60)).min(1, "Link the intervention to at least one goal"),
  rationale: t(600),
  mode: z.enum(deliveryModes),
  sessionsPerWeek: z.number().min(0).max(14),
  minutes: z.number().int().min(0).max(480),
  weeks: z.number().int().min(0).max(104),
  dosage: z.object({
    sets: t(20),
    reps: t(20),
    distance: t(20),
    time: t(20),
    resistance: t(40),
    assistance: t(80),
    prompts: t(80),
  }),
  home: z
    .object({
      activity: t(200),
      instructions: t(800),
      frequency: t(80),
      equipment: t(160),
      carer: t(200),
    })
    .nullable(),
  precautions: t(600),
  stopCriteria: t(400),
  status: z.enum(activityStates),
});

export const planActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("header"),
    planType: z.enum(planTypes),
    rationale: t(3000),
    priorities: t(1500),
    setting: z.enum(settings),
    startDate: day,
    reviewDate: day,
    expectedEnd: day,
    informed: z.enum(informedStates),
    informedNotes: t(800),
    riskAcknowledged: z.boolean(),
    frequency: t(120),
    duration: t(120),
    noAssessmentReason: t(400),
  }),
  z.object({ type: z.literal("goal"), goal: goalInput }),
  z.object({
    type: z.literal("goal-state"),
    goalId: t(60),
    state: z.enum(goalStates),
    reason: t(600),
    confirm: z.boolean(),
  }),
  z.object({
    type: z.literal("goal-close"),
    goalId: t(60),
    reason: z.enum(closures),
    note: t(600),
  }),
  z.object({
    type: z.literal("barrier"),
    goalId: t(60),
    barrier: z.enum(barrierTypes),
    note: t(300),
  }),
  z.object({
    type: z.literal("measure"),
    goalId: t(60),
    value: t(60).min(1),
    source: z.enum([
      "Signed session note",
      "Direct observation",
      "Participant report",
      "Carer report",
      "Validated instrument",
    ]),
    context: t(300),
    interpretation: t(800),
  }),
  z.object({ type: z.literal("intervention"), intervention: interventionInput }),
  z.object({ type: z.literal("move"), to: z.enum(planStates), reason: t(800) }),
  z.object({ type: z.literal("co-sign"), note: t(600) }),
  z.object({ type: z.literal("sign") }),
  z.object({
    type: z.literal("review"),
    decision: z.enum(reviewDecisions13),
    notes: t(3000).min(5, "Write the review notes"),
    nextReviewDate: day,
  }),
  z.object({
    type: z.literal("revise"),
    reason: t(600).min(5, "Say why the plan is being revised"),
  }),
  z.object({
    type: z.literal("decline"),
    notes: t(1500).min(10, "Record the discussion and decision"),
  }),
  z.object({
    type: z.literal("share"),
    recipients: z.array(t(120)).min(1, "Choose an authorised recipient"),
    goalIds: z.array(t(60)).min(1, "Choose the goals to share"),
  }),
  z.object({ type: z.literal("revoke") }),
  z.object({ type: z.literal("ai-goals"), notes: t(3000).min(10, "Write your notes first") }),
  z.object({ type: z.literal("ai-plan"), notes: t(3000).default("") }),
  z.object({ type: z.literal("ai-progress") }),
  z.object({
    type: z.literal("goal-gas"),
    goalId: t(60),
    gas: z.object({ "-2": t(200), "-1": t(200), "0": t(200), "1": t(200), "2": t(200) }),
    timeframe: t(60),
  }),
  z.object({ type: z.literal("goal-remove"), goalId: t(60) }),
  z.object({ type: z.literal("intervention-remove"), id: t(60) }),
  z.object({
    type: z.literal("ot-plan"),
    sessions: z.number().int().min(1).max(60).nullable().optional(),
    minutes: z.number().int().min(15).max(240).nullable().optional(),
    interval: z.enum(["", "Weekly", "Fortnightly", "Monthly"]).optional(),
    days: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    time: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).optional(),
    deliveredBy: z.array(t(80)).max(6).optional(),
    actions: z
      .array(
        z.object({
          id: t(60),
          text: t(300).min(2),
          owner: t(60),
          due: day.optional(),
          /** The goal this action unblocks, when it belongs to one. */
          goalId: t(60).optional(),
          status: z.enum(["Done"]).optional(),
        }),
      )
      .max(30)
      .optional(),
    homeProgram: z.array(t(200)).max(20).optional(),
    notes: t(3000).optional(),
    order: z.array(t(60)).max(30).optional(),
  }),
  z.object({
    type: z.literal("book-one"),
    start: z
      .string()
      .max(40)
      .refine((v) => !Number.isNaN(Date.parse(v)), "Choose a time"),
  }),
  z.object({
    type: z.literal("book-sessions"),
    start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the first session date"),
    time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a start time"),
  }),
]);
export type PlanAction = z.infer<typeof planActionSchema>;

export const stateTone: Record<PlanState, "healthy" | "watch" | "over" | "available" | "neutral"> =
  {
    "Not Started": "neutral",
    Draft: "available",
    "Pending Review": "watch",
    "Ready for Approval": "watch",
    Active: "healthy",
    "Under Review": "watch",
    Paused: "neutral",
    Superseded: "neutral",
    Completed: "healthy",
    Discontinued: "neutral",
  };
export const goalTone: Record<GoalState, "healthy" | "watch" | "over" | "available" | "neutral"> = {
  "Not Started": "neutral",
  "In Progress": "available",
  Achieved: "healthy",
  "Partially Achieved": "watch",
  "Not Achieved": "over",
  "On Hold": "neutral",
  Revised: "neutral",
  Discontinued: "neutral",
};
