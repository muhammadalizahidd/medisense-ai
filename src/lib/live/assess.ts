import { z } from "zod";
import { otActions, type OtFlow } from "./ot-flow";
import type { Program } from "./program";

/**
 * Module 12: clinical assessments and the assessment builder. Templates are documentation aids,
 * never a diagnosis or treatment algorithm. No proprietary questions, norms or cut-offs are held:
 * scores are entered by the clinician with their instrument metadata.
 */

export const purposes = [
  "Initial",
  "Reassessment",
  "Follow-up",
  "Discharge",
  "Report-only",
  "Other",
] as const;
export const modes = [
  "Home",
  "School",
  "Daycare",
  "Day Program",
  "Community",
  "Telehealth",
  "Other",
] as const;
export const respondentRoles = [
  "Participant",
  "Guardian",
  "Carer",
  "Teacher",
  "Support Worker",
  "Interpreter",
  "Other",
] as const;
export const consentStates = ["Obtained", "Declined", "Pending", "Not applicable"] as const;
export const consentKeys = ["assessment", "sharing", "recording"] as const;
export type ConsentKey = (typeof consentKeys)[number];
export const consentTitles: Record<ConsentKey, string> = {
  assessment: "Assessment",
  sharing: "Sharing information",
  recording: "Voice recording",
};

/**
 * What still stops an assessment from starting. The same rules run in the browser (to show the
 * list) and on the server (to refuse), so the two can never disagree.
 */
export function startIssues(s: { consent: string; risk: string }): string[] {
  const out: string[] = [];
  if (s.consent === "Declined") out.push("Consent was declined, so the assessment can't start.");
  else if (s.consent !== "Obtained" && s.consent !== "Not applicable")
    out.push("Switch on the assessment consent.");
  if (s.risk === "Unknown") out.push("Complete the safety screen.");
  if (s.risk === "Concern") out.push("A safety concern is open: escalate it or record the review.");
  return out;
}

export const recordingControls = ["start", "pause", "resume", "stop"] as const;
export type RecordingControl = (typeof recordingControls)[number];
export type RecordingStatus = "recording" | "paused" | "stopped";

/**
 * The moves a recording may make. Shared so the bar shows only buttons that will work and the
 * server refuses the rest: a recording needs the patient's yes and a started assessment, and once
 * stopped it never restarts (a second recording would hide a gap in the first).
 */
export function recordingTransition(
  current: RecordingStatus | null,
  control: RecordingControl,
  ok: { consent: string; started: boolean },
): { status: RecordingStatus } | { error: string } {
  if (control === "start") {
    if (current) return { error: "This assessment already has a recording." };
    if (ok.consent !== "Obtained") return { error: "Voice recording has not been agreed." };
    if (!ok.started) return { error: "Start the assessment before recording." };
    return { status: "recording" };
  }
  if (control === "pause")
    return current === "recording" ? { status: "paused" } : { error: "Nothing is recording." };
  if (control === "resume")
    return current === "paused"
      ? { status: "recording" }
      : { error: "The recording isn't paused." };
  return current === "recording" || current === "paused"
    ? { status: "stopped" }
    : { error: "Nothing is recording." };
}

export type RecordingDto = {
  status: RecordingStatus;
  durationSec: number;
  chunkCount: number;
  byteSize: number;
  mime: string;
  retentionUntil: string | null;
  deleted: { reason: string; byName: string; at: string } | null;
  /** Only for people who may play it; everyone else sees that a recording exists. */
  canPlay: boolean;
  /** A Clinical Lead may delete it, with a reason. */
  canDelete: boolean;
  accessLog: { byName: string; purpose: string; action: string; at: string }[];
};

/** The telehealth room that holds this visit's recording, so a telehealth assessment never records twice. */
export type RoomDto = {
  sessionId: string;
  /** True once the clinician has tied this room to the assessment. */
  linked: boolean;
  state: string;
  consentGiven: boolean;
  recordingStatus: string;
  durationSec: number;
  at: string;
};

