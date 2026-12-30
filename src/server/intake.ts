import "server-only";
import { randomBytes } from "node:crypto";
import { MongoServerError, ObjectId } from "mongodb";
import {
  supportCatalogue,
  supportInfo,
  type Discipline,
  type Region,
  type ServiceLocation,
  type Support,
} from "@/lib/live/catalogue";
import { clinicalRules, emptyClinical, emptyFunding, fundingRules } from "@/lib/live/form-schemas";
import {
  CLINICAL_REVIEW_OPEN,
  clinicalReviewOpen,
  contactRules,
  intakeRules,
  intakeSections,
  servicesRules,
  type IntakeContact,
  type ServicesRequested,
  type CompleteIntakeInput,
  type IntakeSection,
  type PendingIntakeDto,
  intakeStatusFrom,
  pendingSummary,
  toggleSections,
  visitPurposeLabel,
  visitSettingLabel,
  alertsLine,
  urgencyLabel,
  type AddPatientInput,
  type AddPatientOnlyInput,
  type NeedRequest,
  type SafetyAlert,
  type VisitSetting,
  type AddPatientOnlyResult,
  type AddPatientResult,
  type BookingOptionsDto,
  type IntakeOutcome,
  type IntakeSettings,
  type IntakeStatus,
  type PatientMatchDto,
  type SectionValues,
  type ToggleSection,
} from "@/lib/live/intake";
import { consentItems, type ContactRole03 } from "@/lib/live/participant";
import {
  completenessGaps,
  frequencyFor,
  needsRiskReview,
  type ReferralInput,
} from "@/lib/live/referral";
import type { AppointmentPurpose, SiteInput } from "@/lib/live/scheduling";
import { slotLabel, therapistVisitLink, todayInput } from "@/lib/live/time";
import { acceptanceKind, type AcceptanceKind } from "@/lib/live/acceptance";
import { acceptanceRequest } from "./held-visits";
import { collections } from "./db";
import { findPatientDuplicates } from "./duplicates";
import { UserFacingError } from "./http";
import { adminIds, audit, notify, publish } from "./live";
import { serverLog } from "./log";
import { staffWithPermission } from "./permissions";
import { isSlotFree, isVerified, openSlots, slotsFrom } from "./matching";
import type {
  AppointmentDoc,
  AssignmentDoc,
  ClientDoc,
  ClientNeed,
  ConsentDoc,
  ContactDoc,
  ParticipantProfileDoc,
  ReferralDoc,
  TherapistDoc,
  UserDoc,
} from "./models";
import { mrnAccess, mrnHash, nextMrn } from "./mrn";
import { ensureProfile } from "./participants";
import { ensureStaff } from "./staff";
import { patientReference, regionForPostcode } from "./referrals";
import { storedIntakeSettings } from "./settings";
import { nextAptRef } from "./apt-ref";

/*
 * Adding a patient and booking their first visit as one operation (docs/patient-intake-plan.md).
 * The record-building functions are pure so they can be tested without a database; the
 * functions at the bottom do the reads, the transaction and the notifications.
 */

/** The clinic's intake rules; the plan's defaults until an admin changes them. */
export async function intakeSettings(): Promise<IntakeSettings> {
  return storedIntakeSettings();
}

/* ------------------------------------------------------------------ pure builders */

/** The service a booking asks for: the discipline's own treatment service. */
export function supportForDiscipline(discipline: Discipline): Support {
  return (
    supportCatalogue.find((s) => s.discipline === discipline && s.kind === "treatment")?.name ??
    "Other"
  );
}

/** The older five-value purpose other screens still read. */
export function legacyPurpose(input: AddPatientInput["core"]): AppointmentPurpose {
  return input.visitPurpose === "follow-up" ? "Treatment Session" : "Initial Assessment";
}

