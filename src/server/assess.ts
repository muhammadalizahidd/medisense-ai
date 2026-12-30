import "server-only";
import { can } from "./permissions";
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { generateJson } from "@/lib/ai/engine";
import { AiError, rethrowDisabled } from "@/lib/ai/types";
import { programOf } from "@/lib/live/program";
import {
  contextDomains,
  essentialDomains,
  instruments,
  templateById,
  templatesFor,
  consentTitles,
  startIssues,
  type ConsentKey,
  type RecordingDto,
  type RecordingStatus,
  type RoomDto,
  type AssessAction,
  type AssessDto,
  type AssessRow,
  type AssessStatus,
  type Domain,
  type MeasurementDto,
  type ObservationDto,
  type Outcome,
  type ReportDto,
  type ScoreDto,
} from "@/lib/live/assess";
import { restrictedDisciplines } from "@/lib/live/records";
import {
  activeSections,
  blankFlow,
  escalations,
  generatedSections,
  optionsOf,
  outcomeFor,
  questionById,
  reportBlockers,
  reportText,
  sectionProgress,
  type OtFlow,
  itemById,
} from "@/lib/live/ot-flow";
import { OT_TEMPLATE } from "@/lib/live/templates";
import { blankItem, itemSummary, suggestAreas } from "@/lib/live/assess-items";
import { otContext } from "@/lib/live/ot-report";
import { registrationOf } from "./registration";
import {
  entryOf,
  needsNewVersion,
  reportSignature,
  reviewedGoals,
  signingChecks,
} from "@/lib/live/review-measure";
import { readNotes, writeNotes } from "@/lib/live/review-paper";
import { planSessions } from "./plan-sessions";
import { carryReview, planAction, planDetail } from "./tplan";
import { startPlan } from "./clinical";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { audit, publish } from "./live";
import { insertTask } from "./operations";
import type { AssessmentDoc, ClientDoc, UserDoc } from "./models";

/* ------------------------------------------------------------------ storage */

type Stamp = { by: string; at: Date };
type Obs = Omit<ObservationDto, "date"> & { date: Date };
type Meas = Omit<MeasurementDto, "date"> & { date: Date };
type Score = Omit<ScoreDto, "date"> & { date: Date };

export interface AssessRecording {
  status: RecordingStatus;
  consentBy: string;
  segments: { start: Date; end: Date | null }[];
  durationSec: number;
  chunkCount: number;
  byteSize: number;
  mime: string;
  retentionUntil: Date | null;
  deleted: { reason: string; byName: string; at: Date } | null;
  accessLog: { byName: string; purpose: string; action: string; at: Date }[];
}

/** Seconds recorded so far; an open segment counts up to now. */
export function recordedSeconds(r: AssessRecording, now = new Date()) {
  return Math.round(
    r.segments.reduce((sum, s) => sum + ((s.end ?? now).getTime() - s.start.getTime()) / 1000, 0),
  );
}

export function recordingDto(
  r: AssessRecording | null | undefined,
  canPlay: boolean,
  canDelete: boolean,
): RecordingDto | null {
  if (!r) return null;
  return {
    status: r.status,
    durationSec: r.status === "stopped" ? r.durationSec : recordedSeconds(r),
    chunkCount: r.chunkCount,
    byteSize: r.byteSize,
    mime: r.mime,
    retentionUntil: r.retentionUntil?.toISOString() ?? null,
    deleted: r.deleted ? { ...r.deleted, at: r.deleted.at.toISOString() } : null,
    canPlay,
    canDelete,
    accessLog: canPlay ? r.accessLog.map((l) => ({ ...l, at: l.at.toISOString() })) : [],
  };
}

/** The room for a telehealth assessment: the linked one, else the patient's latest with this therapist. */
async function roomOf(a: AssessmentDoc, e: AssessExtDoc): Promise<RoomDto | null> {
  const { telehealth } = await collections();
  const doc = e.roomId
    ? await telehealth.findOne({ _id: e.roomId })
    : await telehealth.findOne(
        { clientId: a.clientId, therapistId: a.therapistId, state: { $ne: "Not started" } },
        { sort: { _id: -1 } },
      );
  if (!doc) return null;
  const r = doc.recording;
  return {
    sessionId: doc._id.toHexString(),
    linked: Boolean(e.roomId),
    state: doc.state,
    consentGiven: Boolean(doc.consents.recording?.given),
    recordingStatus: r.deleted ? "Deleted per policy" : r.status,
    durationSec: r.durationSec,
    at: (doc.admittedAt ?? doc.waitingSince ?? doc._id.getTimestamp()).toISOString(),
  };
}

export interface AssessExtDoc {
  _id: ObjectId;
  ref: string;
  caseCode: string | null;
  purpose: string;
  purposeOther: string;
  templateId: string;
  mode: string;
  modeOther: string;
  respondents: { id: string; name: string; role: string; permission: string }[];
  consent: string;
  photoConsent: string;
  /** Added with the check-in step; older documents lack these, so readers default them. */
  shareConsent?: string;
  recordingConsent?: string;
  consentLog?: Partial<Record<ConsentKey, { by: string; at: Date }>>;
  checkIn?: { at: Date; identityConfirmed: boolean; safeToProceed: boolean; by: string } | null;
  startedAt?: Date | null;
  /** The voice recording of the assessment; the audio itself lives in `assessAudio`. */
  recording?: AssessRecording | null;
  /** The telehealth room whose recording belongs to this assessment. */
  roomId?: ObjectId | null;
  risk: string;
  riskNote: string;
  excluded: string[];
  unable: Record<string, { reason: string; note: string; by: string; at: Date }>;
  custom: {
    id: string;
    title: string;
    fields: { label: string; type: string; unit: string; options: string[]; value: string }[];
  }[];
  observations: Obs[];
  measurements: Meas[];
  scores: Score[];
  evidence: {
    id: string;
    type: string;
    caption: string;
    date: string;
    sensitivity: string;
    sharing: string;
    consent: string;
    author: string;
    domain: string;
  }[];
  visits: {
    id: string;
    date: Date;
    location: string;
    author: string;
    summary: string;
    paused: string;
    outstanding: string[];
  }[];
  report: (Omit<ReportDto, "at"> & { at: Date }) | null;
  outcome: Outcome | "";
  outcomeNote: string;
  submitted: Stamp | null;
  coSign: Stamp | null;
  release: {
    state: AssessDto["release"]["state"];
    recipients: string[];
    scope: string[];
    by: string | null;
    at: Date | null;
  };
  history: { at: Date; by: string; action: string; reason: string }[];
  dueAt: Date | null;
  /** The unified OT flow (ot-flow.ts), for assessments on that template. */
  ot?: OtFlow;
  /** Outcome of the version signed before the report was reopened; re-signing with the same
   * outcome must not route it (tasks, plans) a second time. */
  reopenedFrom?: Outcome | "";
  /** Report text of each signed version that was later reopened, oldest first. */
  signedVersions?: { text: string; by: string; at: Date }[];
}

export async function exts() {
  const { db } = await collections();
  return db.collection<AssessExtDoc>("assessExt");
}

async function nextRef() {
  const { db } = await collections();
  const c = await db
    .collection<{ _id: string; seq: number }>("counters")
    .findOneAndUpdate(
      { _id: "assess" },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after" },
    );
  return `ASM-${String(c?.seq ?? 1).padStart(5, "0")}`;
}

export function blankExt(
  id: ObjectId,
  a: Pick<AssessmentDoc, "kind" | "support" | "discipline" | "consent">,
  ref: string,
): AssessExtDoc {
  const tpl = templatesFor(a.discipline, a.support)[0];
  return {
    _id: id,
    ref,
    caseCode: null,
    purpose: a.kind === "Reassessment" ? "Reassessment" : "Initial",
    purposeOther: "",
    templateId: tpl?.id ?? "custom",
    mode: "Home",
    modeOther: "",
    respondents: [],
    consent: a.consent.obtained ? "Obtained" : "Pending",
    photoConsent: "Pending",
    shareConsent: "Pending",
    recordingConsent: "Pending",
    consentLog: {},
    checkIn: null,
    startedAt: null,
    risk: "Unknown",
    riskNote: "",
    excluded: [],
    unable: {},
    custom: [],
    observations: [],
    measurements: [],
    scores: [],
    evidence: [],
    visits: [],
    report: null,
    outcome: "",
    outcomeNote: "",
    submitted: null,
    coSign: null,
    release: { state: "Not released", recipients: [], scope: [], by: null, at: null },
    history: [],
    dueAt: null,
    // Every assessment runs in the unified workspace, with its own template's questions.
    ot: blankFlow(tpl?.id ?? "custom"),
  };
}

/** The assessment runs in the unified workspace (all of them, since the 11 Dec 2026 migration). */
const isOt = (e: Pick<AssessExtDoc, "ot">) => Boolean(e.ot);
/** Older records may miss fields added later; fill them from a blank flow. */
const flowOf = (e: AssessExtDoc): OtFlow => {
  const b = blankFlow(e.templateId);
  const f = e.ot ?? b;
  return {
    ...b,
    ...f,
    bank: f.bank || e.templateId,
    doorstep: { ...b.doorstep, ...f.doorstep },
    report: { ...b.report, ...f.report },
    review: { ...b.review, ...f.review },
  };
};

/** The safety review the platform keeps, read from what the OT flow recorded. */
function riskOf(f: OtFlow, current: string) {
  if (escalations(f).length) return f.leadTold ? "Escalated" : "Concern";
  if (f.answers.c5 === "No concern" || f.answers.c5 === "Yes") return "Reviewed";
  return current === "Escalated" || current === "Concern" ? "Unknown" : current;
}