export const riskReviews = ["Reviewed", "Concern", "Unknown", "Escalated"] as const;
export const statuses = [
  "Requested",
  "Ready",
  "In Progress",
  "Paused",
  "Pending Review",
  "Pending Signature",
  "Finalised",
  "Amended",
  "Cancelled",
] as const;
export type AssessStatus = (typeof statuses)[number];
export const notAssessedReasons = [
  "Not applicable",
  "Not safe",
  "Refused",
  "Fatigue",
  "Time",
  "Technical issue",
  "Other",
] as const;
export const sources = [
  "Direct observation",
  "Participant report",
  "Guardian/carer report",
  "Teacher report",
  "Prior document",
  "Validated test",
  "Other",
] as const;
export const performance = [
  "Independent",
  "Modified independent",
  "Supervision",
  "Verbal prompting",
  "Partial physical assistance",
  "Full assistance / dependent",
  "Not assessed",
] as const;
export const contexts = ["Home", "School", "Community", "Telehealth", "Other"] as const;
export const frequencies = ["Always", "Often", "Sometimes", "Rarely", "Never", "Unknown"] as const;
export const results = [
  "Completed safely",
  "Completed with difficulty",
  "Not completed",
  "Not attempted",
  "Unable to assess",
] as const;
export const evidenceQuality = [
  "Observed",
  "Self-reported",
  "Proxy-reported",
  "Documented historical",
] as const;
export const evidenceTypes = [
  "Photo",
  "PDF",
  "Sketch",
  "Measurements",
  "Form",
  "Audio with consent",
  "Other",
] as const;
export const sensitivities = ["Standard", "Sensitive", "Restricted"] as const;
export const outcomes = [
  "Report only",
  "Treatment recommendation",
  "Further assessment",
  "Referral onward",
  "No further service",
  "Pause / not suitable",
  "Discharge",
] as const;
export type Outcome = (typeof outcomes)[number];
export const releaseStates = [
  "Not released",
  "Shared",
  "Withheld",
  "Additional consent required",
] as const;

export { OT_TEMPLATE, templates, type Domain, type Template } from "./templates";
import { templates, type Domain } from "./templates";

/** Sections every template keeps: they can't be removed (section 8). */
export const essentialDomains: Domain[] = [
  {
    key: "identity",
    title: "Identity, purpose and attendees",
    items: ["Purpose confirmed", "Attendees and respondents recorded"],
    hint: "Who was present and in what role",
    essential: true,
  },
  {
    key: "consent",
    title: "Consent",
    items: ["Assessment consent", "Information sharing", "Photo / recording permission"],
    hint: "Obtained, declined, pending or not applicable, with who and when",
    essential: true,
  },
  {
    key: "safety",
    title: "Risk and safety review",
    items: ["Visit safety", "Reported risks", "Escalation needed"],
    hint: "A concern opens a Clinical Lead review",
    essential: true,
  },
  {
    key: "summary",
    title: "Clinical summary",
    items: ["Presenting concerns", "Priority goals", "Limitations"],
    hint: "Participant report kept apart from clinician findings",
    essential: true,
  },
];

/** Shown when the location calls for them (M12-010, M12-011). */
export const contextDomains: Domain[] = [
  {
    key: "home-access",
    title: "Home environment and access",
    items: ["Entrance", "Stairs", "Bathroom", "Kitchen", "Bedroom", "Doorways"],
    hint: "Access photos only with specific permission",
    when: "Home",
  },
  {
    key: "school-site",
    title: "School authorisation and sources",
    items: ["School permission", "School contact", "Teacher input", "Classroom observation"],
    hint: "Teacher and parent reports kept distinct from direct observation",
    when: "School",
  },
  {
    key: "telehealth",
    title: "Telehealth suitability and limitations",
    items: ["Clinical suitability", "Identity check", "Privacy", "Tests limited remotely"],
    hint: "Remote observations are labelled remote; impossible tests are marked Limited",
    when: "Telehealth",
  },
];

