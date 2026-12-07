import { z } from "zod";
import {
  contactMethods,
  contactRoles,
  disciplines,
  regions,
  serviceDecisions,
  supports,
} from "./catalogue";
import type { ContactMethod, Region, ServiceLocation } from "./catalogue";
import { optionalEmail, phone, text, type RuleIssue } from "./form-schemas";
import { toggleSections } from "./intake";
import {
  patientOnlyCoreSchema,
  sectionsInputSchema,
  visitPurposes,
  visitSettings,
  type SectionsInput,
  type VisitSetting,
} from "./intake";
import {
  needsRiskReview,
  referralSupportSchema,
  supportRules,
  type ReferralInput,
  type ReferralSupportInput,
} from "./referral";

/*
 * The pieces the one patient intake modal needs beyond the add-patient form: what a referral
 * pre-fills, the services requested, contacts, goals, the clinical review and the funding check
 * (docs/unified-patient-intake-plan.md, sections 3 and 4). All pure, so the browser shows the same
 * checks the server enforces.
 */

/* ------------------------------------------------------------------ services requested */

/** Several supports can be asked for at once; each is accepted, waitlisted or declined on a referral. */
export const servicesRequestedSchema = z
  .array(referralSupportSchema)
  .max(supports.length)
  .refine(
    (list) => new Set(list.map((s) => s.support)).size === list.length,
    "Each support can only be chosen once",
  );
export type ServicesRequested = z.infer<typeof servicesRequestedSchema>;

export const servicesRules = (list: readonly ReferralSupportInput[]): RuleIssue[] =>
  supportRules(list, ["services"]);

/** One decision per requested support, by its position in the list. */
export const serviceChoiceSchema = z.object({
  decision: z.enum(serviceDecisions),
  reason: text(500),
});
export type ServiceChoice = z.infer<typeof serviceChoiceSchema>;

/* ------------------------------------------------------------------ contacts, goals and notes */

export const intakeContactKinds = ["Signatory", "Booking contact", "Support coordinator"] as const;
export type IntakeContactKind = (typeof intakeContactKinds)[number];

/** Who signs the service agreement, who takes booking calls, and the support coordinator. */
export const intakeContactSchema = z.object({
  kind: z.enum(intakeContactKinds),
  role: z.enum(contactRoles),
  name: text(120),
  email: optionalEmail,
  phone,
  /** Only the booking contact has a preferred way and time to be reached. */
  method: z.enum(contactMethods).optional(),
  preferredTime: text(120).optional(),
});
export type IntakeContact = z.infer<typeof intakeContactSchema>;

export const intakeContactsSchema = z
  .array(intakeContactSchema)
  .max(intakeContactKinds.length)
  .refine(
    (list) => new Set(list.map((c) => c.kind)).size === list.length,
    "Each kind of contact can only be added once",
  );

/** A contact row that has anything in it must say who it is, and how to reach them. */
export function contactRules(list: readonly IntakeContact[]): RuleIssue[] {
  const out: RuleIssue[] = [];
  list.forEach((c, i) => {
    const filled = [c.name, c.email, c.phone].some((v) => v.trim() !== "");
    if (!filled) return;
    if (c.name.trim() === "")
      out.push({ path: ["contacts", i, "name"], message: "Enter the name" });
    if (c.email.trim() === "" && c.phone.trim() === "") {
      out.push({ path: ["contacts", i, "phone"], message: "Give a phone number or an email" });
    }
  });
  return out;
}

export const goalsNotesSchema = z.object({ goals: text(3000), comments: text(3000) });
export type GoalsNotes = z.infer<typeof goalsNotesSchema>;

/* ------------------------------------------------------------------ clinical review */

export const reviewDecisions = ["Accepted", "Waitlisted", "Declined", "More information"] as const;
export type ReviewDecision = (typeof reviewDecisions)[number];

/** The clinical triage decision. Only a Clinical Lead may make it (checked on the server). */
export const clinicalReviewSchema = z.object({
  decision: z.enum(reviewDecisions),
  notes: text(3000),
  riskAction: text(2000),
  precaution: text(1000),
});
export type ClinicalReview = z.infer<typeof clinicalReviewSchema>;