const modeFor = (visitType: string) =>
  visitType === "Home visit"
    ? { mode: "Home", modeOther: "" }
    : visitType === "Telehealth"
      ? { mode: "Telehealth", modeOther: "" }
      : visitType === "Clinic"
        ? { mode: "Other", modeOther: "Clinic" }
        : null;

const patchLabels: Record<string, string> = {
  present: "who is present",
  visitType: "visit type",
  doorstep: "doorstep checks",
  identity: "identity check",
  consentAssess: "consent to assessment",
  consentShare: "consent to share",
  recommendations: "recommendations",
  consentPhotos: "photo permission",
  historyVerified: "history verified",
  precautions: "precautions",
  scenarios: "scenarios",
  recsAgreed: "agreed recommendations",
  interpretation: "interpretation",
  strengths: "strengths",
  limits: "limitations",
  nextStep: "next step",
  nextOwner: "next step owner",
  nextDue: "next step due date",
  leadTold: "Clinical Lead told",
  confirm: "report confirmation",
  remarks: "final remarks",
  clinicalNotes: "clinical notes",
};

export async function extFor(a: AssessmentDoc) {
  const col = await exts();
  const found = await col.findOne({ _id: a._id });
  if (found) return found;
  const fresh = blankExt(a._id, a, await nextRef());
  await col.insertOne(fresh).catch(() => undefined);
  return (await col.findOne({ _id: a._id })) ?? fresh;
}

/* ------------------------------------------------------------------ access (section 2) */

/** The clinical view of assessments, and co-signing: the assessments.view and assessments.cosign permissions. */
const canView = (u: UserDoc) => u.role === "admin" && can(u, "assessments.view");
const canCoSign = (u: UserDoc) => u.role === "admin" && can(u, "assessments.cosign");

export function viewOf(
  u: UserDoc,
  a: AssessmentDoc,
): { view: "clinical" | "status" | "none"; edit: boolean } {
  if (u.role === "therapist") {
    if (u.therapistId?.equals(a.therapistId)) return { view: "clinical", edit: true };
    return { view: "none", edit: false };
  }
  if (u.role !== "admin") return { view: "none", edit: false };
  if (canView(u)) return { view: "clinical", edit: false };
  return { view: "status", edit: false };
}

/* ------------------------------------------------------------------ derived state */

/** The sections of step 1 are always part of an assessment; every section after them is optional. */
const isStepOne = (key: string) => ["identity", "consent", "safety"].includes(key);

function domainsOf(e: AssessExtDoc): Domain[] {
  const tpl = templateById(e.templateId);
  const ctx = contextDomains.filter((c) => c.when === e.mode);
  return [...essentialDomains, ...ctx, ...(tpl?.domains ?? [])];
}

function domainState(e: AssessExtDoc, key: string) {
  if (e.unable[key]) return "Unable to assess" as const;
  const obs = e.observations.filter((o) => o.domain === key && o.accepted);
  if (!obs.length) {
    // Essential sections are satisfied by the configuration itself.
    if (key === "identity" && e.respondents.length) return "Complete" as const;
    if (key === "consent" && e.consent !== "Pending") return "Complete" as const;
    if (key === "safety" && e.risk !== "Unknown") return "Complete" as const;
    return "Not started" as const;
  }
  // A clinician's quick note covers the whole section.
  if (obs.some((o) => o.item === "Quick note")) return "Complete" as const;
  const d = domainsOf(e).find((x) => x.key === key);
  const covered = new Set(obs.map((o) => o.item));
  return d && covered.size >= Math.min(2, d.items.length)
    ? ("Complete" as const)
    : ("Partial" as const);
}

function statusOf(a: AssessmentDoc, e: AssessExtDoc, coSignRequired: boolean): AssessStatus {
  if (a.status === "Cancelled") return "Cancelled";
  if (a.status === "Amended") return "Amended";
  if (a.status === "Signed") return coSignRequired && !e.coSign ? "Pending Review" : "Finalised";
  if (e.submitted) return "Pending Signature";
  if (e.visits.at(-1)?.paused) return "Paused";
  if (e.startedAt) return "In Progress";
  if (
    e.observations.length ||
    e.measurements.length ||
    e.scores.length ||
    Object.keys(e.ot?.answers ?? {}).length ||
    Object.keys(e.ot?.items ?? {}).length
  )
    return "In Progress";
  if (e.respondents.length || e.risk !== "Unknown" || e.checkIn) return "Ready";
  return "Requested";
}

function blockersOf(e: AssessExtDoc, a: AssessmentDoc) {
  if (isOt(e)) {
    if (a.status !== "Draft" && a.status !== "In Progress") return [];
    return reportBlockers(flowOf(e)).map((b) => `${b.label}.`);
  }
  const out: string[] = [];
  if (e.consent === "Pending" || e.consent === "Declined")
    out.push(`Consent is ${e.consent.toLowerCase()}: record it before finalising.`);
  if (e.risk === "Unknown") out.push("Complete the risk and safety review.");
  if (e.risk === "Concern") out.push("A safety concern is open: escalate it or record the review.");
  if (e.observations.some((o) => o.aiSuggested && !o.accepted))
    out.push("Review the AI-suggested observations: accept or discard each one.");
  if (!e.outcome) out.push("Choose the assessment outcome.");
  if (!e.report?.reviewedBy) out.push("Review the report draft before signing.");
  if (a.status !== "Draft" && a.status !== "In Progress") return [];
  return out;
}

export async function load(id: ObjectId) {
  const db = await collections();
  const a = await db.assessments.findOne({ _id: id });
  if (!a) throw new UserFacingError("Assessment not found.", 404);
  const client = await db.clients.findOne({ _id: a.clientId });
  if (!client) throw new UserFacingError("Assessment not found.", 404);
  return { db, a, client };
}

/**
 * Clinical Lead co-signature is switched off for now (decided 4 Dec 2026): the treating clinician
 * signs on their own. Set CO_SIGN to true to bring back co-signing for restricted disciplines and
 * graduate clinicians.
 */
const CO_SIGN = false;

async function coSignRequired(a: AssessmentDoc) {
  if (!CO_SIGN) return false;
  if (restrictedDisciplines.includes(a.discipline)) return true;
  const { therapists } = await collections();
  const t = await therapists.findOne({ _id: a.therapistId }, { projection: { seniority: 1 } });
  return t?.seniority === "Graduate";
}

/* ------------------------------------------------------------------ DTO */

function ageOf(dob: string | null) {
  if (!dob || !/^\d{4}-\d{2}-\d{2}/.test(dob)) return null;
  const [y, m, d] = dob.slice(0, 10).split("-").map(Number) as [number, number, number];
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d)) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

function otProgress(e: AssessExtDoc) {
  const f = flowOf(e);
  let total = 0;
  let done = 0;
  for (const id of activeSections(f)) {
    const p = sectionProgress(id, f);
    total += p.total;
    done += p.done;
  }
  return total ? Math.round((done / total) * 100) : 0;
}

/** The patient details the profile card and the report use. */
async function profileFor(
  client: ClientDoc,
  a: AssessmentDoc,
  clinical: boolean,
): Promise<AssessDto["profile"]> {
  const db = await collections();
  const need = client.needs.find((n) => n.id === a.needId);
  const lastSite = clinical
    ? await db.appointments.findOne(
        { clientId: a.clientId, needId: a.needId, site: { $ne: null } },
        { sort: { start: -1 }, projection: { site: 1 } },
      )
    : null;
  return {
    age: ageOf(client.dateOfBirth),
    dateOfBirth: client.dateOfBirth,
    suburb: client.suburb,
    program: client.funding ?? "",
    reason: need?.concern || a.support,
    referral: clinical ? (need?.details ?? "") : "",
    precautions: client.precautions ?? "",
    therapistSafety: [lastSite?.site?.pets, lastSite?.site?.accessNotes].filter(Boolean).join(". "),
  };
}

/** The report context on the server, built the same way as on screen. */
async function contextFor(client: ClientDoc, a: AssessmentDoc, e: AssessExtDoc) {
  return otContext({
    participant: client.name,
    profile: await profileFor(client, a, true),
    observations: e.observations,
    scores: e.scores,
    consent: e.consent,
    shareConsent: e.shareConsent ?? "Pending",
    mode: e.mode,
  });
}

/** Some older records hold dates as text; accept either. */
const isoDate = (d: Date | string) => new Date(d).toISOString();