/** The instrument registry: metadata only, never questions, norms or cut-offs (section 10). */
export type Instrument = {
  id: string;
  name: string;
  edition: string;
  licence: "Licensed" | "Free to use" | "Unknown";
  scale: string;
  direction: "Higher is better" | "Lower is better" | "Clinician-defined";
  disciplines: string[];
  note: string;
};
export const instruments: Instrument[] = [
  {
    id: "copm",
    name: "COPM",
    edition: "5th ed.",
    licence: "Licensed",
    scale: "Performance and satisfaction 1–10",
    direction: "Higher is better",
    disciplines: ["Occupational Therapy"],
    note: "Manual entry; no significance calculation",
  },
  {
    id: "whodas",
    name: "WHODAS 2.0",
    edition: "12-item",
    licence: "Free to use",
    scale: "Clinician-entered summary score",
    direction: "Lower is better",
    disciplines: ["Occupational Therapy"],
    note: "Never infers disability eligibility",
  },
  {
    id: "gas",
    name: "Goal Attainment Scaling",
    edition: "Individual",
    licence: "Free to use",
    scale: "−2 to +2 per goal",
    direction: "Higher is better",
    disciplines: ["Occupational Therapy", "Speech Pathology", "Physiotherapy"],
    note: "No automatic T-scores",
  },
  {
    id: "tug",
    name: "Timed Up and Go",
    edition: "Standard",
    licence: "Free to use",
    scale: "Seconds",
    direction: "Lower is better",
    disciplines: ["Physiotherapy", "Exercise Physiology", "Occupational Therapy"],
    note: "No falls diagnosis from one result",
  },
  {
    id: "barthel",
    name: "Barthel Index",
    edition: "100-point",
    licence: "Free to use",
    scale: "0 to 100, entered by the clinician",
    direction: "Higher is better",
    disciplines: ["Occupational Therapy", "Physiotherapy"],
    note: "Manual entry; no dependency band is applied",
  },
  {
    id: "fesi",
    name: "FES-I",
    edition: "16-item",
    licence: "Free to use",
    scale: "16 to 64, entered by the clinician",
    direction: "Lower is better",
    disciplines: ["Occupational Therapy", "Physiotherapy"],
    note: "Concern about falling; no automatic band",
  },
  {
    id: "moca",
    name: "MoCA",
    edition: "8.1",
    licence: "Licensed",
    scale: "0 to 30, entered by the clinician",
    direction: "Higher is better",
    disciplines: ["Occupational Therapy"],
    note: "Trained administrators only; no cut-off applied",
  },
  {
    id: "berg",
    name: "Berg Balance Scale",
    edition: "Total score",
    licence: "Licensed",
    scale: "Total entered by clinician",
    direction: "Higher is better",
    disciplines: ["Physiotherapy"],
    note: "No item reproduction or cut-off",
  },
  {
    id: "k10",
    name: "K10",
    edition: "Standard",
    licence: "Free to use",
    scale: "Clinician-entered total",
    direction: "Lower is better",
    disciplines: ["Psychology"],
    note: "No automatic diagnosis",
  },
  {
    id: "dass21",
    name: "DASS-21",
    edition: "21-item",
    licence: "Unknown",
    scale: "Subscale totals",
    direction: "Lower is better",
    disciplines: ["Psychology"],
    note: "Licence unconfirmed: restricted for scoring",
  },
];

export function templatesFor(discipline: string, support?: string) {
  const list = templates.filter((t) => t.discipline === discipline);
  return support
    ? [
        ...list.filter((t) => t.supports.includes(support)),
        ...list.filter((t) => !t.supports.includes(support)),
      ]
    : list;
}
export const templateById = (id: string) => templates.find((t) => t.id === id) ?? null;

/* ------------------------------------------------------------------ DTOs */

export type ObservationDto = {
  id: string;
  domain: string;
  item: string;
  source: string;
  performance: string;
  context: string;
  frequency: string;
  result: string;
  quality: string;
  notes: string;
  reason: string;
  date: string;
  author: string;
  visitId: string | null;
  aiSuggested: boolean;
  accepted: boolean;
};
export type MeasurementDto = {
  id: string;
  parameter: string;
  value: string;
  unit: string;
  method: string;
  side: string;
  device: string;
  conditions: string;
  date: string;
  author: string;
  reported: boolean;
};
export type ScoreDto = {
  id: string;
  instrument: string;
  version: string;
  score: string;
  domain: string;
  assessor: string;
  date: string;
  notes: string;
  restricted: boolean;
};
export type EvidenceDto = {
  id: string;
  type: string;
  caption: string;
  date: string;
  sensitivity: string;
  sharing: string;
  consent: string;
  author: string;
  domain: string;
};
export type VisitDto = {
  id: string;
  date: string;
  location: string;
  author: string;
  summary: string;
  paused: string;
  outstanding: string[];
};
export type ReportDto = {
  text: string;
  sections: { heading: string; body: string; cites: string[] }[];
  at: string;
  aiDrafted: boolean;
  reviewedBy: string | null;
  aiDisclosure: boolean;
};