/** The same rules the server applies when the decision is recorded. */
export function clinicalReviewRules(review: ClinicalReview, riskReported: boolean): RuleIssue[] {
  const out: RuleIssue[] = [];
  const at = ["clinicalReview"];
  if (review.notes.trim() === "") {
    out.push({ path: [...at, "notes"], message: "Write the clinical review notes" });
  }
  if (review.decision === "Accepted" && riskReported) {
    if (review.riskAction.trim() === "") {
      out.push({
        path: [...at, "riskAction"],
        message: "Record how the reported risk will be managed.",
      });
    }
    if (review.precaution.trim() === "") {
      out.push({
        path: [...at, "precaution"],
        message: "Write the precaution every therapist will see before visiting.",
      });
    }
  }
  return out;
}

export { needsRiskReview };

/* ------------------------------------------------------------------ funding check */

export const agreementStates = ["Signed", "Sent", "Not required"] as const;

/** Funding verified (or an exception documented), the service agreement and consent. */
export const fundingCheckSchema = z.object({
  verification: z.enum(["Verified", "Exception"]),
  exceptionReason: text(1000),
  agreement: z.enum(agreementStates),
  consentRecorded: z.boolean(),
  notes: text(2000),
});
export type FundingCheck = z.infer<typeof fundingCheckSchema>;

export function fundingCheckRules(check: FundingCheck): RuleIssue[] {
  return check.verification === "Exception" && check.exceptionReason.trim() === ""
    ? [{ path: ["fundingCheck", "exceptionReason"], message: "Document the funding exception." }]
    : [];
}

/* ------------------------------------------------------------------ what blocks accepting */

export type AcceptFacts = {
  clinicalReview: Pick<ClinicalReview, "decision"> | null;
  fundingCheck: Pick<FundingCheck, "agreement" | "consentRecorded"> | null;
  region: Region | null;
  /** A possible duplicate was found and nobody has decided yet. */
  duplicateUndecided: boolean;
  /** The choice made for each requested service. An empty list means a direct add. */
  services: readonly (ServiceChoice | undefined)[];
};

/**
 * Why a referral can't be accepted yet, or an empty list. Mirrors `acceptBlockers` on the server,
 * except for the status step, which the one-step accept replaces.
 */
export function acceptChecks(f: AcceptFacts): string[] {
  const out: string[] = [];
  if (f.clinicalReview?.decision !== "Accepted") out.push("Clinical triage hasn't accepted it.");
  if (!f.fundingCheck) out.push("Record the funding review.");
  else {
    if (!f.fundingCheck.consentRecorded) out.push("Record the participant's consent.");
    if (f.fundingCheck.agreement === "Sent") out.push("The service agreement isn't signed yet.");
  }
  if (!f.region) out.push("Set the service region for matching.");
  if (f.duplicateUndecided) out.push("Decide on the possible duplicate.");
  if (f.services.length) {
    const chosen = f.services.map((c) => c ?? { decision: "Accepted" as const, reason: "" });
    if (!chosen.some((c) => c.decision === "Accepted")) {
      out.push("Accept at least one service, or waitlist or decline the referral instead.");
    }
    if (chosen.some((c) => c.decision !== "Accepted" && c.reason.trim() === "")) {
      out.push("Give a reason for each service that isn't accepted.");
    }
  }
  return out;
}

/* ------------------------------------------------------------------ referral → intake form */

/** What the modal opens with when it is built from a referral. Staff may correct any of it. */
export type IntakeDraftValues = {
  core: {
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    dobSkipReason: string;
    phone: string;
    email: string;
    contactMethod: ContactMethod;
    caller: "patient" | "someone-else";
  };
  setting: VisitSetting;
  place: { name: string; address: string };
  /** The person to ask for on arrival, for a visit away from home. */
  onSite: { name: string; email: string; phone: string; notes: string };
  sections: SectionsInput;
  services: ReferralSupportInput[];
  contacts: IntakeContact[];
  goals: string;
  comments: string;
};