export async function assessDetail(u: UserDoc, id: ObjectId): Promise<AssessDto> {
  const { db, a, client } = await load(id);
  const access = viewOf(u, a);
  if (access.view === "none") throw new UserFacingError("Assessment not found.", 404);
  const e = await extFor(a);
  const restricted = restrictedDisciplines.includes(a.discipline);
  const clinical = access.view === "clinical";
  const cs = await coSignRequired(a);
  const status = statusOf(a, e, cs);
  const domains = domainsOf(e).map((d) => ({
    ...d,
    included: !isStepOne(d.key) || !e.excluded.includes(d.key),
    state: domainState(e, d.key),
    reason: e.unable[d.key]
      ? `${e.unable[d.key]!.reason}${e.unable[d.key]!.note ? `: ${e.unable[d.key]!.note}` : ""}`
      : "",
  }));
  const prev = await db.assessments.findOne(
    {
      _id: { $ne: a._id },
      clientId: a.clientId,
      support: a.support,
      status: { $in: ["Signed", "Amended"] },
      createdAt: { $lt: a.createdAt },
    },
    { sort: { createdAt: -1 } },
  );
  const prevExt = prev ? await (await exts()).findOne({ _id: prev._id }) : null;
  const next = await db.appointments.findOne(
    { clientId: a.clientId, needId: a.needId, status: "booked", start: { $gte: new Date() } },
    { sort: { start: 1 } },
  );
  const iso = (d: Date | string | null | undefined) => (d ? isoDate(d) : null);
  const [plan, profile] = await Promise.all([
    db.plans.findOne(
      { clientId: a.clientId, needId: a.needId },
      { sort: { createdAt: -1 }, projection: { _id: 1 } },
    ),
    profileFor(client, a, clinical),
  ]);
  return {
    id: a._id.toHexString(),
    ref: e.caseCode ? `${e.ref} · ${e.caseCode}` : e.ref,
    clientId: client._id.toHexString(),
    participant: client.name,
    participantId: client.mrn ?? "",
    support: a.support,
    discipline: a.discipline,
    clinician: a.therapistName,
    status,
    legacyStatus: a.status,
    purpose: e.purpose,
    purposeOther: e.purposeOther,
    templateId: e.templateId,
    templateTitle: templateById(e.templateId)?.title ?? "Custom",
    templateVersion: templateById(e.templateId)?.version ?? "1.0",
    mode: e.mode,
    modeOther: e.modeOther,
    respondents: clinical ? e.respondents : [],
    consent: e.consent,
    photoConsent: e.photoConsent,
    shareConsent: e.shareConsent ?? "Pending",
    recordingConsent: e.recordingConsent ?? "Pending",
    consentLog: clinical
      ? Object.fromEntries(
          Object.entries(e.consentLog ?? {}).map(([k, v]) => [
            k,
            { by: v.by, at: v.at.toISOString() },
          ]),
        )
      : {},
    checkIn: clinical && e.checkIn ? { ...e.checkIn, at: e.checkIn.at.toISOString() } : null,
    startedAt: e.startedAt ? e.startedAt.toISOString() : null,
    room: clinical && e.mode === "Telehealth" ? await roomOf(a, e) : null,
    recording: clinical
      ? recordingDto(
          e.recording,
          access.edit || can(u, "recordings.manage"),
          can(u, "recordings.manage"),
        )
      : null,
    risk: clinical ? e.risk : e.risk === "Unknown" ? "Unknown" : "Reviewed",
    riskNote: clinical ? e.riskNote : "",
    domains: clinical ? domains : domains.map((d) => ({ ...d, items: [], reason: "" })),
    custom: clinical ? e.custom : [],
    observations: clinical ? e.observations.map((o) => ({ ...o, date: isoDate(o.date) })) : [],
    measurements: clinical ? e.measurements.map((m) => ({ ...m, date: isoDate(m.date) })) : [],
    scores: clinical ? e.scores.map((s) => ({ ...s, date: isoDate(s.date) })) : [],
    evidence: clinical ? e.evidence : [],
    visits: e.visits.map((v) => ({
      ...v,
      date: isoDate(v.date),
      summary: clinical ? v.summary : "",
    })),
    report: clinical && e.report ? { ...e.report, at: isoDate(e.report.at) } : null,
    outcome: e.outcome,
    outcomeNote: clinical ? e.outcomeNote : "",
    coSign: { required: cs, by: e.coSign?.by ?? null, at: iso(e.coSign?.at) },
    release: { ...e.release, at: iso(e.release.at) },
    signed: a.signed
      ? {
          by: a.signed.byName,
          at: a.signed.at.toISOString(),
          registration: a.signed.registration,
        }
      : null,
    registration: await registrationOf(a.therapistId),
    amendments: clinical
      ? a.amendments.map((m) => ({
          reason: m.reason,
          text: m.text,
          by: m.byName,
          at: m.at.toISOString(),
        }))
      : [],
    history: e.history
      .map((h) => ({ ...h, at: isoDate(h.at), reason: clinical ? h.reason : "" }))
      .reverse(),
    blockers: blockersOf(e, a),
    baseline:
      clinical && prev && prevExt
        ? {
            ref: prevExt.ref,
            date: prev.createdAt.toISOString(),
            measurements: prevExt.measurements.map((m) => ({ ...m, date: isoDate(m.date) })),
            scores: prevExt.scores.map((s) => ({ ...s, date: isoDate(s.date) })),
          }
        : null,
    restricted,
    canEdit:
      access.edit && !["Finalised", "Amended", "Cancelled", "Pending Review"].includes(status),
    canCoSign: canCoSign(u) && cs && Boolean(a.signed) && !e.coSign,
    canReopen: access.edit && clinical && isOt(e) && Boolean(a.signed) && status !== "Cancelled",
    view: clinical ? "clinical" : "status",
    nextVisit: iso(next?.start),
    ot: clinical && isOt(e) ? flowOf(e) : null,
    needId: a.needId,
    planId: plan?._id.toHexString() ?? null,
    profile,
    contacts: (client.contacts ?? [])
      .filter((c) => c.state === "Verified" && c.contactAllowed)
      .map((c) => `${c.name} (${c.role})`),
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

/** Every assessment on file. Counts on the Dashboard and Clinical are made from this list. */
const LIST_MOST = 5000;
export async function assessQueue(
  u: UserDoc,
  clientId: ObjectId | null = null,
): Promise<AssessRow[]> {
  const db = await collections();
  const filter = {
    ...(u.role === "therapist" ? { therapistId: u.therapistId ?? new ObjectId() } : {}),
    ...(clientId ? { clientId } : {}),
  };
  const list = await db.assessments.find(filter).sort({ updatedAt: -1 }).limit(LIST_MOST).toArray();
  // The queue needs counts and states only; reports, histories and free text stay in the database.
  const extMap = new Map(
    (
      await (
        await exts()
      )
        .find(
          { _id: { $in: list.map((a) => a._id) } },
          {
            projection: {
              caseCode: 1,
              ref: 1,
              purpose: 1,
              mode: 1,
              risk: 1,
              dueAt: 1,
              outcome: 1,
              templateId: 1,
              excluded: 1,
              unable: 1,
              consent: 1,
              coSign: 1,
              submitted: 1,
              respondents: 1,
              // Only how many there are; an element keeps its place even without the field.
              "measurements.id": 1,
              "scores.id": 1,
              custom: 1,
              "observations.domain": 1,
              "observations.item": 1,
              "observations.accepted": 1,
              "observations.aiSuggested": 1,
              "visits.id": 1,
              "visits.paused": 1,
              "ot.scenarios": 1,
              "ot.answers": 1,
            },
          },
        )
        .toArray()
    ).map((e) => [e._id.toHexString(), e]),
  );
  const clients = new Map(
    (
      await db.clients
        .find(
          { _id: { $in: list.map((a) => a.clientId) } },
          {
            projection: { name: 1, mrn: 1, suburb: 1, funding: 1, dateOfBirth: 1 },
          },
        )
        .toArray()
    ).map((c) => [c._id.toHexString(), c]),
  );
  const rows: AssessRow[] = [];
  for (const a of list) {
    if (viewOf(u, a).view === "none") continue;
    let e = extMap.get(a._id.toHexString());
    if (!e) e = await extFor(a);
    const domains = domainsOf(e).filter((d) => d.essential || !e.excluded.includes(d.key));
    const done = domains.filter((d) =>
      ["Complete", "Unable to assess"].includes(domainState(e, d.key)),
    ).length;
    const c = clients.get(a.clientId.toHexString());
    rows.push({
      id: a._id.toHexString(),
      ref: e.caseCode ? `${e.ref} · ${e.caseCode}` : e.ref,
      participant: c?.name ?? "Participant",
      participantId: c?.mrn ?? "",
      clientId: a.clientId.toHexString(),
      support: a.support,
      discipline: a.discipline,
      clinician: a.therapistName,
      status: statusOf(a, e, restrictedDisciplines.includes(a.discipline)),
      purpose: e.purpose,
      mode: e.mode,
      risk: e.risk,
      due: e.dueAt?.toISOString() ?? null,
      progress: isOt(e)
        ? otProgress(e)
        : domains.length
          ? Math.round((done / domains.length) * 100)
          : 0,
      visits: e.visits.length,
      outcome: e.outcome,
      restricted: restrictedDisciplines.includes(a.discipline),
      updatedAt: a.updatedAt.toISOString(),
      place: c?.suburb ?? "",
      program: c?.funding ?? "",
      group: programOf(c?.funding, c?.dateOfBirth),
      needId: a.needId ?? null,
      signedAt: a.signed?.at.toISOString() ?? null,
      reviewed: isOt(e) && Boolean(e.ot?.review?.signed),
    });
  }
  return rows;
}

/** M12-001, M12-002: a new assessment episode from an accepted service, without duplicating the participant. */
export async function createAssess(
  u: UserDoc,
  clientId: ObjectId,
  needId: string,
  kind: "Initial" | "Reassessment",
) {
  const db = await collections();
  if (u.role !== "therapist" || !u.therapistId)
    throw new UserFacingError("Only the assigned therapist starts an assessment.", 409);
  const client = await db.clients.findOne({ _id: clientId });
  const need = client?.needs.find((n) => n.id === needId);
  if (!client || !need || !need.therapistId?.equals(u.therapistId))
    throw new UserFacingError("This service isn't assigned to you.", 409);
  const open = await db.assessments.findOne({
    clientId,
    needId,
    status: { $in: ["Draft", "In Progress"] },
  });
  if (open) return { id: open._id.toHexString() };
  const t = await db.therapists.findOne({ _id: u.therapistId });
  const now = new Date();
  const doc: AssessmentDoc = {
    _id: new ObjectId(),
    clientId,
    needId,
    therapistId: u.therapistId,
    therapistName: t?.name ?? u.name,
    support: need.support,
    discipline: need.discipline,
    kind,
    status: "Draft",
    consent: { obtained: false, notes: "" },
    sections: {},
    activities: [],
    findings: "",
    limitations: "",
    recommendation: { decision: "", notes: "" },
    released: null,
    signed: null,
    amendments: [],
    createdAt: now,
    updatedAt: now,
  };
  await db.assessments.insertOne(doc);
  const e = blankExt(doc._id, doc, await nextRef());
  e.mode = (need.location as string) ?? "Home";
  // A rule, not AI: the areas the referral's own words point to start ticked.
  if (e.ot?.bank === OT_TEMPLATE)
    e.ot.scenarios = suggestAreas([need.support, need.concern, need.details].join(" "));
  e.history.push({ at: now, by: u.name, action: `Assessment started (${kind})`, reason: "" });
  await (await exts()).insertOne(e);
  await audit(u, `Started ${kind.toLowerCase()} ${need.support} assessment`, clientId);
  return { id: doc._id.toHexString() };
}

/* ------------------------------------------------------------------ actions */

export async function assessAction(u: UserDoc, id: ObjectId, action: AssessAction) {
  const { db, a, client } = await load(id);
  const access = viewOf(u, a);
  const e = await extFor(a);
  const col = await exts();
  const now = new Date();
  const set: Partial<AssessExtDoc> = {};
  let note = "";
  let reason = "";
  const cs = await coSignRequired(a);
  const status = statusOf(a, e, cs);

  if (action.type === "co-sign") {
    if (!canCoSign(u)) throw new UserFacingError("Only a Clinical Lead co-signs.", 409);
    if (!a.signed || e.coSign) throw new UserFacingError("Nothing to co-sign.", 409);
    set.coSign = { by: u.name, at: now };
    note = `Co-signed by ${u.name}`;
    reason = action.note;
  } else {
    if (!access.edit)
      throw new UserFacingError("Only the assessing therapist can change this assessment.", 409);
    const locked = ["Finalised", "Amended", "Cancelled", "Pending Review"].includes(status);
    const afterSign = [
      "release",
      "amend",
      "reopen",
      "ot-comment",
      "ot-review",
      "ot-review-sign",
      "ot-review-report",
    ].includes(action.type);
    if (locked && !afterSign)
      throw new UserFacingError("A signed assessment changes only by amendment.", 409);
    switch (action.type) {
      case "configure": {
        if (action.purpose === "Other" && action.purposeOther.length < 3)
          throw new UserFacingError("Explain the Other purpose.");
        if (action.mode === "Other" && action.modeOther.length < 3)
          throw new UserFacingError("Describe the Other location.");
        if (!templateById(action.templateId)) throw new UserFacingError("Choose a template.");
        Object.assign(set, {
          purpose: action.purpose,
          purposeOther: action.purposeOther,
          templateId: action.templateId,
          mode: action.mode,
          modeOther: action.modeOther,
          consent: action.consent,
          photoConsent: action.photoConsent,
          risk: action.risk,
          riskNote: action.riskNote,
        });
        note = `Plan set: ${action.purpose}, ${templateById(action.templateId)?.title}, ${action.mode}; consent ${action.consent}; risk ${action.risk}`;
        if ((action.risk === "Concern" || action.risk === "Escalated") && e.risk !== action.risk)
          await escalate(
            u,
            client,
            a,
            action.riskNote || "Safety concern recorded during assessment",
          );
        if (!e.ot) set.ot = blankFlow(action.templateId);
        else if (!Object.keys(e.ot.answers).length) set.ot = { ...e.ot, bank: action.templateId };
        break;
      }
      case "ot": {
        if (!isOt(e)) throw new UserFacingError("This assessment doesn't use the OT flow.", 409);
        const f = flowOf(e);
        const next: OtFlow = { ...f, ...action.patch };
        set.ot = next;
        if (action.patch.consentAssess !== undefined)
          set.consent = next.consentAssess ? "Obtained" : "Pending";
        if (action.patch.consentPhotos !== undefined)
          set.photoConsent = next.consentPhotos ? "Obtained" : "Pending";
        const m = action.patch.visitType ? modeFor(action.patch.visitType) : null;
        if (m) Object.assign(set, m);
        set.risk = riskOf(next, e.risk);
        if (action.patch.leadTold && !f.leadTold) {
          await escalate(
            u,
            client,
            a,
            escalations(next)
              .map((x) => x.text.replace("Escalate: ", ""))
              .join(", ") || "Escalation flag recorded during assessment",
          );
        }
        note = `Updated ${Object.keys(action.patch)
          .map((k) => patchLabels[k] ?? k)
          .join(", ")}`;
        break;
      }
      case "ot-answer": {
        if (!isOt(e)) throw new UserFacingError("This assessment doesn't use the OT flow.", 409);
        const q = questionById[action.id];
        if (!q) throw new UserFacingError("That question isn't in the bank.");
        const f = flowOf(e);
        const v = action.value;
        if (v !== null) {
          const ok =
            q.type === "num"
              ? typeof v === "number"
              : q.type === "many"
                ? Array.isArray(v)
                : typeof v === "string";
          if (!ok) throw new UserFacingError("That answer doesn't fit the question.");
          const options = optionsOf(q, f);
          const picked = Array.isArray(v) ? v : q.type === "one" ? [v] : [];
          if (!q.copm && picked.some((o) => typeof o === "string" && !options.includes(o)))
            throw new UserFacingError("Choose one of the listed answers.");
        }
        const answers = { ...f.answers };
        if (v === null) delete answers[q.id];
        else answers[q.id] = v;
        const next = { ...f, answers };
        set.ot = next;
        set.risk = riskOf(next, e.risk);
        note = `Answer recorded: ${q.t}`;
        break;
      }
      case "ot-item": {
        if (!isOt(e)) throw new UserFacingError("This assessment doesn't use the OT flow.", 409);
        const item = itemById[action.id];
        if (!item) throw new UserFacingError("That activity isn't in the assessment.");
        const f = flowOf(e);
        // One activity is merged at a time, so two people scoring different rows don't collide.
        const result = { ...blankItem, ...f.items[action.id], ...action.patch };
        const next = { ...f, items: { ...f.items, [action.id]: result } };
        set.ot = next;
        set.risk = riskOf(next, e.risk);
        note = `${item.area}, ${item.name}: ${itemSummary(result) || "cleared"}`;
        break;
      }
      case "ot-report-section": {
        if (!isOt(e)) throw new UserFacingError("This assessment doesn't use the OT flow.", 409);
        const f = flowOf(e);
        const known = generatedSections(f, await contextFor(client, a, e)).map((x) => x.key);
        if (!known.includes(action.key)) throw new UserFacingError("Section not found.", 404);
        const sectionsNext = { ...f.report.sections };
        if (action.reset) delete sectionsNext[action.key];
        else {
          const cur = sectionsNext[action.key] ?? {};
          sectionsNext[action.key] = {
            ...cur,
            ...(action.heading !== undefined ? { heading: action.heading } : {}),
            ...(action.body !== undefined ? { body: action.body } : {}),
            ...(action.included !== undefined ? { included: action.included } : {}),
          };
        }
        set.ot = { ...f, report: { ...f.report, sections: sectionsNext } };
        note = action.reset
          ? `Report section reset to the answers: ${action.key}`
          : action.included === false
            ? `Report section left out: ${action.key}`
            : `Report section edited: ${action.key}`;
        break;
      }
      case "ot-report-extra": {
        if (!isOt(e)) throw new UserFacingError("This assessment doesn't use the OT flow.", 409);
        const f = flowOf(e);
        const extra = action.remove
          ? f.report.extra.filter((x) => x.id !== action.id)
          : action.id && f.report.extra.some((x) => x.id === action.id)
            ? f.report.extra.map((x) =>
                x.id === action.id ? { ...x, heading: action.heading, body: action.body } : x,
              )
            : [...f.report.extra, { id: randomUUID(), heading: action.heading, body: action.body }];
        if (extra.length > 12) throw new UserFacingError("Add up to 12 sections of your own.");
        set.ot = { ...f, report: { ...f.report, extra } };
        note = action.remove
          ? "Report section of your own removed"
          : `Report section of your own saved: ${action.heading || "untitled"}`;
        break;
      }
      case "ot-comment": {
        if (!isOt(e)) throw new UserFacingError("This assessment doesn't use the OT flow.", 409);
        const f = flowOf(e);
        let comments = f.comments;
        if (action.op === "add") {
          if (!action.text?.trim()) throw new UserFacingError("Write the comment first.");
          comments = [
            ...comments,
            {
              id: randomUUID(),
              text: action.text.trim(),
              by: u.name,
              at: now.toISOString(),
              inReport: false,
            },
          ];
          note = "Comment added";
        } else {
          const c = comments.find((x) => x.id === action.id);
          if (!c) throw new UserFacingError("Comment not found.", 404);
          // A signed report changes only by amendment, so its printed comments stay put.
          if (a.signed && (action.op === "toggle" || c.inReport))
            throw new UserFacingError("The report is signed: add an amendment instead.", 409);
          comments =
            action.op === "toggle"
              ? comments.map((x) => (x.id === c.id ? { ...x, inReport: !x.inReport } : x))
              : comments.filter((x) => x.id !== c.id);
          note =
            action.op === "toggle"
              ? `Comment ${c.inReport ? "taken out of" : "added to"} the report`
              : "Comment deleted";
        }
        set.ot = { ...f, comments };
        break;
      }
      case "ot-observation-remove": {
        const o = e.observations.find((x) => x.id === action.id);
        if (!o || o.aiSuggested) throw new UserFacingError("Observation not found.", 404);
        set.observations = e.observations.filter((x) => x.id !== action.id);
        note = `Observation removed: ${o.item}`;
        break;
      }
      case "ot-review": {
        if (!isOt(e)) throw new UserFacingError("This assessment doesn't use the OT flow.", 409);
        const f = flowOf(e);
        if (f.review.signed)
          throw new UserFacingError("The progress report is signed and locked.", 409);
        const review = { ...f.review };
        if (action.rescore) {
          const cur = { ...review.rescore[action.rescore.goalId] };
          if (action.rescore.p !== undefined) {
            if (action.rescore.p === null) delete cur.p;
            else cur.p = action.rescore.p;
          }
          if (action.rescore.s !== undefined) {
            if (action.rescore.s === null) delete cur.s;
            else cur.s = action.rescore.s;
          }
          review.rescore = { ...review.rescore, [action.rescore.goalId]: cur };
        }
        if (action.goal) {
          const { goalId, ...change } = action.goal;
          review.goals = {
            ...review.goals,
            [goalId]: { ...entryOf(review, goalId), ...change },
          };
        }
        if (action.comments !== undefined) review.comments = action.comments;
        if (action.outcome !== undefined) review.outcome = action.outcome;
        if (action.confirm !== undefined) review.confirm = action.confirm;
        set.ot = { ...f, review };
        note = action.rescore
          ? "COPM re-score recorded"
          : action.goal
            ? "Goal reviewed"
            : action.outcome !== undefined
              ? `Review outcome: ${action.outcome || "cleared"}`
              : "Progress review updated";
        break;
      }
      case "ot-review-sign": {
        if (!isOt(e)) throw new UserFacingError("This assessment doesn't use the OT flow.", 409);
        const f = flowOf(e);
        if (f.review.signed) throw new UserFacingError("Already signed.", 409);
        const plan = await db.plans.findOne(
          { clientId: a.clientId, needId: a.needId },
          { sort: { createdAt: -1 }, projection: { _id: 1 } },
        );
        if (!plan) throw new UserFacingError("Sign the treatment plan first.", 409);
        const p = await planDetail(u, plan._id);
        if (!["Active", "Under Review", "Paused"].includes(p.state))
          throw new UserFacingError("Sign the treatment plan first.", 409);
        const sessions = await planSessions(plan._id);
        const goals = reviewedGoals(p, f.review, sessions);
        const missing = signingChecks({
          comments: readNotes(f.review.comments).advice,
          leaving: f.review.outcome === "Discharge",
        }).find((x) => !x.ok);
        if (missing) throw new UserFacingError(`Still needed: ${missing.name.toLowerCase()}.`, 409);
        const { outcome } = f.review;
        const nextReview =
          action.nextReviewDate ||
          new Date(now.getTime() + 56 * 86_400_000).toISOString().slice(0, 10);
        // Each step can be repeated: a signature that failed half way is simply pressed again.
        const context = `Measured at the review of ${p.ref} v${p.version}`;
        for (const g of goals) {
          const { measured, conditions } = entryOf(f.review, g.id);
          const done = p.goals
            .find((x) => x.id === g.id)
            ?.points.some((x) => x.context.startsWith(context) && x.value === measured);
          if (!measured.trim() || done) continue;
          await planAction(u, plan._id, {
            type: "measure",
            goalId: g.id,
            value: measured.trim(),
            source: "Direct observation",
            context: conditions ? `${context}: ${conditions}`.slice(0, 300) : context,
            interpretation: "",
          });
        }
        const written = f.review.comments.trim() || `Progress review: ${outcome.toLowerCase()}.`;
        const notes = (written.length >= 5 ? written : `${written} Reviewed.`).slice(0, 2000);
        const carrying = outcome === "Continue plan" || outcome === "Revise goals";
        const revise = carrying && needsNewVersion(f.review, goals);
        await planAction(u, plan._id, {
          type: "review",
          decision: outcome === "Discharge" ? "Complete" : revise ? "Revise" : "Continue",
          notes,
          nextReviewDate: nextReview,
        });
        if (revise) {
          const draft = await db.plans.findOne(
            { clientId: a.clientId, needId: a.needId, version: p.version + 1 },
            { projection: { _id: 1 } },
          );
          if (draft)
            await carryReview(
              u,
              draft._id,
              goals.map((g) => ({ goalId: g.id, ...entryOf(f.review, g.id) })),
            );
        }
        if (outcome === "Reassess first" || outcome === "Refer on") {
          const refer = outcome === "Refer on";
          await insertTask(u, {
            ...taskBase(client, a),
            title: `${refer ? "Refer on" : "Reassess"} after review: ${client.name} (${a.support})`,
            category: "Care Coordination",
            status: "Assigned",
            priority: "Normal",
            team: "Clinical",
            assigneeId: u._id,
            assigneeName: u.name,
            dueAt: new Date(now.getTime() + 7 * 86_400_000),
            visibility: "Team Only",
            idemKey: `review:${a._id.toHexString()}:${refer ? "refer" : "reassess"}`,
            checklist: [
              { label: refer ? "Choose the service and refer" : "Book the reassessment" },
            ],
            historyNote: `Review signed: ${outcome.toLowerCase()}`,
          }).catch(() => undefined);
        }
        set.ot = {
          ...f,
          review: {
            ...f.review,
            signed: { by: u.name, at: now.toISOString() },
            reportSigned: null,
            snapshot: {
              planRef: p.ref,
              version: p.version,
              nextReview: outcome === "Discharge" ? "" : nextReview,
              goals,
            },
          },
        };
        note = `Progress review signed: ${outcome}`;
        break;
      }
      case "ot-review-report": {
        if (!isOt(e)) throw new UserFacingError("This assessment doesn't use the OT flow.", 409);
        const f = flowOf(e);
        const review = { ...f.review };
        if (!review.signed) throw new UserFacingError("Sign the review first.", 409);
        if (reportSignature(review))
          throw new UserFacingError("The progress report is signed and locked.", 409);
        if (action.section)
          review.sections = {
            ...review.sections,
            [action.section.key]: { body: action.section.body },
          };
        if (action.tell)
          review.comments = writeNotes({ ...readNotes(review.comments), tell: action.tell });
        if (action.sign) review.reportSigned = { by: u.name, at: now.toISOString() };
        set.ot = { ...f, review };
        note = action.sign
          ? "Progress report signed"
          : action.section
            ? `Progress report section edited: ${action.section.key}`
            : "Progress report recipients updated";
        break;
      }
      case "consent": {
        const log = { ...(e.consentLog ?? {}) };
        // Recorded as given or not given: the entry names who recorded it, not who gave it.
        if (action.state === "Obtained") log[action.key] = { by: u.name, at: now };
        else delete log[action.key];
        set.consentLog = log;
        if (action.key === "assessment") set.consent = action.state;
        else if (action.key === "sharing") set.shareConsent = action.state;
        else set.recordingConsent = action.state;
        note = `${consentTitles[action.key]} consent: ${action.state.toLowerCase()}`;
        break;
      }
      case "checkin":
        set.checkIn = {
          at: e.checkIn?.at ?? now,
          identityConfirmed: action.identityConfirmed,
          safeToProceed: action.safeToProceed,
          by: u.name,
        };
        note = `Check-in: identity ${action.identityConfirmed ? "confirmed" : "not confirmed"}, ${action.safeToProceed ? "safe to go ahead" : "not yet safe to go ahead"}`;
        break;
      case "start": {
        const issues = startIssues({ consent: e.consent, risk: e.risk });
        if (issues.length) throw new UserFacingError(issues[0]!, 409);
        if (!e.startedAt) set.startedAt = now;
        if (!e.checkIn)
          set.checkIn = { at: now, identityConfirmed: false, safeToProceed: false, by: u.name };
        note = "Assessment started";
        break;
      }
      case "linkroom": {
        if (e.mode !== "Telehealth")
          throw new UserFacingError("Only telehealth assessments use the room recording.", 409);
        const room = await roomOf(a, e);
        if (!room)
          throw new UserFacingError("There is no telehealth room for this patient yet.", 409);
        set.roomId = new ObjectId(room.sessionId);
        note = `Telehealth room recording linked (${room.recordingStatus})`;
        break;
      }
      case "respondent":
        set.respondents = [
          ...e.respondents,
          { id: randomUUID(), name: action.name, role: action.role, permission: action.permission },
        ];
        note = `Respondent added: ${action.name} (${action.role})`;
        break;
      case "respondent-update": {
        if (!e.respondents.some((r) => r.id === action.id))
          throw new UserFacingError("That person is not on the list.", 404);
        set.respondents = e.respondents.map((r) =>
          r.id === action.id
            ? { ...r, name: action.name, role: action.role, permission: action.permission }
            : r,
        );
        note = `Present: updated ${action.name} (${action.role})`;
        break;
      }
      case "respondent-remove": {
        const gone = e.respondents.find((r) => r.id === action.id);
        if (!gone) throw new UserFacingError("That person is not on the list.", 404);
        set.respondents = e.respondents.filter((r) => r.id !== action.id);
        note = `Present: removed ${gone.name} (${gone.role})`;
        break;
      }
      case "domain": {
        const d = domainsOf(e).find((x) => x.key === action.key);
        if (isStepOne(action.key) && !action.included)
          throw new UserFacingError("Who is here, consent and safety can't be left out.", 409);
        set.excluded = action.included
          ? e.excluded.filter((k) => k !== action.key)
          : [...new Set([...e.excluded, action.key])];
        note = `${d?.title ?? action.key} ${action.included ? "included" : "removed from this assessment (data kept)"}`;
        break;
      }
      case "unable":
        if (action.reason === "Other" && action.note.length < 3)
          throw new UserFacingError("Explain why it couldn't be assessed.");
        if (action.note.length < 3 && action.reason !== "Not applicable")
          throw new UserFacingError("Add a short explanation.");
        set.unable = {
          ...e.unable,
          [action.key]: { reason: action.reason, note: action.note, by: u.name, at: now },
        };
        note = `Marked unable to assess: ${action.key} (${action.reason})`;
        reason = action.note;
        break;
      case "custom":
        set.custom = [
          ...e.custom,
          {
            id: randomUUID(),
            title: action.title,
            fields: action.fields.map((f) => ({ ...f, value: "" })),
          },
        ];
        note = `Custom section added: ${action.title}`;
        break;
      case "observe": {
        if (
          (action.result === "Not attempted" ||
            action.result === "Unable to assess" ||
            action.performance === "Not assessed") &&
          action.reason.length < 3
        ) {
          throw new UserFacingError("Give the reason it wasn't attempted or assessed.");
        }
        if (
          e.mode === "Telehealth" &&
          action.source === "Direct observation" &&
          !/remote|video/i.test(action.notes)
        ) {
          throw new UserFacingError(
            "This is a telehealth assessment: label the observation as remote (add 'remote' or 'video' to the note).",
          );
        }
        set.observations = [
          ...e.observations,
          {
            id: randomUUID(),
            domain: action.domain,
            item: action.item,
            source: action.source,
            performance: action.performance,
            context: action.context,
            frequency: action.frequency,
            result: action.result,
            quality: action.quality,
            notes: action.notes,
            reason: action.reason,
            date: now,
            author: u.name,
            visitId: e.visits.at(-1)?.id ?? null,
            aiSuggested: false,
            accepted: true,
          },
        ];
        note = `Observation: ${action.item} · ${action.performance} (${action.source})`;
        break;
      }
      case "measure": {
        // M12-024: a number needs its unit and method.
        if (/^-?\d+(\.\d+)?$/.test(action.value) && (!action.unit || !action.method)) {
          throw new UserFacingError("A numeric value needs its unit and the test method.");
        }
        set.measurements = [
          ...e.measurements,
          {
            id: randomUUID(),
            parameter: action.parameter,
            value: action.value,
            unit: action.unit,
            method: action.method,
            side: action.side,
            device: action.device,
            conditions: action.conditions,
            date: now,
            author: u.name,
            reported: action.reported,
          },
        ];
        note = `Measurement: ${action.parameter} ${action.value} ${action.unit} (${action.reported ? "reported" : "measured"})`;
        break;
      }
      case "score": {
        const tool = instruments.find((i) => i.id === action.instrument);
        if (!tool) throw new UserFacingError("Choose an instrument from the registry.");
        if (tool.licence === "Unknown")
          throw new UserFacingError(
            `${tool.name} is restricted for scoring until its licence is confirmed.`,
            409,
          );
        set.scores = [
          ...e.scores,
          {
            id: randomUUID(),
            instrument: tool.name,
            version: action.version || tool.edition,
            score: action.score,
            domain: action.domain,
            assessor: u.name,
            date: now,
            notes: action.notes,
            restricted: false,
          },
        ];
        note = `Score: ${tool.name} ${action.score} (manual entry; no automatic interpretation)`;
        break;
      }
      case "evidence": {
        if (action.evidenceType === "Photo" && e.photoConsent !== "Obtained")
          throw new UserFacingError(
            "Photo capture isn't available: photo consent isn't obtained.",
            409,
          );
        set.evidence = [
          ...e.evidence,
          {
            id: randomUUID(),
            type: action.evidenceType,
            caption: action.caption,
            date: action.date,
            sensitivity: action.sensitivity,
            sharing: action.sharing,
            consent: action.evidenceType === "Photo" ? "Obtained" : "Not required",
            author: u.name,
            domain: action.domain,
          },
        ];
        note = `Evidence: ${action.evidenceType} · ${action.caption}`;
        break;
      }
      case "visit": {
        set.visits = [
          ...e.visits,
          {
            id: randomUUID(),
            date: now,
            location: action.location,
            author: u.name,
            summary: action.summary,
            paused: action.paused,
            outstanding: action.outstanding,
          },
        ];
        note = action.paused ? `Visit saved and paused: ${action.paused}` : "Visit recorded";
        if (action.outstanding.length) {
          // M12-048: continuation becomes a booking task, never a false completion.
          await continuation(u, client, a, action.outstanding);
        }
        break;
      }
      case "accept-observation":
        set.observations = e.observations.map((o) =>
          o.id === action.id
            ? { ...o, accepted: true, author: `${u.name} (accepted AI suggestion)` }
            : o,
        );
        note = "Accepted an AI-suggested observation";
        break;
      case "discard-observation": {
        const o = e.observations.find((x) => x.id === action.id);
        if (!o?.aiSuggested || o.accepted)
          throw new UserFacingError("Only an unaccepted AI suggestion can be discarded.", 409);
        set.observations = e.observations.filter((x) => x.id !== action.id);
        note = `Discarded an AI suggestion: ${o.item}`;
        break;
      }
      case "ai-report": {
        const out = await aiReport(e, a, client.name);
        set.report = {
          text: out.text,
          sections: out.sections,
          at: now,
          aiDrafted: true,
          reviewedBy: null,
          aiDisclosure: true,
        };
        if (out.suggested.length) {
          set.observations = [
            ...e.observations,
            ...out.suggested.map((s) => ({
              id: randomUUID(),
              domain: s.domain,
              item: s.item,
              source: "Other",
              performance: "Not assessed",
              context: e.mode === "Telehealth" ? "Telehealth" : "Home",
              frequency: "Unknown",
              result: "Unable to assess",
              quality: "Documented historical",
              notes: s.note,
              reason: "Suggested from visit notes; needs clinician acceptance",
              date: now,
              author: "AI suggestion",
              visitId: null,
              aiSuggested: true,
              accepted: false,
            })),
          ];
        }
        note = "AI report draft prepared (needs review)";
        break;
      }
      case "ai-notes": {
        // AI drafts one quick note per open section from what's already on record; each stays a
        // suggestion until the clinician accepts it.
        const open = domainsOf(e).filter(
          (d) =>
            (d.essential || !e.excluded.includes(d.key)) &&
            !["identity", "consent", "safety"].includes(d.key) &&
            domainState(e, d.key) === "Not started" &&
            !e.observations.some((o) => o.domain === d.key),
        );
        if (!open.length) throw new UserFacingError("Every section already has a note.", 409);
        const drafts = await aiQuickNotes(a, e, client, open, action.text);
        if (!drafts.length) {
          const names = open.map((d) => d.title).join(", ");
          throw new UserFacingError(
            action.text.trim()
              ? `What you wrote doesn't mention ${names}. Add a line about ${open.length === 1 ? "it" : "them"} and try again, or write the quick note yourself.`
              : `Nothing on record covers ${names} yet. Say what you found at the visit, then try again.`,
            409,
          );
        }
        set.observations = [
          ...e.observations,
          ...drafts.map((s) => ({
            id: randomUUID(),
            domain: s.domain,
            item: "Quick note",
            source: "Prior document" as const,
            performance: s.ability,
            context: (e.mode === "Telehealth"
              ? "Telehealth"
              : e.mode === "School"
                ? "School"
                : "Home") as "Telehealth" | "School" | "Home",
            frequency: "Unknown" as const,
            result:
              s.ability === "Independent"
                ? ("Completed safely" as const)
                : ("Completed with difficulty" as const),
            quality: "Documented historical" as const,
            notes: s.note,
            reason: "",
            date: now,
            author: "AI suggestion",
            visitId: null,
            aiSuggested: true,
            accepted: false,
          })),
        ];
        note = `AI drafted ${drafts.length} quick notes (need review)`;
        break;
      }
      case "accept-ai-notes": {
        const pending = e.observations.filter((o) => o.aiSuggested && !o.accepted).length;
        if (!pending) throw new UserFacingError("No AI notes are waiting.", 409);
        set.observations = e.observations.map((o) =>
          o.aiSuggested && !o.accepted ? { ...o, accepted: true, author: u.name } : o,
        );
        note = `Accepted ${pending} AI-drafted notes after review`;
        break;
      }
      case "review-report":
        set.report = {
          ...(e.report ?? { sections: [], aiDrafted: false, aiDisclosure: false }),
          text: action.text,
          at: now,
          reviewedBy: u.name,
        };
        note = "Report reviewed and edited by the clinician";
        break;
      case "report-draft":
        // The clinician's own wording, kept as it is typed. Editing after a review asks for a new one.
        set.report = {
          ...(e.report ?? { sections: [], aiDrafted: false, aiDisclosure: false }),
          text: action.text,
          at: e.report?.at ?? now,
          reviewedBy: null,
        };
        note = "Report narrative saved as a draft";
        break;
      case "outcome":
        set.outcome = action.outcome;
        set.outcomeNote = action.note;
        note = `Outcome: ${action.outcome}`;
        reason = action.note;
        break;
      case "submit": {
        const blockers = blockersOf(e, a);
        if (blockers.length)
          throw new UserFacingError(`Before signing: ${blockers.slice(0, 3).join(" ")}`, 409);
        set.submitted = { by: u.name, at: now };
        note = "Ready for signature";
        break;
      }
      case "sign": {
        const blockers = blockersOf(e, a);
        if (blockers.length)
          throw new UserFacingError(`Before signing: ${blockers.slice(0, 3).join(" ")}`, 409);
        if (isOt(e)) {
          // The report is what the therapist edited and confirmed; the outcome follows their next step.
          const f = flowOf(e);
          const text = reportText(f, await contextFor(client, a, e));
          e.outcome = outcomeFor(f.nextStep);
          e.outcomeNote = f.nextStep || "Report only";
          e.report = {
            text,
            sections: [],
            at: now,
            aiDrafted: false,
            reviewedBy: u.name,
            aiDisclosure: false,
          };
          set.outcome = e.outcome;
          set.outcomeNote = e.outcomeNote;
          set.report = e.report;
          set.submitted = { by: u.name, at: now };
        }
        const decision = (
          {
            "Report only": "Report only",
            "Treatment recommendation": "Treatment",
            "Further assessment": "Further assessment",
            "Referral onward": "Referral to another service",
            "No further service": "Report only",
            "Pause / not suitable": "Further assessment",
            Discharge: "Discharge",
          } as const
        )[e.outcome as Outcome];
        await db.assessments.updateOne(
          { _id: a._id },
          {
            $set: {
              status: "Signed",
              // Kept with the signature, so a later renewal never rewrites a signed report.
              signed: {
                byName: u.name,
                at: now,
                registration: (await registrationOf(a.therapistId))?.number,
              },
              consent: { obtained: e.consent === "Obtained", notes: e.consent },
              // A plan started from an OT report takes the interpretation as its rationale.
              findings: isOt(e) ? flowOf(e).interpretation : (e.report?.text ?? ""),
              recommendation: { decision, notes: e.outcomeNote },
              updatedAt: now,
            },
          },
        );
        if (e.reopenedFrom !== e.outcome) await routeOutcome(u, client, a, e.outcome as Outcome);
        set.reopenedFrom = "";
        note = `Signed by ${u.name}${cs ? " (co-sign required)" : ""}; outcome ${e.outcome}`;
        break;
      }
      case "release": {
        if (!a.signed) throw new UserFacingError("Sign the assessment before releasing it.", 409);
        if (cs && !e.coSign)
          throw new UserFacingError("Waiting for the Clinical Lead's co-signature.", 409);
        if (action.state === "Shared" && !action.recipients.length)
          throw new UserFacingError("Choose at least one authorised recipient.");
        set.release = {
          state: action.state,
          recipients: action.recipients,
          scope: action.scope,
          by: u.name,
          at: now,
        };
        if (action.state === "Shared") {
          await db.assessments.updateOne(
            { _id: a._id },
            {
              $set: {
                released: { summary: e.report?.text.slice(0, 1200) ?? "", byName: u.name, at: now },
              },
            },
          );
        }
        note = `Report ${action.state.toLowerCase()}${action.recipients.length ? `: ${action.recipients.join(", ")}` : ""}`;
        break;
      }
      case "amend": {
        if (!a.signed)
          throw new UserFacingError(
            "Edit the draft directly; amendments are for signed assessments.",
            409,
          );
        await db.assessments.updateOne(
          { _id: a._id },
          {
            $set: { status: "Amended", updatedAt: now },
            $push: {
              amendments: { reason: action.reason, text: action.text, byName: u.name, at: now },
            },
          },
        );
        note = `Addendum: ${action.reason}`;
        reason = action.reason;
        break;
      }
      case "reopen": {
        // A signed report is never edited in place: the signed version is kept as an amendment
        // entry, every step opens again, and the changed report is signed again as a new version.
        if (!a.signed)
          throw new UserFacingError("The report isn't signed yet; edit it directly.", 409);
        if (!isOt(e)) throw new UserFacingError("Add an amendment to change this assessment.", 409);
        const signedOn = a.signed.at.toLocaleDateString("en-AU", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Australia/Brisbane",
        });
        await db.assessments.updateOne(
          { _id: a._id },
          {
            $set: { status: "In Progress", signed: null, updatedAt: now },
            $push: {
              amendments: {
                reason: action.reason,
                text: `Report reopened for changes. The version signed by ${a.signed.byName} on ${signedOn} is kept in the history; the changed report is signed again.`,
                byName: u.name,
                at: now,
              },
            },
          },
        );
        set.reopenedFrom = e.outcome;
        set.submitted = null;
        set.coSign = null;
        set.release = { state: "Not released", recipients: [], scope: [], by: null, at: null };
        if (e.report)
          await col.updateOne(
            { _id: a._id },
            {
              $push: {
                signedVersions: { text: e.report.text, by: a.signed.byName, at: a.signed.at },
              },
            },
          );
        note = `Signed report reopened for changes (signed by ${a.signed.byName}, ${signedOn})`;
        reason = action.reason;
        break;
      }
      case "cancel": {
        if (a.signed)
          throw new UserFacingError(
            "A signed assessment can't be cancelled; add an addendum instead.",
            409,
          );
        await db.assessments.updateOne(
          { _id: a._id },
          { $set: { status: "Cancelled", updatedAt: now } },
        );
        note = "Assessment cancelled (no completed-service billing)";
        reason = action.reason;
        break;
      }
    }
  }
  await col.updateOne(
    { _id: a._id },
    { $set: set, $push: { history: { at: now, by: u.name, action: note, reason } } },
  );
  if (action.type !== "sign" && action.type !== "amend" && action.type !== "cancel") {
    await db.assessments.updateOne(
      { _id: a._id },
      { $set: { updatedAt: now, ...(a.status === "Draft" ? { status: "In Progress" } : {}) } },
    );
  }
  await audit(u, `Assessment ${e.ref}: ${note}`, client._id);
  const { users } = await collections();
  const ids = (
    await users
      .find({ role: { $in: ["admin", "therapist"] } }, { projection: { _id: 1 } })
      .toArray()
  ).map((x) => x._id);
  await publish(ids, "care", {
    clientId: client._id.toHexString(),
    assessment: a._id.toHexString(),
  });
  return { ok: true };
}

/* ------------------------------------------------------------------ hand-offs (sections 12 and 15) */

async function leadUser() {
  const { users } = await collections();
  return (
    (await users.findOne({
      role: "admin",
      staffRoles: { $all: ["Clinical Lead"], $nin: ["Super Admin"] },
    })) ?? (await users.findOne({ role: "admin", staffRoles: "Clinical Lead" }))
  );
}

function taskBase(client: ClientDoc, a: AssessmentDoc) {
  return {
    urgentReason: "",
    related: {
      kind: "Assessment" as const,
      ref: `${a.support}`,
      label: client.name,
      href: `/care/assessments/${a._id.toHexString()}`,
    },
    clientId: client._id,
    referralId: null,
    appointmentId: null,
    participant: client.name,
    service: a.support,
    discipline: a.discipline,
    locationType: null,
    sla: "Standard" as const,
    source: "Rule" as const,
    ruleCode: "AUT-12",
    ruleVersion: 1,
    idemKey: null,
    restrictedNote: null,
    recordingHref: null,
    suggestion: false,
    scenario: null,
  };
}

async function escalate(u: UserDoc, client: ClientDoc, a: AssessmentDoc, detail: string) {
  const lead = await leadUser();
  await insertTask(u, {
    ...taskBase(client, a),
    title: `Assessment safety review: ${client.name} (${a.support})`,
    category: "Clinical Review",
    status: lead ? "Assigned" : "New",
    priority: "High",
    team: "Clinical",
    assigneeId: lead?._id ?? null,
    assigneeName: lead?.name ?? null,
    dueAt: new Date(Date.now() + 4 * 3_600_000),
    sla: "Clinical Escalation",
    visibility: "Clinical Restricted",
    restrictedNote: detail,
    source: "Manual",
    ruleCode: null,
    ruleVersion: null,
    checklist: [
      { label: "Review the safety finding" },
      { label: "Record the decision before the assessment is finalised" },
    ],
    historyNote: "Raised from the assessment workspace",
  });
}

async function continuation(
  u: UserDoc,
  client: ClientDoc,
  a: AssessmentDoc,
  outstanding: string[],
) {
  await insertTask(u, {
    ...taskBase(client, a),
    title: `Book assessment continuation: ${client.name} (${a.support})`,
    category: "Scheduling",
    status: "New",
    priority: "Normal",
    team: "Scheduling",
    assigneeId: null,
    assigneeName: null,
    dueAt: new Date(Date.now() + 2 * 86_400_000),
    visibility: "Internal",
    checklist: [{ label: "Offer a continuation visit" }],
    note: `Outstanding: ${outstanding.join(", ")}`,
    historyNote: "Assessment paused with outstanding sections",
  });
}

async function routeOutcome(u: UserDoc, client: ClientDoc, a: AssessmentDoc, outcome: Outcome) {
  const db = await collections();
  if (outcome === "Report only" || outcome === "No further service") {
    // A service with visits still booked stays open: the patient stays on the clinician's caseload
    // and in their own care team until those visits are done or cancelled.
    const booked = await db.appointments.countDocuments({
      clientId: client._id,
      needId: a.needId,
      status: "booked",
      start: { $gte: new Date() },
    });
    if (!booked)
      await db.clients.updateOne(
        { _id: client._id, "needs.id": a.needId },
        { $set: { "needs.$.status": "completed" } },
      );
    await insertTask(u, {
      ...taskBase(client, a),
      title: `Release ${a.support} report and confirm billing: ${client.name}`,
      category: "Documentation",
      status: "New",
      priority: "Normal",
      team: "Intake",
      assigneeId: null,
      assigneeName: null,
      dueAt: new Date(Date.now() + 2 * 86_400_000),
      visibility: "Internal",
      checklist: [
        { label: "Confirm the release decision" },
        { label: "Confirm the completed service is ready for billing" },
      ],
      historyNote: "Assessment-only service closed",
    });
  } else if (outcome === "Treatment recommendation") {
    // M12-049: a proposed plan, never automatically active.
    await startPlan(u, { clientId: client._id, needId: a.needId }).catch(() => undefined);
  } else if (outcome === "Further assessment") {
    await continuation(u, client, a, ["Further assessment visit"]);
  } else if (outcome === "Referral onward") {
    await insertTask(u, {
      ...taskBase(client, a),
      title: `Refer onward: ${client.name} (${a.support})`,
      category: "Care Coordination",
      status: "New",
      priority: "Normal",
      team: "Operations",
      assigneeId: null,
      assigneeName: null,
      dueAt: new Date(Date.now() + 3 * 86_400_000),
      visibility: "Internal",
      checklist: [
        { label: "Confirm sharing consent" },
        { label: "Send the authorised summary to the receiving service" },
      ],
      historyNote: "Referral onward from assessment",
    });
  } else if (outcome === "Pause / not suitable" || outcome === "Discharge") {
    await insertTask(u, {
      ...taskBase(client, a),
      title: `${outcome}: ${client.name} (${a.support})`,
      category: "Care Coordination",
      status: "New",
      priority: "Normal",
      team: "Intake",
      assigneeId: null,
      assigneeName: null,
      dueAt: new Date(Date.now() + 3 * 86_400_000),
      visibility: "Internal",
      checklist: [{ label: "Tell the participant (operational status only)" }],
      historyNote: "Outcome from assessment",
    });
  }
}

/* ------------------------------------------------------------------ AI (section 13) */

async function aiReport(e: AssessExtDoc, a: AssessmentDoc, name: string) {
  const facts = [
    `Purpose: ${e.purpose}; location ${e.mode}; consent ${e.consent}; risk review ${e.risk}`,
    ...e.observations
      .filter((o) => o.accepted)
      .map(
        (o, i) =>
          `[O${i + 1}] ${o.domain} · ${o.item}: ${o.performance}, ${o.result}, source ${o.source}, context ${o.context}. ${o.notes}`,
      ),
    ...e.measurements.map(
      (m, i) =>
        `[M${i + 1}] ${m.parameter} ${m.value} ${m.unit}, method ${m.method}${m.reported ? " (reported, not measured)" : ""}`,
    ),
    ...e.scores.map(
      (s, i) =>
        `[S${i + 1}] ${s.instrument} ${s.version}: ${s.score} (manual entry, no interpretation)`,
    ),
    ...e.visits.map(
      (v, i) =>
        `[V${i + 1}] Visit ${v.location}: ${v.summary}${v.paused ? ` Paused: ${v.paused}` : ""}`,
    ),
    ...Object.entries(e.unable).map(([k, v]) => `[U:${k}] Unable to assess: ${v.reason} ${v.note}`),
  ];
  try {
    const out = await generateJson("assessment-report", {
      system:
        "You draft an allied health assessment report for the treating clinician to review. Use only the documented facts; cite the bracketed tag for every statement. Keep participant reports distinct from direct observation. State limitations. Never diagnose, never interpret scores beyond what is written, never recommend food or fluid textures, never assign risk severity. Also list up to three observations that the visit notes mention but that are not yet recorded as observations; these become suggestions the clinician must accept.",
      user: `Participant: ${name}. Service: ${a.support} (${a.discipline}).\n${facts.join("\n")}`,
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["text", "sections", "suggested"],
        properties: {
          text: { type: "string" },
          sections: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["heading", "body", "cites"],
              properties: {
                heading: { type: "string" },
                body: { type: "string" },
                cites: { type: "array", items: { type: "string" } },
              },
            },
          },
          suggested: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["domain", "item", "note"],
              properties: {
                domain: { type: "string" },
                item: { type: "string" },
                note: { type: "string" },
              },
            },
          },
        },
      },
      schemaName: "assessment_report",
      maxTokens: 1600,
    });
    const parsed = JSON.parse(out.text) as {
      text: string;
      sections: ReportDto["sections"];
      suggested: { domain: string; item: string; note: string }[];
    };
    return {
      text: parsed.text,
      sections: parsed.sections.slice(0, 8),
      suggested: parsed.suggested.slice(0, 3),
    };
  } catch (error) {
    rethrowDisabled(error);
    if (error instanceof AiError)
      throw new UserFacingError(`AI isn't available right now: ${error.message}`, 409);
    throw new UserFacingError("The AI answer couldn't be read. Try again.", 409);
  }
}