export type AssessDto = {
  id: string;
  ref: string;
  clientId: string;
  participant: string;
  participantId: string;
  support: string;
  discipline: string;
  clinician: string;
  status: AssessStatus;
  legacyStatus: string;
  purpose: string;
  purposeOther: string;
  templateId: string;
  templateTitle: string;
  templateVersion: string;
  mode: string;
  modeOther: string;
  respondents: { id: string; name: string; role: string; permission: string }[];
  consent: string;
  photoConsent: string;
  shareConsent: string;
  recordingConsent: string;
  /** Who gave each consent and when, for the ones that are Obtained. */
  consentLog: Partial<Record<ConsentKey, { by: string; at: string }>>;
  checkIn: { at: string; identityConfirmed: boolean; safeToProceed: boolean; by: string } | null;
  startedAt: string | null;
  recording: RecordingDto | null;
  /** Telehealth visits only: the room's own recording, shown instead of the voice recorder. */
  room: RoomDto | null;
  risk: string;
  riskNote: string;
  domains: (Domain & {
    included: boolean;
    state: "Complete" | "Partial" | "Not started" | "Unable to assess";
    reason: string;
  })[];
  custom: {
    id: string;
    title: string;
    fields: { label: string; type: string; unit: string; options: string[]; value: string }[];
  }[];
  observations: ObservationDto[];
  measurements: MeasurementDto[];
  scores: ScoreDto[];
  evidence: EvidenceDto[];
  visits: VisitDto[];
  report: ReportDto | null;
  outcome: Outcome | "";
  outcomeNote: string;
  coSign: { required: boolean; by: string | null; at: string | null };
  release: {
    state: (typeof releaseStates)[number];
    recipients: string[];
    scope: string[];
    by: string | null;
    at: string | null;
  };
  signed: { by: string; at: string; registration?: string } | null;
  /** The assessing therapist's professional registration, as HR holds it. */
  registration: { body: string; number: string } | null;
  amendments: { reason: string; text: string; by: string; at: string }[];
  history: { at: string; by: string; action: string; reason: string }[];
  blockers: string[];
  baseline: {
    ref: string;
    date: string;
    measurements: MeasurementDto[];
    scores: ScoreDto[];
  } | null;
  restricted: boolean;
  canEdit: boolean;
  canCoSign: boolean;
  /** The assessing therapist may reopen a signed report; it is signed again afterwards. */
  canReopen: boolean;
  view: "clinical" | "status";
  nextVisit: string | null;
  /** The unified OT flow, when this assessment uses it (clinical view only). */
  ot: OtFlow | null;
  needId: string;
  /** The treatment plan for this service, once one exists. */
  planId: string | null;
  profile: {
    age: number | null;
    dateOfBirth: string | null;
    suburb: string;
    reason: string;
    referral: string;
    precautions: string;
    therapistSafety: string;
    program: string;
  };
  contacts: string[];
  createdAt: string;
  updatedAt: string;
};

export type AssessRow = {
  id: string;
  ref: string;
  participant: string;
  participantId: string;
  clientId: string;
  support: string;
  discipline: string;
  clinician: string;
  status: AssessStatus;
  purpose: string;
  mode: string;
  risk: string;
  due: string | null;
  progress: number;
  visits: number;
  outcome: string;
  restricted: boolean;
  updatedAt: string;
  /** The patient's suburb and funding stream, for the Clinical work list. */
  place: string;
  program: string;
  /** The program it is counted under, as visits are. */
  group: Program;
  /** The service it belongs to, which links it to its treatment plan. */
  needId: string | null;
  signedAt: string | null;
  /** The end-of-treatment review is signed. */
  reviewed: boolean;
};

/* ------------------------------------------------------------------ actions */