const oneLine = (a: { street: string; suburb: string; state: string; postcode: string }) =>
  [a.street, [a.suburb, a.state, a.postcode].filter(Boolean).join(" ")]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(", ");

const settingFor = (type: ServiceLocation): VisitSetting =>
  type === "Home" ? "home" : type === "Telehealth" ? "telehealth" : "community";

/** The family or guardian who speaks for the patient, when the referrer is not that person. */
function representativeFor(r: ReferralInput) {
  const fromSubmitter =
    r.submitter.role === "Parent or guardian" || r.submitter.role === "Authorised representative";
  const source = fromSubmitter
    ? { name: r.submitter.name, relationship: r.submitter.role, ...contactOf(r.submitter) }
    : r.booking.name.trim()
      ? { name: r.booking.name, relationship: r.booking.role, ...contactOf(r.booking) }
      : { name: r.submitter.name, relationship: r.submitter.role, ...contactOf(r.submitter) };
  return { ...source, mayBook: true, mayReceiveReports: false };
}

const contactOf = (c: { email: string; phone: string }) => ({ email: c.email, phone: c.phone });

/**
 * A referral as the modal's starting values. The referral itself is never changed: it keeps what
 * was sent, and the patient record gets whatever staff confirm or correct here.
 */
export function referralToIntakeDraft(r: ReferralInput): IntakeDraftValues {
  const someoneElse = r.submitter.role !== "Participant";
  const type = r.location.type;
  const away = type !== "Home" && type !== "Telehealth";
  const home = r.participant.address;
  const sections: SectionsInput = {
    address: { ...home, accessNotes: "", parking: "" },
    funding: r.funding,
    referral: {
      role: r.submitter.role,
      name: r.submitter.name,
      organisation: r.submitter.organisation,
      phone: r.submitter.phone,
      email: r.submitter.email,
      outstanding: "",
    },
    clinical: { ...r.clinical, precautions: "", allergies: "" },
    // The referrer ticked these on the form. Staff confirm them on the record.
    consents: {
      generalCare: r.consent.shareWithClinicians ? "Given" : "Not asked",
      privacyNotice: r.consent.privacy ? "Given" : "Not asked",
      respondent: r.submitter.name,
    },
    ...(someoneElse ? { representative: representativeFor(r) } : {}),
  };
  const rows: IntakeContact[] = [
    { kind: "Signatory", ...r.signatory },
    { kind: "Booking contact", ...r.booking },
    { kind: "Support coordinator", role: "Support coordinator", ...r.supportCoordinator },
  ];
  const contacts = rows.filter((c) => c.name.trim() !== "");
  return {
    core: {
      firstName: r.participant.firstName,
      lastName: r.participant.lastName,
      dateOfBirth: r.participant.dateOfBirth,
      dobSkipReason: "",
      phone: r.participant.phone || r.booking.phone,
      email: r.participant.email || r.booking.email,
      contactMethod: r.booking.method,
      caller: someoneElse ? "someone-else" : "patient",
    },
    setting: settingFor(type),
    place: away
      ? { name: type, address: oneLine(r.location.sameAsHome ? home : r.location.address) }
      : { name: "", address: "" },
    onSite: {
      name: r.location.contactName,
      email: r.location.contactEmail,
      phone: r.location.contactPhone,
      notes: r.location.contactNotes,
    },
    sections,
    services: r.supports.map((s) => ({ ...s })),
    contacts,
    goals: r.goals,
    comments: r.comments,
  };
}

/* ------------------------------------------------------------------ accepting from the modal */

const objectId = z.string().regex(/^[a-f0-9]{24}$/, "Choose a record");