export const formatAddress = (a: {
  street: string;
  suburb: string;
  state: string;
  postcode: string;
}) =>
  [a.street, a.suburb, [a.state, a.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");

/** Where the visit happens, in the shape the schedule already uses. */
export function siteFor(
  input: AddPatientInput,
  clinic?: { name: string; address: string },
): SiteInput {
  const blank: SiteInput = {
    location: "Home",
    locationChangeReason: "",
    address: "",
    accessNotes: "",
    parking: "",
    pets: "",
    supportPerson: "",
    siteName: "",
    siteContact: "",
    sitePhone: "",
    room: "",
    permission: false,
    deviceCheck: false,
    consentPlan: false,
    attendees: "",
  };
  const { setting, place } = input.core;
  if (setting === "telehealth") return { ...blank, location: "Telehealth" };
  if (setting === "clinic") {
    return {
      ...blank,
      location: "Clinic",
      siteName: clinic?.name ?? "",
      address: clinic?.address ?? "",
    };
  }
  if (setting === "community") {
    return {
      ...blank,
      location: "Other community location",
      siteName: place.name,
      address: place.address,
    };
  }
  const a = input.sections.address;
  return a
    ? { ...blank, address: formatAddress(a), accessNotes: a.accessNotes, parking: a.parking }
    : blank;
}

function representativeRole(relationship: string): ContactRole03 {
  if (/guardian/i.test(relationship)) return "Guardian";
  if (/mother|father|parent|mum|dad/i.test(relationship)) return "Parent";
  if (/nominee/i.test(relationship)) return "Nominee";
  if (/carer/i.test(relationship)) return "Carer";
  return "Other";
}

/** Contacts for the representative and emergency sections. People verify authority later. */
export function contactsFrom(
  sections: AddPatientInput["sections"],
  byName: string,
  at: Date,
): ContactDoc[] {
  const base = {
    organisation: "",
    authorityExpires: "",
    restrictions: "",
    contactAllowed: true,
    portal: null,
    verifiedBy: null,
    verifiedAt: null,
    revoked: null,
    source: `Booking by ${byName}`,
    createdAt: at,
  };
  const out: ContactDoc[] = [];
  const r = sections.representative;
  if (r) {
    const role = representativeRole(r.relationship);
    const duties = r.mayBook ? (["Booking"] as const) : ([] as const);
    out.push({
      ...base,
      id: randomBytes(6).toString("hex"),
      role,
      name: r.name,
      relationship: r.relationship,
      phone: r.phone,
      email: r.email,
      responsibilities: [...duties, "General Communication"],
      primaryFor: [...duties],
      authorityType:
        role === "Parent" || role === "Guardian"
          ? "Parent/Guardian"
          : role === "Nominee"
            ? "Legal Nominee"
            : "Consent-Based Delegate",
      authorityScope: [
        "View",
        "Communicate",
        ...(r.mayBook ? (["Schedule"] as const) : []),
        ...(r.mayReceiveReports ? (["Receive documents", "Approved reports"] as const) : []),
      ],
      state: "Unverified",
    });
  }
  const e = sections.emergency;
  if (e) {
    out.push({
      ...base,
      id: randomBytes(6).toString("hex"),
      role: "Emergency Contact",
      name: e.name,
      relationship: e.relationship,
      phone: e.phone,
      email: "",
      responsibilities: ["Emergency"],
      primaryFor: ["Emergency"],
      authorityType: "None",
      authorityScope: [],
      state: "Unverified",
    });
  }
  return out;
}

/** Every consent starts as Not asked; the consents section records the two asked at booking. */
export function consentsFrom(
  c: SectionValues["consents"] | undefined,
  byName: string,
  at: Date,
): ConsentDoc[] {
  return consentItems.map((item) => {
    const state =
      item.key === "general-care"
        ? c?.generalCare
        : item.key === "privacy-notice"
          ? c?.privacyNotice
          : undefined;
    if (!c || !state || state === "Not asked") {
      return {
        key: item.key,
        state: "Not asked",
        version: "",
        respondent: "",
        recordedBy: "",
        at: null,
        scope: [],
        note: "",
        history: [],
      };
    }
    const note = "Recorded at booking";
    return {
      key: item.key,
      state,
      version: "2026.1",
      respondent: c.respondent,
      recordedBy: byName,
      at,
      scope: [],
      note,
      history: [{ state, respondent: c.respondent, recordedBy: byName, at, note }],
    };
  });
}

/** The alerts and the clinical section's precautions, as the one line therapists read. */
export function precautionsWithAlerts(input: {
  sections: Pick<AddPatientInput["sections"], "clinical">;
  alerts?: readonly SafetyAlert[] | undefined;
  allergyNote?: string | undefined;
}): string | null {
  const parts = [
    alertsLine(input.alerts ?? [], input.allergyNote ?? ""),
    precautionsFrom(input.sections.clinical) ?? "",
  ].filter((p) => p.trim());
  return parts.length ? parts.join(". ") : null;
}

/** What every visiting clinician must know, from the clinical section. */
export function precautionsFrom(c: SectionValues["clinical"] | undefined): string | null {
  if (!c) return null;
  const parts = [
    c.precautions,
    c.knownRisk === "Yes" ? `Known risk: ${c.riskDetails || "details not given"}` : "",
    c.behaviours === "Yes"
      ? `Behaviours of concern: ${c.behavioursDetails || "details not given"}`
      : "",
    c.personPresent ? `Must be present: ${c.personPresentDetails}` : "",
    c.allergies ? `Allergies or medicines: ${c.allergies}` : "",
  ].filter((p) => p.trim());
  return parts.length ? parts.join(". ") : null;
}

export function profileFrom(
  input: Pick<AddPatientInput, "sections"> & {
    core: Pick<AddPatientInput["core"], "contactMethod">;
  },
  byName: string,
  at: Date,
  fallbackSuburb: string,
): ParticipantProfileDoc {
  const { address, communication, clinical } = input.sections;
  const source = `Booking by ${byName}`;
  const from = { source, verifiedBy: null, at };
  return {
    manualStatus: null,
    statusNote: null,
    preferredName: "",
    pronouns: "",
    address: address
      ? {
          street: address.street,
          suburb: address.suburb,
          state: address.state,
          postcode: address.postcode,
        }
      : { street: "", suburb: fallbackSuburb, state: "QLD", postcode: "" },
    addressHistory: [],
    language: communication?.language ?? "",
    interpreter: communication?.interpreter ?? false,
    accessibility: communication?.accessibility ?? [],
    accessibilityNotes: communication?.notes ?? "",
    contactMode: input.core.contactMethod,
    contactTime: communication?.contactTime ?? "",
    provenance: Object.fromEntries(
      ["name", "dateOfBirth", "email", "phone", "contactMode", ...(address ? ["address"] : [])].map(
        (f) => [f, from],
      ),
    ),
    reportedDiagnosis: clinical?.diagnosis ? { text: clinical.diagnosis, source } : null,
  };
}

type NewPatientContext = {
  clientId: ObjectId;
  userId: ObjectId;
  createdBy: ObjectId;
  mrn: string;
  byName: string;
  at: Date;
  therapist: Pick<TherapistDoc, "_id" | "region">;
  needId: string;
  outcome: IntakeOutcome;
  /** The referral recorded with this booking, when the referral section was on. */
  referralId?: ObjectId | null;
};

/** What the form adds to a new patient beyond the core and the sections. */
export type IntakeExtras = {
  services?: ServicesRequested | undefined;
  contacts?: IntakeContact[] | undefined;
  goals?: string | undefined;
  comments?: string | undefined;
};

/** Checks the services and contacts the same way the form does; the server never trusts the browser. */
export function extrasIssues(x: IntakeExtras): string[] {
  const issues = [...servicesRules(x.services ?? []), ...contactRules(x.contacts ?? [])].map(
    (i) => i.message,
  );
  if ((x.services ?? []).some((s) => supportInfo(s.support).discipline === null)) {
    issues.push('Choose a support with a set therapy type; "Other" is recorded in a referral');
  }
  return issues;
}

/**
 * One service request per support asked for, left for the care board to allot a therapist. A
 * support that the booked visit already covers (same therapy type) isn't doubled up.
 */
export function extraNeeds(
  services: ServicesRequested | undefined,
  at: Date,
  covered?: Discipline,
): ClientNeed[] {
  const out: ClientNeed[] = [];
  for (const s of services ?? []) {
    const discipline = supportInfo(s.support).discipline;
    if (!discipline || discipline === covered) continue;
    out.push({
      id: randomBytes(6).toString("hex"),
      support: s.support,
      discipline,
      frequency: frequencyFor(s),
      details: [s.nursingType, s.details, s.frequency === "Other" ? s.frequencyOther : ""]
        .filter(Boolean)
        .join(" · "),
      location: "Home",
      status: "needs-therapist",
      therapistId: null,
      source: "direct",
      openedAt: at,
    });
  }
  return out;
}

const contactRoleFor: Record<IntakeContact["role"], ContactRole03> = {
  Participant: "Participant",
  "Parent or guardian": "Parent",
  "Plan nominee": "Nominee",
  "CSO or OPG": "Guardian",
  "Support coordinator": "Support Coordinator",
  Other: "Other",
};
const contactDuties = {
  Signatory: ["Consent/Signatory"],
  "Booking contact": ["Booking", "General Communication"],
  "Support coordinator": ["Clinical Coordination"],
} as const;

/** The signatory, booking contact and support coordinator rows, as unverified contacts. */
export function extraContactsFrom(
  list: IntakeContact[] | undefined,
  byName: string,
  at: Date,
): ContactDoc[] {
  return (list ?? [])
    .filter((c) => c.name.trim() !== "")
    .map((c) => {
      const role = contactRoleFor[c.role];
      const duties = [...contactDuties[c.kind]];
      return {
        id: randomBytes(6).toString("hex"),
        role,
        name: c.name.trim(),
        organisation: "",
        relationship: c.kind,
        phone: c.phone,
        email: c.email.toLowerCase(),
        responsibilities: duties,
        primaryFor: c.kind === "Support coordinator" ? [] : duties.slice(0, 1),
        authorityType: "None" as const,
        authorityScope: c.kind === "Support coordinator" ? ["Communicate" as const] : [],
        authorityExpires: "",
        restrictions: "",
        contactAllowed: true,
        portal: null,
        state: "Unverified" as const,
        verifiedBy: null,
        verifiedAt: null,
        revoked: null,
        source: `Booking by ${byName}`,
        createdAt: at,
      };
    });
}

/** The patient's notes: the reason for the visit, then goals and comments. */
export const notesFrom = (reason: string, x: IntakeExtras) =>
  [
    reason,
    x.goals?.trim() && `Goals: ${x.goals.trim()}`,
    x.comments?.trim() && `Comments: ${x.comments.trim()}`,
  ]
    .filter(Boolean)
    .join("\n");

/** The reported risk on a direct add, as an open review for a Clinical Lead. */
export function withClinicalReview(
  status: IntakeStatus,
  sections: AddPatientInput["sections"],
  at: Date,
): IntakeStatus {
  return sections.clinical && needsRiskReview({ clinical: sections.clinical })
    ? { ...status, clinicalReview: { state: "pending", requestedAt: at } }
    : status;
}

/** A new patient record from the form: the core, every section that was on, and intake status. */
export function newPatientRecord(input: AddPatientInput, ctx: NewPatientContext): ClientDoc {
  const { core, sections } = input;
  const { funding, emergency, referral } = sections;
  const suburb = sections.address?.suburb || "To confirm";
  return {
    _id: ctx.clientId,
    mrn: ctx.mrn,
    profile: profileFrom(input, ctx.byName, ctx.at, suburb),
    contacts: [
      ...contactsFrom(sections, ctx.byName, ctx.at),
      ...extraContactsFrom(input.contacts, ctx.byName, ctx.at),
    ],
    consents: consentsFrom(sections.consents, ctx.byName, ctx.at),
    name: `${core.firstName} ${core.lastName}`.trim(),
    dateOfBirth: core.dateOfBirth || null,
    email: core.email,
    phone: core.phone || null,
    suburb,
    // Where they live decides the region; the clinician's region only when there's no address yet.
    region:
      (sections.address && regionForPostcode(sections.address.postcode)) || ctx.therapist.region,
    funding: funding?.source ?? "Private",
    fundingDetails:
      funding && funding.source === "NDIS"
        ? {
            payer: funding.planManagerCompany || funding.planType,
            payerEmail: funding.planManagerEmail,
            ndisNumber: funding.ndisNumber,
            planEndDate: funding.planEndDate,
            planType: funding.planType,
          }
        : null,
    needs: [
      newNeed(input, ctx.needId, ctx.therapist._id, ctx.at, ctx.referralId ?? null),
      ...extraNeeds(input.services, ctx.at, core.discipline),
    ],
    notes: notesFrom(core.reason, input),
    emergencyContact: emergency
      ? { name: emergency.name, relationship: emergency.relationship, phone: emergency.phone }
      : null,
    precautions: precautionsWithAlerts(input),
    ...(input.alerts?.length ? { alerts: input.alerts } : {}),
    referralSource: referral ? { ...referral, byName: ctx.byName, at: ctx.at } : null,
    intake: withClinicalReview(
      intakeStatusFrom(ctx.outcome, "direct", ctx.byName, ctx.at),
      sections,
      ctx.at,
    ),
    userId: ctx.userId,
    createdBy: ctx.createdBy,
    createdAt: ctx.at,
  };
}

type NewPatientOnlyContext = Omit<NewPatientContext, "therapist" | "needId" | "referralId">;

/**
 * A patient added with no visit: no course of care or clinician yet, and the region comes from
 * the address when there is one. Booking later opens the course of care.
 */
export function newPatientOnlyRecord(
  input: AddPatientOnlyInput,
  ctx: NewPatientOnlyContext,
): ClientDoc {
  const { core, sections } = input;
  const { funding, emergency, referral } = sections;
  const suburb = sections.address?.suburb || "To confirm";
  return {
    _id: ctx.clientId,
    mrn: ctx.mrn,
    profile: profileFrom(input, ctx.byName, ctx.at, suburb),
    contacts: [
      ...contactsFrom(sections, ctx.byName, ctx.at),
      ...extraContactsFrom(input.contacts, ctx.byName, ctx.at),
    ],
    consents: consentsFrom(sections.consents, ctx.byName, ctx.at),
    name: `${core.firstName} ${core.lastName}`.trim(),
    dateOfBirth: core.dateOfBirth || null,
    email: core.email,
    phone: core.phone || null,
    suburb,
    region: (sections.address && regionForPostcode(sections.address.postcode)) || "Brisbane North",
    funding: funding?.source ?? "Private",
    fundingDetails:
      funding && funding.source === "NDIS"
        ? {
            payer: funding.planManagerCompany || funding.planType,
            payerEmail: funding.planManagerEmail,
            ndisNumber: funding.ndisNumber,
            planEndDate: funding.planEndDate,
            planType: funding.planType,
          }
        : null,
    needs: extraNeeds(input.services, ctx.at),
    notes: notesFrom("", input),
    emergencyContact: emergency
      ? { name: emergency.name, relationship: emergency.relationship, phone: emergency.phone }
      : null,
    precautions: precautionsWithAlerts(input),
    ...(input.alerts?.length ? { alerts: input.alerts } : {}),
    referralSource: referral ? { ...referral, byName: ctx.byName, at: ctx.at } : null,
    intake: withClinicalReview(
      intakeStatusFrom(ctx.outcome, "direct", ctx.byName, ctx.at),
      sections,
      ctx.at,
    ),
    userId: ctx.userId,
    createdBy: ctx.createdBy,
    createdAt: ctx.at,
  };
}

const locationFor = (setting: VisitSetting): ServiceLocation =>
  setting === "telehealth"
    ? "Telehealth"
    : setting === "community"
      ? "Other community location"
      : setting === "clinic"
        ? "Clinic"
        : "Home";

/** A service request for a patient added with no visit, left for scheduling to allot. */
export function requestedNeed(need: NeedRequest, at: Date): ClientNeed {
  return {
    id: randomBytes(6).toString("hex"),
    support: supportForDiscipline(need.discipline),
    discipline: need.discipline,
    frequency: "Assessment",
    location: locationFor(need.setting),
    status: "needs-therapist",
    therapistId: null,
    concern: need.reason,
    source: "direct",
    openedAt: at,
    urgency: need.urgency,
    reasonCode: need.reasonCode,
  };
}

export function newNeed(
  input: AddPatientInput,
  needId: string,
  therapistId: ObjectId,
  at: Date,
  referralId: ObjectId | null = null,
): ClientNeed {
  const { core, sections } = input;
  return {
    id: needId,
    support: supportForDiscipline(core.discipline),
    discipline: core.discipline,
    frequency: "Assessment",
    location: locationFor(core.setting),
    status: "assigned",
    therapistId,
    concern: core.reason,
    urgency: core.urgency,
    ...(core.reasonCode ? { reasonCode: core.reasonCode } : {}),
    source: sections.referral ? "referral" : "direct",
    openedAt: at,
    ...(referralId ? { referralId } : {}),
  };
}

type VisitContext = {
  appointmentId: ObjectId;
  clientId: ObjectId;
  therapistId: ObjectId;
  needId: string;
  ref: string;
  at: Date;
  /** The referral recorded with this booking, which wins over one picked from the record. */
  referralId?: ObjectId | null;
  /** Where clinic visits happen, from the intake settings. */
  clinic?: { name: string; address: string } | undefined;
};

export function visitRecord(input: AddPatientInput, ctx: VisitContext): AppointmentDoc {
  const { core } = input;
  const start = new Date(core.start);
  return {
    _id: ctx.appointmentId,
    therapistId: ctx.therapistId,
    clientId: ctx.clientId,
    discipline: core.discipline,
    start,
    end: new Date(start.getTime() + core.minutes * 60_000),
    status: "booked",
    holdsSlot: true,
    needId: ctx.needId,
    modality: core.setting === "telehealth" ? "Telehealth" : "In person",
    ref: ctx.ref,
    site: siteFor(input, ctx.clinic),
    urgency: core.urgency,
    ...(core.reasonCode ? { reasonCode: core.reasonCode } : {}),
    purpose: legacyPurpose(core),
    visitPurpose: core.visitPurpose,
    setting: core.setting,
    reason: core.reason,
    idempotencyKey: input.idempotencyKey,
    referralId: ctx.referralId ?? (core.referralId ? new ObjectId(core.referralId) : null),
    planId: core.planId ? new ObjectId(core.planId) : null,
    followUpOf: core.followUpOf ? new ObjectId(core.followUpOf) : null,
    createdAt: ctx.at,
  };
}

/**
 * A referral recorded with the booking that is still missing something holds the slot as
 * tentative ("Awaiting referral review"); accepting the referral confirms the visit.
 */
export function holdsForReferral(
  visit: AppointmentDoc,
  referral: Pick<ReferralDoc, "gaps"> | null,
): boolean {
  if (!referral?.gaps.length) return false;
  visit.status = "tentative";
  return true;
}

/**
 * The fields to change on an existing patient: only sections that were switched on. Intake
 * status is updated only where the record already tracks it.
 */
export function existingPatientUpdate(
  client: ClientDoc,
  input: Pick<AddPatientInput, "sections" | "alerts" | "allergyNote">,
  byName: string,
  at: Date,
): Partial<ClientDoc> {
  const { sections } = input;
  const set: Partial<ClientDoc> = {};
  const profile = client.profile;
  if (profile) {
    const p = { ...profile };
    if (sections.address) {
      const { street, suburb, state, postcode } = sections.address;
      p.address = { street, suburb, state, postcode };
      set.suburb = suburb;
    }
    if (sections.communication) {
      const c = sections.communication;
      Object.assign(p, {
        language: c.language,
        interpreter: c.interpreter,
        accessibility: c.accessibility,
        accessibilityNotes: c.notes,
        contactTime: c.contactTime,
      });
    }
    if (sections.clinical?.diagnosis) {
      p.reportedDiagnosis = { text: sections.clinical.diagnosis, source: `Booking by ${byName}` };
    }
    if (sections.address || sections.communication || sections.clinical) set.profile = p;
  }
  const added = contactsFrom(sections, byName, at);
  if (added.length) set.contacts = [...(client.contacts ?? []), ...added];
  if (sections.consents && client.consents) {
    const fresh = consentsFrom(sections.consents, byName, at);
    set.consents = client.consents.map((c) => {
      const f = fresh.find((x) => x.key === c.key);
      return f && f.state !== "Not asked" ? { ...f, history: [...c.history, ...f.history] } : c;
    });
  }
  if (sections.funding) set.funding = sections.funding.source;
  if (sections.emergency) {
    const e = sections.emergency;
    set.emergencyContact = { name: e.name, relationship: e.relationship, phone: e.phone };
  }
  const fresh = (input.alerts ?? []).filter((a) => !(client.alerts ?? []).includes(a));
  if (fresh.length) set.alerts = [...(client.alerts ?? []), ...fresh];
  const precautions = precautionsWithAlerts({ ...input, alerts: fresh });
  if (precautions) {
    set.precautions = client.precautions ? `${client.precautions}. ${precautions}` : precautions;
  }
  if (sections.referral) set.referralSource = { ...sections.referral, byName, at };
  if (client.intake) {
    const next: IntakeStatus = { ...client.intake, sections: { ...client.intake.sections } };
    for (const s of toggleSections) {
      if (sections[s]) next.sections[s] = { state: "complete", reason: "", byName, at };
    }
    const pending = Object.values(next.sections).some((x) => x.state === "pending");
    next.state = pending ? "pending" : "complete";
    set.intake = next;
  }
  return set;
}

/** Which sections the person sent that they aren't allowed to record. */
export function forbiddenSections(
  input: Pick<AddPatientInput, "sections">,
  canClinical: boolean,
): ToggleSection[] {
  return !canClinical && input.sections.clinical ? ["clinical"] : [];
}

/* ------------------------------------------------------------------ database */

const isDuplicateKey = (e: unknown, field: string) =>
  e instanceof MongoServerError &&
  e.code === 11000 &&
  Object.keys((e.keyPattern as Record<string, unknown> | undefined) ?? {}).includes(field);

/**
 * The email the patient's app account signs up with. A real email is used as given, and refused
 * when another account has it, so two people never share a sign-in. Only the phone-booking shortcut
 * can arrive without one; it gets a placeholder that can't receive mail until intake records it.
 */
export function placeholderEmail(clientId: ObjectId) {
  return `pending-${clientId.toHexString()}@intake.medisense.invalid`;
}

export async function accountEmailFor(email: string, clientId: ObjectId): Promise<string> {
  const wanted = email.trim().toLowerCase();
  if (!wanted) return placeholderEmail(clientId);
  const { users } = await collections();
  if (await users.findOne({ email: wanted }, { projection: { _id: 1 } })) {
    throw new UserFacingError(
      "An account already uses this email. If it's the same person, find them by name and book from their record.",
      409,
    );
  }
  return wanted;
}

/**
 * Tells the team a patient was added. Clinical details never go in the notification: a reported
 * risk only says that a review is needed, and only Clinical Leads and Super Admins are told.
 */
export function newPatientNotices(args: {
  name: string;
  mrn: string;
  clientId: string;
  needsReview: boolean;
}) {
  const href = `/care/${args.clientId}`;
  return {
    team: {
      title: `New patient: ${args.name} (${args.mrn})`,
      body: "Added to the patient list. Intake items that are still open show on their record.",
      href,
    },
    review: args.needsReview
      ? {
          title: `Clinical review needed: ${args.mrn}`,
          body: "A new patient reported something that needs a Clinical Lead's review.",
          href: `${href}?intake=review`,
        }
      : null,
  };
}

/** A failed notification never undoes the patient or the booking. */
const noticeFailed = (e: unknown) =>
  serverLog(`New patient notification failed: ${e instanceof Error ? e.message : String(e)}`);

export async function tellNewPatient(
  admin: Pick<UserDoc, "_id">,
  args: { name: string; mrn: string; clientId: ObjectId; risk: boolean },
) {
  const notices = newPatientNotices({
    name: args.name,
    mrn: args.mrn,
    clientId: args.clientId.toHexString(),
    needsReview: args.risk,
  });
  const [managers, processors, leads] = await Promise.all([
    staffWithPermission("schedule.manage"),
    staffWithPermission("referrals.process"),
    notices.review ? staffWithPermission("referrals.triage") : Promise.resolve([]),
  ]);
  const seen = new Set<string>([admin._id.toHexString()]);
  const unique = (ids: ObjectId[]) =>
    ids.filter((id) => !seen.has(id.toHexString()) && Boolean(seen.add(id.toHexString())));
  // Clinical Leads are picked first, so they get the review notice rather than the general one.
  const lead = unique(leads);
  const team = unique([...managers, ...processors]);
  await notify(team, notices.team);
  if (notices.review) await notify(lead, notices.review);
}

type Db = Awaited<ReturnType<typeof collections>>;

/** A clinician who is working, verified, and provides the therapy type: the only kind that can take a visit. */
export async function loadVerifiedClinician(
  db: Db,
  therapistId: string,
  discipline: Discipline,
): Promise<TherapistDoc> {
  const found = await db.therapists.findOne({ _id: new ObjectId(therapistId) });
  if (!found || found.active === false) {
    throw new UserFacingError("Choose a clinician who's working.", 409);
  }
  const t = await ensureStaff(db.db, found);
  if (!isVerified(t)) {
    throw new UserFacingError(`${t.name} isn't verified yet, so they can't take visits.`, 409);
  }
  if (t.discipline !== discipline) {
    throw new UserFacingError(`${t.name} doesn't provide ${discipline}.`, 400);
  }
  return t;
}

/** Refuses a time the clinician no longer has free. */
export async function assertSlotFree(db: Db, t: TherapistDoc, start: Date, minutes: number) {
  const held = await db.appointments
    .find({ therapistId: t._id, holdsSlot: true, start: { $gte: new Date() } })
    .toArray();
  if (!isSlotFree({ ...t, sessionMinutes: minutes }, start, held)) {
    throw new UserFacingError(`${slotLabel(start)} was just taken. Choose another time.`, 409);
  }
}

/** Clinicians with free times that fit the chosen visit length. */
export async function bookingOptions(
  user: UserDoc,
  minutes: number,
  canClinical: boolean,
  /** From a Calendar click: that clinician's free times that day from then are added first. */
  around?: { therapistId: string; at: Date } | null,
  /** A clinician booking for themselves sees only their own times. */
  onlyTherapistId?: ObjectId | null,
): Promise<BookingOptionsDto> {
  void user;
  const { therapists, appointments, db } = await collections();
  const everyone = await Promise.all(
    (await therapists.find({ active: { $ne: false } }).toArray()).map((t) => ensureStaff(db, t)),
  );
  const team = everyone
    .filter((t) => isVerified(t) && (!onlyTherapistId || t._id.equals(onlyTherapistId)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const held = await appointments.find({ holdsSlot: true, start: { $gte: new Date() } }).toArray();
  return {
    settings: await intakeSettings(),
    canClinical,
    clinicians: team.map((t) => {
      const sized = { ...t, sessionMinutes: minutes || t.sessionMinutes };
      const own = held.filter((a) => a.therapistId.equals(t._id));
      const soon = openSlots(sized, own, { limit: 8, perDay: 2 });
      // What's left of today comes first, so same-day bookings are possible.
      const rest = slotsFrom(sized, own, new Date(), 4);
      const near =
        around && t._id.toHexString() === around.therapistId
          ? slotsFrom(sized, own, around.at)
          : [];
      return {
        id: t._id.toHexString(),
        name: t.name,
        discipline: t.discipline,
        region: t.region,
        sessionMinutes: t.sessionMinutes,
        caseloadScore: t.caseloadScore,
        slots: [...new Set([...near, ...rest, ...soon].map((d) => d.toISOString()))].sort(),
      };
    }),
  };
}

const digits = (v: string) => v.replace(/\D/g, "");
const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Patients matching a name, MRN, phone or date of birth (YYYY-MM-DD or DD/MM/YYYY). */
export async function searchPatients(
  q: string,
  /** A clinician's own caseload only: patients with a course of care assigned to them. */
  ownTherapistId?: ObjectId | null,
): Promise<PatientMatchDto[]> {
  const text = q.trim();
  if (text.length < 2) return [];
  const { clients } = await collections();
  const or: Record<string, unknown>[] = [
    { name: { $regex: escape(text), $options: "i" } },
    { mrn: { $regex: escape(text), $options: "i" } },
  ];
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (dmy) {
    or.push({ dateOfBirth: `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}` });
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) or.push({ dateOfBirth: text });
  const scope = ownTherapistId
    ? { needs: { $elemMatch: { therapistId: ownTherapistId, status: { $ne: "completed" } } } }
    : {};
  const found = await clients
    .find({ $and: [{ $or: or }, scope] })
    .project<ClientDoc>({
      name: 1,
      mrn: 1,
      dateOfBirth: 1,
      suburb: 1,
      phone: 1,
      email: 1,
      needs: 1,
      intake: 1,
      region: 1,
      alerts: 1,
      funding: 1,
      profile: 1,
      contacts: 1,
      consents: 1,
      referralSource: 1,
      precautions: 1,
      discharged: 1,
    })
    .limit(8)
    .toArray();
  // Phone numbers are stored with spaces, so they're matched on digits after the query.
  const byPhone =
    digits(text).length >= 6 && found.length < 8
      ? (
          await clients
            .find({ phone: { $ne: null }, ...scope })
            .project<ClientDoc>({
              name: 1,
              mrn: 1,
              dateOfBirth: 1,
              suburb: 1,
              phone: 1,
              email: 1,
              needs: 1,
              intake: 1,
              region: 1,
              alerts: 1,
              funding: 1,
              profile: 1,
              contacts: 1,
              consents: 1,
              referralSource: 1,
              precautions: 1,
            })
            .toArray()
        ).filter((c) => digits(c.phone ?? "").includes(digits(text)))
      : [];
  const seen = new Set<string>();
  return [...found, ...byPhone]
    .filter((c) => !seen.has(c._id.toHexString()) && Boolean(seen.add(c._id.toHexString())))
    .slice(0, 8)
    .map((c) => {
      const [firstName = "", ...rest] = c.name.split(" ");
      return {
        id: c._id.toHexString(),
        name: c.name,
        firstName,
        lastName: rest.join(" "),
        mrn: c.mrn ?? null,
        dateOfBirth: c.dateOfBirth,
        suburb: c.profile?.address.suburb || c.suburb,
        street: c.profile?.address.street ?? "",
        postcode: c.profile?.address.postcode ?? "",
        phone: c.phone ?? "",
        email: c.email,
        services: c.needs.filter((n) => n.status !== "completed").map((n) => n.support),
        pendingIntake: Object.values(c.intake?.sections ?? {}).filter((s) => s.state === "pending")
          .length,
        onRecord: onRecordOf(c),
        region: c.region,
        therapistIds: [
          ...new Set(
            c.needs
              .filter((n) => n.status !== "completed" && n.therapistId)
              .map((n) => n.therapistId?.toHexString() ?? ""),
          ),
        ].filter(Boolean),
        alerts: c.alerts ?? [],
        funding: c.funding,
      };
    });
}

export const checkDuplicates = findPatientDuplicates;

const REPRESENTATIVES: readonly string[] = ["Parent", "Guardian", "Nominee", "Carer", "Other"];

/** Sections an existing record already holds, so a rule doesn't ask for them again. */
export function onRecordOf(
  c: Pick<
    ClientDoc,
    "intake" | "profile" | "contacts" | "needs" | "referralSource" | "precautions" | "consents"
  > &
    Partial<Pick<ClientDoc, "emergencyContact">>,
): ToggleSection[] {
  const held: Record<ToggleSection, boolean> = {
    address: Boolean(c.profile?.address.street),
    representative: Boolean(
      c.contacts?.some((x) => REPRESENTATIVES.includes(x.role) && !x.revoked),
    ),
    funding: true,
    referral: c.needs.some((n) => n.referralId) || Boolean(c.referralSource),
    clinical: Boolean(c.precautions) || Boolean(c.profile?.reportedDiagnosis),
    communication: Boolean(c.profile?.language),
    consents: Boolean(c.consents?.some((x) => x.key === "general-care" && x.state === "Given")),
    emergency: Boolean(c.emergencyContact),
  };
  // Where intake tracks a section, its recorded state wins over what the fields suggest.
  return toggleSections.filter((s) => {
    const tracked = c.intake?.sections[s]?.state;
    return tracked ? tracked !== "pending" : held[s];
  });
}

/** The rules see the patient as recorded, not as the browser sent them. */
export function draftForExisting(input: AddPatientInput, c: ClientDoc) {
  const dateOfBirth = c.dateOfBirth ?? "";
  return {
    ...input,
    core: {
      ...input.core,
      dateOfBirth,
      dobSkipReason: dateOfBirth ? "" : "Not on the patient record yet",
      phone: c.phone || input.core.phone,
      email: c.email || input.core.email,
    },
    onRecord: onRecordOf(c),
  };
}

async function replay(key: string): Promise<AddPatientResult | null> {
  const { appointments, clients } = await collections();
  const visit = await appointments.findOne({ idempotencyKey: key });
  if (!visit) return null;
  const client = await clients.findOne(
    { _id: visit.clientId },
    { projection: { mrn: 1, name: 1, intake: 1 } },
  );
  const pending = Object.entries(client?.intake?.sections ?? {})
    .filter(([, s]) => s.state === "pending")
    .map(([k]) => k as IntakeSection);
  return {
    ref: visit.ref ?? "",
    mrn: client?.mrn ?? "",
    clientId: visit.clientId.toHexString(),
    appointmentId: visit._id.toHexString(),
    summary: `${visit.ref ?? "The visit"} is already booked for ${client?.name ?? "this patient"}, ${slotLabel(visit.start)}.`,
    pending,
    replayed: true,
  };
}

/**
 * Adds a new patient (or reuses an existing one) and books the visit in one transaction. A retry
 * with the same key returns the booking already made; two bookings for one slot can't both win.
 */
export async function addPatientAndBook(
  admin: UserDoc,
  input: AddPatientInput,
  canClinical: boolean,
  { emailOptional = false, bySelf = false }: { emailOptional?: boolean; bySelf?: boolean } = {},
): Promise<AddPatientResult> {
  const earlier = await replay(input.idempotencyKey);
  if (earlier) return earlier;

  if (forbiddenSections(input, canClinical).length) {
    throw new UserFacingError("Only intake staff can record clinical and safety details.", 400);
  }
  const settings = await intakeSettings();
  if (input.core.setting === "clinic" && !settings.clinicSite?.name.trim()) {
    throw new UserFacingError(
      "No clinic site is set up yet. Choose home, telehealth or another place.",
      400,
    );
  }
  const extra = extrasIssues(input);
  if (extra.length) throw new UserFacingError(extra.join(". "), 400);
  if (
    input.mode === "new" &&
    input.sections.clinical &&
    needsRiskReview({ clinical: input.sections.clinical })
  ) {
    throw new UserFacingError(
      "A risk was reported, so a Clinical Lead reviews it before any visit is booked. Add the patient without a visit.",
      409,
    );
  }
  const db = await collections();
  let existing: ClientDoc | null = null;
  if (input.mode === "existing") {
    const found = await db.clients.findOne({ _id: new ObjectId(input.clientId) });
    if (!found) throw new UserFacingError("Patient not found.", 404);
    existing = await ensureProfile(db.db, found);
    if (existing.discharged) {
      throw new UserFacingError(
        `${existing.name} is discharged. Reopen their record before booking.`,
        409,
      );
    }
    if (clinicalReviewOpen(existing)) throw new UserFacingError(CLINICAL_REVIEW_OPEN, 409);
  }
  const draft = existing ? draftForExisting(input, existing) : input;
  const outcome = intakeRules({ ...draft, emailOptional }, settings, todayInput());
  if (outcome.blockers.length) {
    throw new UserFacingError(outcome.blockers.map((b) => b.message).join(". "), 400);
  }

  const t = await loadVerifiedClinician(db, input.core.therapistId, input.core.discipline);
  const start = new Date(input.core.start);
  await assertSlotFree(db, t, start, input.core.minutes);

  const now = new Date();
  const appointmentId = new ObjectId();
  let onHold = false;
  // Whether the clinician has to accept before this is confirmed (lib/live/acceptance.ts).
  let kind: AcceptanceKind | null = null;
  let request: AssignmentDoc | null = null;
  const ref = await nextAptRef();
  // A referral recorded while booking goes through the usual intake review as its own record.
  const referralId = input.sections.referral ? new ObjectId() : null;
  const referralFor = async (clientId: ObjectId, mrn: string) =>
    referralId
      ? referralFromBooking(input, {
          referralId,
          clientId,
          mrn,
          reference: await patientReference(mrn),
          trackingHash: randomBytes(24).toString("hex"),
          apt: ref,
          admin,
          at: now,
          region: t.region,
        })
      : null;
  let clientId: ObjectId;
  let mrn: string;
  let name: string;
  let pending = outcome.pending;
  let patientUserId: ObjectId | null = null;
  const session = db.db.client.startSession();
  try {
    if (input.mode === "new") {
      clientId = new ObjectId();
      const userId = new ObjectId();
      const accountEmail = await accountEmailFor(input.core.email, clientId);
      mrn = await nextMrn(db.db, now);
      const needId = randomBytes(6).toString("hex");
      const client = newPatientRecord(input, {
        clientId,
        userId,
        createdBy: admin._id,
        mrn,
        byName: admin.name,
        at: now,
        therapist: t,
        needId,
        outcome,
        referralId,
      });
      name = client.name;
      const visit: AppointmentDoc = visitRecord(input, {
        appointmentId,
        clientId,
        therapistId: t._id,
        needId,
        ref,
        at: now,
        referralId,
        clinic: settings.clinicSite,
      });
      const referral = await referralFor(clientId, mrn);
      kind = bySelf ? null : "case";
      if (kind) {
        visit.status = "tentative";
        visit.needsAcceptance = kind;
        for (const n of client.needs) n.status = "waiting";
      }
      onHold = holdsForReferral(visit, referral);
      if (kind && !onHold) request = acceptanceRequest(visit, kind, admin._id, now);
      await session.withTransaction(async () => {
        await db.users.insertOne(
          {
            _id: userId,
            email: accountEmail,
            name,
            role: "client",
            passwordHash: null,
            invite: { codeHash: mrnHash(mrn), ...mrnAccess(now) },
            therapistId: null,
            clientId,
            phone: input.core.phone || null,
            createdAt: now,
          },
          { session },
        );
        await db.clients.insertOne(client, { session });
        if (referral) await db.referrals.insertOne(referral, { session });
        await db.appointments.insertOne(visit, { session });
        if (request) await db.assignments.insertOne(request, { session });
      });
    } else {
      if (!existing) throw new UserFacingError("Patient not found.", 404);
      const c = existing;
      clientId = c._id;
      mrn = c.mrn ?? "";
      name = c.name;
      patientUserId = c.userId;
      // A new concern in a discipline with no open service opens a new course of care.
      const open = c.needs.find(
        (n) => n.discipline === input.core.discipline && n.status !== "completed",
      );
      const needId = open?.id ?? randomBytes(6).toString("hex");
      const set = existingPatientUpdate(c, input, admin.name, now);
      pending = c.intake
        ? (Object.entries(set.intake?.sections ?? {})
            .filter(([, s]) => s.state === "pending")
            .map(([k]) => k) as typeof pending)
        : [];
      kind = acceptanceKind({
        bySelf,
        need: open
          ? { therapistId: open.therapistId?.toHexString() ?? null, frequency: open.frequency }
          : null,
        therapistId: t._id.toHexString(),
        visitPurpose: input.core.visitPurpose,
      });
      // A service that takes a clinician on waits for their yes; one that is theirs already stays as it is.
      const taken = kind === "case" ? ("waiting" as const) : ("assigned" as const);
      const needs = open
        ? c.needs.map((n) =>
            n.id === open.id && !n.therapistId ? { ...n, therapistId: t._id, status: taken } : n,
          )
        : [...c.needs, { ...newNeed(input, needId, t._id, now, referralId), status: taken }];
      const visit: AppointmentDoc = visitRecord(input, {
        appointmentId,
        clientId,
        therapistId: t._id,
        needId,
        ref,
        at: now,
        referralId,
        clinic: settings.clinicSite,
      });
      const referral = await referralFor(clientId, mrn);
      if (kind) {
        visit.status = "tentative";
        visit.needsAcceptance = kind;
      }
      onHold = holdsForReferral(visit, referral);
      if (kind && !onHold) request = acceptanceRequest(visit, kind, admin._id, now);
      await session.withTransaction(async () => {
        await db.clients.updateOne({ _id: clientId }, { $set: { ...set, needs } }, { session });
        if (referral) await db.referrals.insertOne(referral, { session });
        await db.appointments.insertOne(visit, { session });
        if (request) await db.assignments.insertOne(request, { session });
      });
    }
  } catch (e) {
    if (isDuplicateKey(e, "idempotencyKey")) {
      const again = await replay(input.idempotencyKey);
      if (again) return again;
    }
    if (isDuplicateKey(e, "therapistId")) {
      throw new UserFacingError(`${slotLabel(start)} was just taken. Choose another time.`, 409);
    }
    if (isDuplicateKey(e, "email")) {
      throw new UserFacingError("An account already uses this email.", 409);
    }
    throw e;
  } finally {
    await session.endSession();
  }

  if (input.core.followUpOf)
    await linkFollowUp(admin, new ObjectId(input.core.followUpOf), appointmentId);
  const how = `${visitPurposeLabel[input.core.visitPurpose]} · ${visitSettingLabel[input.core.setting]}`;
  const waiting =
    (pending.length ? ` Intake still needs: ${pendingSummary(pending).toLowerCase()}.` : "") +
    (onHold ? " Held until the referral is reviewed." : "") +
    (input.core.urgencyNote.trim()
      ? ` Later than ${urgencyLabel[input.core.urgency].toLowerCase()} allows: ${input.core.urgencyNote.trim()}.`
      : "");
  const tu = await db.users.findOne({ therapistId: t._id }, { projection: { _id: 1 } });
  if (tu) {
    await notify([tu._id], {
      title: request
        ? `${kind === "case" ? "New patient" : "Visit"} request: ${slotLabel(start)}`
        : `New visit: ${slotLabel(start)}`,
      body: request
        ? `${name} (${how}). "${input.core.reason}" Accept or decline it from your requests.`
        : `${name} (${how}). "${input.core.reason}"${waiting}`,
      href: request ? "/therapist" : therapistVisitLink(appointmentId.toHexString(), start),
    });
  }
  if (patientUserId && !kind) {
    await notify([patientUserId], {
      title: `Visit booked: ${slotLabel(start)}`,
      body: `${input.core.discipline} with ${t.name}. Booked by ${admin.name}.`,
      href: "/mobile/patient",
    });
  }
  await audit(
    admin,
    `${input.mode === "new" ? `Added patient ${mrn} ${kind ? "and requested" : "and booked"}` : kind ? "Requested" : "Booked"} ${ref} for ${name} with ${t.name}, ${slotLabel(start)} (${how}).${waiting}${input.duplicateNote ? ` Possible duplicate kept apart: ${input.duplicateNote}.` : ""}`,
    clientId,
  );
  if (input.mode === "new") {
    await tellNewPatient(admin, {
      name,
      mrn,
      clientId,
      risk: input.sections.clinical
        ? needsRiskReview({ clinical: input.sections.clinical })
        : false,
    }).catch(noticeFailed);
  }
  await publish(
    [...(await adminIds()), ...(tu ? [tu._id] : []), ...(patientUserId ? [patientUserId] : [])],
    "care",
    { clientId: clientId.toHexString() },
  );
  return {
    ref,
    mrn,
    clientId: clientId.toHexString(),
    appointmentId: appointmentId.toHexString(),
    summary: onHold
      ? `${ref} held for ${name} with ${t.name}, ${slotLabel(start)}. ${t.name} is asked once the referral is accepted.`
      : kind
        ? `${ref} requested for ${name} with ${t.name}, ${slotLabel(start)}. The time is held until ${t.name} accepts.`
        : `${ref} booked for ${name} with ${t.name}, ${slotLabel(start)}.`,
    pending,
    replayed: false,
  };
}

/** Adds a new patient on their own, with no visit. Booking a visit for them is a separate step. */
export async function addPatientOnly(
  admin: UserDoc,
  input: AddPatientOnlyInput,
  canClinical: boolean,
): Promise<AddPatientOnlyResult> {
  if (forbiddenSections(input, canClinical).length) {
    throw new UserFacingError("Only intake staff can record clinical and safety details.", 400);
  }
  const extra = extrasIssues(input);
  if (extra.length) throw new UserFacingError(extra.join(". "), 400);
  const outcome = intakeRules(
    {
      core: input.core,
      sections: input.sections,
      notApplicable: input.notApplicable,
      ...(input.fundingLater ? { fundingLater: true } : {}),
    },
    await intakeSettings(),
    todayInput(),
  );
  if (outcome.blockers.length) {
    throw new UserFacingError(outcome.blockers.map((b) => b.message).join(". "), 400);
  }
  const db = await collections();
  const now = new Date();
  const clientId = new ObjectId();
  const userId = new ObjectId();
  const accountEmail = await accountEmailFor(input.core.email, clientId);
  const mrn = await nextMrn(db.db, now);
  const client = newPatientOnlyRecord(input, {
    clientId,
    userId,
    createdBy: admin._id,
    mrn,
    byName: admin.name,
    at: now,
    outcome,
  });
  // What they need opens a service request for scheduling, and a named referrer a referral record.
  const need = input.need ? requestedNeed(input.need, now) : null;
  if (need) client.needs = [need, ...client.needs];
  const referral =
    input.need && input.sections.referral
      ? referralFromBooking(asBookingInput(input, input.need, now), {
          referralId: new ObjectId(),
          clientId,
          mrn,
          reference: await patientReference(mrn),
          trackingHash: randomBytes(24).toString("hex"),
          apt: "",
          admin,
          at: now,
          region: client.region,
        })
      : null;
  if (referral && need) need.referralId = referral._id;
  const session = db.db.client.startSession();
  try {
    await session.withTransaction(async () => {
      await db.users.insertOne(
        {
          _id: userId,
          email: accountEmail,
          name: client.name,
          role: "client",
          passwordHash: null,
          invite: { codeHash: mrnHash(mrn), ...mrnAccess(now) },
          therapistId: null,
          clientId,
          phone: input.core.phone || null,
          createdAt: now,
        },
        { session },
      );
      await db.clients.insertOne(client, { session });
      if (referral) await db.referrals.insertOne(referral, { session });
    });
  } catch (e) {
    if (isDuplicateKey(e, "email")) {
      throw new UserFacingError("An account already uses this email.", 409);
    }
    throw e;
  } finally {
    await session.endSession();
  }
  const pending = outcome.pending;
  await audit(
    admin,
    `Added patient ${mrn} (${client.name}) with no visit booked.${need ? ` Needs ${need.discipline} (${urgencyLabel[input.need?.urgency ?? "routine"].toLowerCase()}): ${need.concern}.` : ""}${referral ? ` Referral ${referral.reference} recorded for review.` : ""}${pending.length ? ` Intake still needs: ${pendingSummary(pending).toLowerCase()}.` : ""}${input.duplicateNote ? ` Possible duplicate kept apart: ${input.duplicateNote}.` : ""}`,
    clientId,
  );
  await tellNewPatient(admin, {
    name: client.name,
    mrn,
    clientId,
    risk: input.sections.clinical ? needsRiskReview({ clinical: input.sections.clinical }) : false,
  }).catch(noticeFailed);
  await publish(await adminIds(), "care", { clientId: clientId.toHexString() });
  return {
    mrn,
    clientId: clientId.toHexString(),
    summary: need
      ? `${client.name} was added as ${mrn}. ${need.discipline} is waiting for a therapist; no visit is booked yet.`
      : `${client.name} was added as ${mrn}. No visit is booked yet.`,
    pending,
  };
}

/* ------------------------------------------------------------------ referral from a booking */

/** A patient-only add in the booking shape, so its referral is recorded the same way. */
function asBookingInput(input: AddPatientOnlyInput, need: NeedRequest, at: Date): AddPatientInput {
  return {
    mode: "new",
    idempotencyKey: crypto.randomUUID(),
    core: {
      ...input.core,
      discipline: need.discipline,
      visitPurpose: "assessment",
      setting: need.setting,
      therapistId: "0".repeat(24),
      start: at.toISOString(),
      minutes: 60,
      reason: need.reason,
      urgency: need.urgency,
      reasonCode: need.reasonCode,
      urgencyNote: "",
      place: { name: "", address: "" },
    },
    sections: input.sections,
    notApplicable: input.notApplicable,
    duplicateNote: input.duplicateNote,
  };
}

type ReferralContext = {
  referralId: ObjectId;
  clientId: ObjectId;
  mrn: string;
  reference: string;
  trackingHash: string;
  apt: string;
  admin: Pick<UserDoc, "_id" | "name">;
  at: Date;
  region: Region;
};

/**
 * The referral section as a referral record, already linked to the patient, so it goes through
 * admin review, triage and funding like any other. The visit stays booked meanwhile, and the
 * clinician sees that the referral is still being reviewed.
 */
export function referralFromBooking(input: AddPatientInput, ctx: ReferralContext): ReferralDoc {
  const { core, sections } = input;
  const ref = sections.referral;
  if (!ref) throw new Error("No referral section to record.");
  const name = `${core.firstName} ${core.lastName}`.trim();
  const address = sections.address
    ? {
        street: sections.address.street,
        suburb: sections.address.suburb,
        state: sections.address.state,
        postcode: sections.address.postcode,
      }
    : { street: "", suburb: "", state: "QLD" as const, postcode: "" };
  const rep = sections.representative;
  const contact = rep
    ? {
        role: (/parent|mother|father|guardian|mum|dad/i.test(rep.relationship)
          ? "Parent or guardian"
          : "Other") as ReferralInput["signatory"]["role"],
        name: rep.name,
        email: rep.email,
        phone: rep.phone,
      }
    : { role: "Participant" as const, name, email: core.email, phone: core.phone };
  const privacy = sections.consents?.privacyNotice === "Given";
  const data: ReferralInput = {
    submitter: {
      role: ref.role,
      name: ref.name,
      organisation: ref.organisation,
      email: ref.email,
      phone: ref.phone,
      authorityConfirmed: true,
    },
    participant: {
      firstName: core.firstName,
      lastName: core.lastName,
      dateOfBirth: core.dateOfBirth,
      email: core.email,
      phone: core.phone,
      address,
    },
    funding: sections.funding ?? { ...emptyFunding(), source: "Private" },
    supportCoordinator: { name: "", email: "", phone: "" },
    signatory: contact,
    booking: {
      ...contact,
      method: core.contactMethod,
      preferredTime: sections.communication?.contactTime ?? "",
    },
    location: {
      type:
        core.setting === "telehealth"
          ? "Telehealth"
          : core.setting === "community"
            ? "Other community location"
            : "Home",
      sameAsHome: core.setting === "home",
      address:
        core.setting === "community"
          ? { street: core.place.address, suburb: "", state: "QLD", postcode: "" }
          : { street: "", suburb: "", state: "QLD", postcode: "" },
      contactName: core.setting === "community" ? core.place.name : "",
      contactEmail: "",
      contactPhone: "",
      contactNotes: "",
    },
    clinical: sections.clinical
      ? {
          diagnosis: sections.clinical.diagnosis,
          behaviours: sections.clinical.behaviours,
          behavioursDetails: sections.clinical.behavioursDetails,
          knownRisk: sections.clinical.knownRisk,
          riskDetails: sections.clinical.riskDetails,
          personPresent: sections.clinical.personPresent,
          personPresentDetails: sections.clinical.personPresentDetails,
        }
      : emptyClinical(),
    supports: [
      {
        support: supportForDiscipline(core.discipline),
        frequency: "Assessment",
        frequencyOther: "",
        nursingType: "",
        details: core.reason,
      },
    ],
    goals: "",
    comments: ctx.apt
      ? `Recorded by ${ctx.admin.name} while booking ${ctx.apt}.`
      : `Recorded by ${ctx.admin.name} when the patient was added.`,
    // Consent recorded at booking carries over; otherwise intake asks for it in review.
    consent: {
      privacy: privacy as true,
      shareWithClinicians: privacy as true,
    },
  };
  const gaps = completenessGaps(data, []);
  if (ref.outstanding.trim()) gaps.push({ field: "outstanding", label: ref.outstanding.trim() });
  return {
    _id: ctx.referralId,
    reference: ctx.reference,
    mrn: ctx.mrn,
    trackingHash: ctx.trackingHash,
    access: null,
    status: "Under Admin Review",
    data,
    region: (sections.address && regionForPostcode(sections.address.postcode)) || ctx.region,
    gaps,
    infoRequests: [],
    duplicates: [],
    duplicateDecision: { clientId: ctx.clientId, byName: ctx.admin.name, at: ctx.at },
    owner: { id: ctx.admin._id, name: ctx.admin.name },
    triage: null,
    fundingReview: null,
    outcome: null,
    // Stays unlinked until accepted, like every referral; the decision above names the patient.
    clientId: null,
    submittedBy: "staff",
    createdBy: ctx.admin._id,
    history: [
      {
        status: "Submitted",
        byName: ctx.admin.name,
        note: ctx.apt ? `Recorded while booking ${ctx.apt}` : "Recorded when the patient was added",
        at: ctx.at,
      },
      {
        status: "Under Admin Review",
        byName: "Completeness check",
        note: gaps.length
          ? `${gaps.length} item${gaps.length === 1 ? "" : "s"} to confirm`
          : "Nothing missing",
        at: ctx.at,
      },
    ],
    createdAt: ctx.at,
    updatedAt: ctx.at,
  };
}

/* ------------------------------------------------------------------ follow-up link */

/** A follow-up booked from a sign-off: the closure points at it and its task is done. */
async function linkFollowUp(admin: UserDoc, originalId: ObjectId, nextId: ObjectId) {
  const { appointments, opsTasks } = await collections();
  const original = await appointments.findOne({ _id: originalId }, { projection: { closure: 1 } });
  if (!original?.closure) return;
  const now = new Date();
  await appointments.updateOne(
    { _id: originalId },
    { $set: { "closure.nextAppointmentId": nextId } },
  );
  if (original.closure.taskId) {
    await opsTasks.updateOne(
      { _id: original.closure.taskId, status: { $nin: ["Completed", "Cancelled"] } },
      {
        $set: {
          status: "Completed",
          resolution: {
            code: "Completed",
            note: "Follow-up visit booked",
            by: admin.name,
            at: now,
          },
          updatedAt: now,
        },
        $push: {
          history: { at: now, by: admin.name, action: "Completed: the follow-up visit is booked" },
        },
      },
    );
  }
}

/* ------------------------------------------------------------------ completing intake later */

/**
 * Intake finishes what the booking left: sections switched on are saved and marked complete,
 * sections marked not applicable keep the reason, and a missing date of birth can be added.
 */
export async function completeIntake(
  admin: UserDoc,
  clientId: ObjectId,
  input: CompleteIntakeInput,
  canClinical: boolean,
) {
  if (!canClinical && input.sections.clinical) {
    throw new UserFacingError("Only intake staff can record clinical and safety details.", 400);
  }
  const db = await collections();
  const found = await db.clients.findOne({ _id: clientId });
  if (!found) throw new UserFacingError("Patient not found.", 404);
  const c = await ensureProfile(db.db, found);
  const issues = [
    ...(input.sections.funding
      ? fundingRules(input.sections.funding, ["sections", "funding"])
      : []),
    ...(input.sections.clinical
      ? clinicalRules(input.sections.clinical, ["sections", "clinical"])
      : []),
  ];
  for (const [s, reason] of Object.entries(input.notApplicable)) {
    if (!reason?.trim())
      issues.push({ path: ["notApplicable", s], message: "Say why it doesn't apply" });
  }
  if (input.dateOfBirth && input.dateOfBirth > todayInput()) {
    issues.push({ path: ["dateOfBirth"], message: "The date of birth can't be in the future" });
  }
  if (issues.length) throw new UserFacingError(issues.map((i) => i.message).join(". "), 400);

  const now = new Date();
  const set = existingPatientUpdate(c, input, admin.name, now);
  const base: IntakeStatus = set.intake ??
    c.intake ?? { state: "pending", sections: {}, source: "migrated" };
  const next: IntakeStatus = { ...base, sections: { ...base.sections } };
  for (const s of toggleSections) {
    if (input.sections[s])
      next.sections[s] = { state: "complete", reason: "", byName: admin.name, at: now };
    const na = input.notApplicable[s];
    if (na !== undefined && !input.sections[s]) {
      next.sections[s] = {
        state: "not-applicable",
        reason: na.trim(),
        byName: admin.name,
        at: now,
      };
    }
  }
  if (input.dateOfBirth) {
    set.dateOfBirth = input.dateOfBirth;
    next.sections.dateOfBirth = { state: "complete", reason: "", byName: admin.name, at: now };
  }
  next.state = Object.values(next.sections).some((x) => x.state === "pending")
    ? "pending"
    : "complete";
  set.intake = next;
  if (input.sections.address) {
    const region = regionForPostcode(input.sections.address.postcode);
    if (region) set.region = region;
  }
  await db.clients.updateOne({ _id: clientId }, { $set: set });
  const done = [
    ...toggleSections.filter((s) => input.sections[s]),
    ...(input.dateOfBirth ? (["dateOfBirth"] as const) : []),
  ];
  const na = toggleSections.filter(
    (s) => input.notApplicable[s] !== undefined && !input.sections[s],
  );
  const left = intakeSections.filter((s) => next.sections[s]?.state === "pending");
  await audit(
    admin,
    `Intake for ${c.name}: ${[
      done.length && `completed ${pendingSummary(done).toLowerCase()}`,
      na.length && `not applicable: ${pendingSummary(na).toLowerCase()}`,
    ]
      .filter(Boolean)
      .join(
        "; ",
      )}. ${left.length ? `Still to complete: ${pendingSummary(left).toLowerCase()}.` : "Intake complete."}`,
    clientId,
  );
  await publish(await adminIds(), "care", { clientId: clientId.toHexString() });
  return { state: next.state, pending: left };
}

/** Patients with intake still to finish, the soonest visit first. */
export async function pendingIntakeList(): Promise<PendingIntakeDto[]> {
  const { clients, appointments, therapists } = await collections();
  const waiting = await clients
    .find({ "intake.state": "pending", discharged: { $in: [null] } })
    .project<ClientDoc>({
      name: 1,
      mrn: 1,
      intake: 1,
      profile: 1,
      contacts: 1,
      needs: 1,
      referralSource: 1,
      precautions: 1,
      consents: 1,
      emergencyContact: 1,
      createdAt: 1,
    })
    .toArray();
  const active = waiting.filter((c) => c.profile?.manualStatus !== "Archived");
  const ids = active.map((c) => c._id);
  const visits = await appointments
    .find({ clientId: { $in: ids }, status: "booked", start: { $gte: new Date() } })
    .sort({ start: 1 })
    .toArray();
  const names = new Map(
    (await therapists.find({}, { projection: { name: 1 } }).toArray()).map((t) => [
      t._id.toHexString(),
      t.name,
    ]),
  );
  const rows = active.map((c) => {
    const next = visits.find((v) => v.clientId.equals(c._id));
    const sections = c.intake?.sections ?? {};
    const first = Object.values(sections).sort((a, b) => a.at.getTime() - b.at.getTime())[0];
    return {
      clientId: c._id.toHexString(),
      name: c.name,
      mrn: c.mrn ?? null,
      pending: intakeSections.filter((s) => sections[s]?.state === "pending"),
      onRecord: onRecordOf(c),
      bookedBy: first?.byName ?? "",
      bookedAt: (first?.at ?? c.createdAt).toISOString(),
      nextVisit: next
        ? {
            start: next.start.toISOString(),
            therapist: names.get(next.therapistId.toHexString()) ?? "",
            ref: next.ref ?? "",
          }
        : null,
    };
  });
  return rows.sort((a, b) =>
    (a.nextVisit?.start ?? "9999").localeCompare(b.nextVisit?.start ?? "9999"),
  );
}