/**
 * Quick notes for the open sections, drafted only from what is already on record: the referral,
 * the patient's record and signed visit notes. A section with nothing on record is left out.
 */
async function aiQuickNotes(
  a: AssessmentDoc,
  e: AssessExtDoc,
  client: ClientDoc,
  open: { key: string; title: string; items: readonly string[]; hint: string }[],
  /** What the clinician said or typed about this visit: the strongest source. */
  dictation = "",
) {
  const db = await collections();
  const [referral, visits, earlier] = await Promise.all([
    db.referrals.findOne(
      { clientId: a.clientId },
      { sort: { createdAt: -1 }, projection: { data: 1 } },
    ),
    db.appointments
      .find(
        { clientId: a.clientId, $or: [{ note: { $ne: null } }, { checkIn: { $ne: null } }] },
        {
          sort: { start: -1 },
          limit: 8,
          projection: { note: 1, checkIn: 1, start: 1, purpose: 1 },
        },
      )
      .toArray(),
    db.assessments
      .find(
        { clientId: a.clientId, _id: { $ne: a._id }, status: { $in: ["Signed", "Amended"] } },
        {
          sort: { createdAt: -1 },
          limit: 3,
          projection: { support: 1, findings: 1, createdAt: 1 },
        },
      )
      .toArray(),
  ]);
  const d = referral?.data;
  const pr = client.profile;
  const day = (x: Date) => x.toISOString().slice(0, 10);
  // Every fact carries a tag, so each note can say where it came from.
  const facts = [
    ...(dictation.trim() ? [`[clinician dictation] ${dictation.trim()}`] : []),
    `[record] ${client.name}, born ${client.dateOfBirth ?? "unknown"}, lives in ${client.suburb}; funding ${client.funding}${
      client.precautions ? `; precaution: ${client.precautions}` : ""
    }${pr?.reportedDiagnosis ? `; reported diagnosis: ${pr.reportedDiagnosis.text}` : ""}${
      pr?.language ? `; language ${pr.language}${pr.interpreter ? " (interpreter)" : ""}` : ""
    }${pr?.accessibility?.length ? `; accessibility: ${pr.accessibility.join(", ")} ${pr.accessibilityNotes}` : ""}${
      client.notes ? `; record notes: ${client.notes}` : ""
    }`,
    ...(d
      ? [
          `[referral] diagnosis: ${d.clinical.diagnosis || "not given"}; behaviours of concern: ${d.clinical.behaviours} ${d.clinical.behavioursDetails}; known risk: ${d.clinical.knownRisk} ${d.clinical.riskDetails}; person present needed: ${d.clinical.personPresent ? d.clinical.personPresentDetails : "no"}`,
          `[referral] goals: ${d.goals || "none"}; comments: ${d.comments || "none"}`,
          `[referral] service at ${d.location.type}${d.location.contactNotes ? `, access: ${d.location.contactNotes}` : ""}; supports: ${d.supports
            .map((x) => `${x.support} ${x.frequency}${x.details ? ` (${x.details})` : ""}`)
            .join(
              "; ",
            )}; booking contact ${d.booking.name} (${d.booking.role}); signatory ${d.signatory.name} (${d.signatory.role})${
            d.supportCoordinator?.name ? `; support coordinator ${d.supportCoordinator.name}` : ""
          }`,
        ]
      : []),
    ...e.observations
      .filter((o) => o.accepted)
      .map((o) => `[this assessment] ${o.domain} · ${o.item}: ${o.performance}. ${o.notes}`),
    ...e.visits.map((v) => `[assessment visit ${day(v.date)}] ${v.summary}`),
    ...visits.flatMap((v) => [
      ...(v.checkIn?.notes ? [`[check-in ${day(v.start)}] ${v.checkIn.notes}`] : []),
      ...(v.note
        ? [
            `[visit note ${day(v.start)}] ${
              [v.note.subjective, v.note.objective, v.note.assessment, v.note.plan]
                .filter(Boolean)
                .join(" | ") || v.note.text
            }`,
          ]
        : []),
    ]),
    ...earlier.map((x) => `[earlier assessment ${day(x.createdAt)}, ${x.support}] ${x.findings}`),
  ];
  try {
    const out = await generateJson("assessment-quick-notes", {
      system: [
        "You are an experienced allied health clinician helping a colleague complete an assessment, so they only need to read and accept.",
        "For each section, write one clear clinical note of one or two sentences (at most 40 words) in plain Australian English. Cover what the section's items ask about where the facts allow, and be specific: who, what, how much help, which aid, where.",
        "Use only the facts given. Combine facts from different sources when they agree. Never invent a finding, measurement, aid, score or ability the facts don't support, and never diagnose. Say 'reported' for what the participant or referrer said, as opposed to what a clinician observed.",
        "State only what a fact says directly; never stretch it. 'Lives alone' does not mean independent in the community or needing no carer; 'falls risk' does not say which aid is used. A fact belongs to a section only if it answers that section's own items.",
        "The clinician dictation is what the clinician observed at this visit: it outranks every other source, and its observations are direct, not reported.",
        "End each note with its source in brackets, for example (referral) or (visit note 2026-12-04).",
        "If the facts say nothing relevant to a section, leave it out rather than guess.",
        "Choose the ability the facts support: Independent, Partial physical assistance or Full assistance / dependent.",
      ].join(" "),
      user: JSON.stringify({
        participant: client.name,
        service: `${a.support} (${a.discipline})`,
        sections: open.map((x) => ({ key: x.key, title: x.title, covers: x.items, hint: x.hint })),
        facts,
      }),
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["notes"],
        properties: {
          notes: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["key", "note", "ability"],
              properties: {
                key: { type: "string" },
                note: { type: "string" },
                ability: {
                  type: "string",
                  enum: [
                    "Independent",
                    "Partial physical assistance",
                    "Full assistance / dependent",
                  ],
                },
              },
            },
          },
        },
      },
      schemaName: "assessment_quick_notes",
      maxTokens: 2400,
    });
    const parsed = JSON.parse(out.text) as {
      notes: {
        key: string;
        note: string;
        ability: "Independent" | "Partial physical assistance" | "Full assistance / dependent";
      }[];
    };
    const keys = new Set(open.map((x) => x.key));
    return parsed.notes
      .filter((n) => keys.has(n.key) && n.note.trim().length > 2)
      .map((n) => ({ domain: n.key, note: n.note.trim().slice(0, 600), ability: n.ability }));
  } catch (error) {
    rethrowDisabled(error);
    if (error instanceof AiError)
      throw new UserFacingError(`AI isn't available right now: ${error.message}`, 409);
    throw new UserFacingError("The AI answer couldn't be read. Try again.", 409);
  }
}

export type { MeasurementDto, ScoreDto };