/** A first visit booked in the same step as the acceptance, for one of the accepted services. */
export const acceptVisitSchema = z.object({
  /** Which requested support the visit is for, by its position in the referral. */
  serviceIndex: z.number().int().min(0),
  therapistId: objectId,
  start: z.iso.datetime(),
  minutes: z.number().int().min(15).max(240),
  visitPurpose: z.enum(visitPurposes),
  setting: z.enum(visitSettings),
  reason: text(300),
  place: z.object({ name: text(120), address: text(200) }).default({ name: "", address: "" }),
  /** Made once when the modal opens, so a retry returns the booking already made. */
  idempotencyKey: z.uuid(),
});
export type AcceptVisit = z.infer<typeof acceptVisitSchema>;

/**
 * Everything the modal sends to accept a referral in one step: the corrected patient details, the
 * decision for each service, the clinical review and funding check (when made here), and an
 * optional first visit.
 */
export const acceptIntakeSchema = z.object({
  core: patientOnlyCoreSchema,
  sections: sectionsInputSchema,
  notApplicable: z.partialRecord(z.enum(toggleSections), text(200)).default({}),
  contacts: intakeContactsSchema.default([]),
  goals: text(3000).default(""),
  comments: text(3000).default(""),
  /** Accept, waitlist or decline each requested support, by position. Missing means accept. */
  choices: z.record(z.string(), serviceChoiceSchema).default({}),
  /** Who delivers each "Other" support, by position. */
  otherDisciplines: z.record(z.string(), z.enum(disciplines)).default({}),
  clinicalReview: clinicalReviewSchema.optional(),
  fundingCheck: fundingCheckSchema.optional(),
  region: z.enum(regions).optional(),
  /** Staff's decision on a possible duplicate: null for a new person, an id to link to a patient. */
  duplicate: z.object({ clientId: objectId.nullable() }).optional(),
  duplicateNote: text(200).default(""),
  visit: acceptVisitSchema.optional(),
});
export type AcceptIntakeInput = z.infer<typeof acceptIntakeSchema>;

/**
 * The referral's data with the details staff confirmed or corrected in the modal. The stored
 * referral keeps what was sent; the patient record is built from this. Anything the modal left out
 * (no contact row of a kind, a section switched off) stays as the referrer sent it.
 */
export function applyIntakeEdits(
  data: ReferralInput,
  e: Pick<AcceptIntakeInput, "core" | "sections" | "contacts" | "goals" | "comments">,
): ReferralInput {
  const row = (kind: IntakeContactKind) => e.contacts.find((c) => c.kind === kind);
  const signatory = row("Signatory");
  const booking = row("Booking contact");
  const coordinator = row("Support coordinator");
  const clinical = e.sections.clinical;
  return {
    ...data,
    participant: {
      ...data.participant,
      firstName: e.core.firstName,
      lastName: e.core.lastName,
      dateOfBirth: e.core.dateOfBirth || data.participant.dateOfBirth,
      email: e.core.email,
      phone: e.core.phone,
      address: e.sections.address
        ? {
            street: e.sections.address.street,
            suburb: e.sections.address.suburb,
            state: e.sections.address.state,
            postcode: e.sections.address.postcode,
          }
        : data.participant.address,
    },
    funding: e.sections.funding ?? data.funding,
    clinical: clinical
      ? {
          diagnosis: clinical.diagnosis,
          behaviours: clinical.behaviours,
          behavioursDetails: clinical.behavioursDetails,
          knownRisk: clinical.knownRisk,
          riskDetails: clinical.riskDetails,
          personPresent: clinical.personPresent,
          personPresentDetails: clinical.personPresentDetails,
        }
      : data.clinical,
    signatory: signatory
      ? {
          role: signatory.role,
          name: signatory.name,
          email: signatory.email,
          phone: signatory.phone,
        }
      : data.signatory,
    booking: {
      ...(booking
        ? { role: booking.role, name: booking.name, email: booking.email, phone: booking.phone }
        : data.booking),
      method: e.core.contactMethod,
      preferredTime: booking?.preferredTime ?? data.booking.preferredTime,
    },
    supportCoordinator: coordinator
      ? { name: coordinator.name, email: coordinator.email, phone: coordinator.phone }
      : data.supportCoordinator,
    goals: e.goals,
    comments: e.comments,
  };
}