const t = (n: number) => z.string().trim().max(n);
export const assessActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("configure"),
    purpose: z.enum(purposes),
    purposeOther: t(200),
    templateId: t(40),
    mode: z.enum(modes),
    modeOther: t(200),
    consent: z.enum(consentStates),
    photoConsent: z.enum(consentStates),
    risk: z.enum(riskReviews),
    riskNote: t(800),
  }),
  z.object({
    type: z.literal("consent"),
    key: z.enum(consentKeys),
    state: z.enum(consentStates),
    givenBy: t(120).optional(),
  }),
  z.object({
    type: z.literal("checkin"),
    identityConfirmed: z.boolean(),
    safeToProceed: z.boolean(),
  }),
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("linkroom") }),
  z.object({
    type: z.literal("respondent"),
    name: t(120).min(2),
    role: z.enum(respondentRoles),
    permission: t(200),
  }),
  z.object({
    type: z.literal("respondent-update"),
    id: t(64),
    name: t(120).min(2),
    role: z.enum(respondentRoles),
    permission: t(200),
  }),
  z.object({ type: z.literal("respondent-remove"), id: t(64) }),
  z.object({ type: z.literal("domain"), key: t(60), included: z.boolean() }),
  z.object({
    type: z.literal("unable"),
    key: t(60),
    reason: z.enum(notAssessedReasons),
    note: t(400),
  }),
  z.object({
    type: z.literal("custom"),
    title: t(120).min(2),
    fields: z
      .array(
        z.object({
          label: t(120).min(1),
          type: z.enum([
            "Short text",
            "Long text",
            "Single choice",
            "Multi-choice",
            "Number/unit",
            "Date",
          ]),
          unit: t(30),
          options: z.array(t(60)).max(12),
        }),
      )
      .min(1)
      .max(12),
  }),
  z.object({
    type: z.literal("observe"),
    domain: t(60),
    item: t(120).min(1),
    source: z.enum(sources),
    performance: z.enum(performance),
    context: z.enum(contexts),
    frequency: z.enum(frequencies),
    result: z.enum(results),
    quality: z.enum(evidenceQuality),
    notes: t(2000),
    reason: t(300),
  }),
  z.object({
    type: z.literal("measure"),
    parameter: t(120).min(2),
    value: t(40).min(1),
    unit: t(30),
    method: t(200),
    side: t(30),
    device: t(120),
    conditions: t(300),
    reported: z.boolean(),
  }),
  z.object({
    type: z.literal("score"),
    instrument: t(40),
    version: t(60),
    score: t(60).min(1),
    domain: t(120),
    notes: t(400),
  }),
  z.object({
    type: z.literal("evidence"),
    evidenceType: z.enum(evidenceTypes),
    caption: t(300).min(3),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    sensitivity: z.enum(sensitivities),
    sharing: z.enum(["Care team only", "Shareable with consent", "Not shareable"]),
    domain: t(60),
  }),
  z.object({
    type: z.literal("visit"),
    location: z.enum(modes),
    summary: t(1500).min(3),
    paused: t(300),
    outstanding: z.array(t(120)).max(12),
  }),
  z.object({ type: z.literal("ai-report") }),
  z.object({ type: z.literal("ai-notes"), text: t(8000).default("") }),
  z.object({ type: z.literal("accept-ai-notes") }),
  z.object({ type: z.literal("review-report"), text: t(12000).min(20) }),
  z.object({ type: z.literal("accept-observation"), id: t(60) }),
  z.object({ type: z.literal("discard-observation"), id: t(60) }),
  z.object({
    type: z.literal("outcome"),
    outcome: z.enum(outcomes),
    // The rationale is optional so the choice can be saved the moment it is made.
    note: t(1500),
  }),
  z.object({ type: z.literal("report-draft"), text: t(20000) }),
  z.object({ type: z.literal("submit") }),
  z.object({ type: z.literal("sign") }),
  z.object({ type: z.literal("co-sign"), note: t(600) }),
  z.object({
    type: z.literal("release"),
    state: z.enum(releaseStates),
    recipients: z.array(t(120)).max(10),
    scope: z.array(t(80)).max(8),
  }),
  z.object({ type: z.literal("amend"), reason: t(400).min(5), text: t(4000).min(5) }),
  z.object({ type: z.literal("cancel"), reason: t(400).min(5) }),
  z.object({ type: z.literal("reopen"), reason: t(400).min(5) }),
  ...otActions,
]);
export type AssessAction = z.infer<typeof assessActionSchema>;

export const statusTone: Record<
  AssessStatus,
  "healthy" | "watch" | "over" | "available" | "neutral"
> = {
  Requested: "neutral",
  Ready: "available",
  "In Progress": "available",
  Paused: "watch",
  "Pending Review": "watch",
  "Pending Signature": "watch",
  Finalised: "healthy",
  Amended: "healthy",
  Cancelled: "neutral",
};
