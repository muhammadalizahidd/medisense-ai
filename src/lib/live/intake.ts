import { z } from "zod";
import {
  contactMethods,
  contactRoles,
  disciplines,
  fundingStreams,
  submitterRoles,
  supports,
  type Discipline,
  type FundingStream,
} from "./catalogue";
import {
  clinicalRules,
  clinicalSchema,
  day,
  emptyClinical,
  emptyFunding,
  fundingRules,
  fundingSchema,
  homeAddressSchema,
  optionalEmail,
  phone,
  required,
  text,
  type RuleIssue,
} from "./form-schemas";
import { accessibilityNeeds, consentStates } from "./participant";
import { referralSupportSchema, supportRules, type ReferralSupportInput } from "./referral";

/*
 * Adding a patient and booking their first visit in one form (docs/patient-intake-plan.md).
 * A short core is always required; every other part of intake is an optional section behind a
 * toggle. A section switched on is checked and saved as complete. A section left off is saved as
 * a pending intake item, so intake can finish it later without holding up the booking. The same
 * rules run in the browser (to lock switches and list blockers) and on the server (as authority).
 */

/* ------------------------------------------------------------------ vocabulary */

/** First visit, assessment or follow-up: kept apart from discipline and setting. */
export const visitPurposes = ["first-visit", "assessment", "follow-up"] as const;
export type VisitPurpose = (typeof visitPurposes)[number];
export const visitPurposeLabel: Record<VisitPurpose, string> = {
  "first-visit": "First visit",
  assessment: "Assessment",
  "follow-up": "Follow-up",
};

/**
 * Where the visit happens. "community" covers the school, daycare and day-program visits the
 * service already makes; the workflow documents only name the first three.
 */
export const visitSettings = ["clinic", "home", "telehealth", "community"] as const;
/** How soon the patient needs to be seen; it sorts waiting lists and free times. */
export const urgencies = ["routine", "two-weeks", "urgent"] as const;
export type Urgency = (typeof urgencies)[number];
export const urgencyLabel: Record<Urgency, string> = {
  routine: "Routine",
  "two-weeks": "Within 2 weeks",
  urgent: "Urgent",
};
/** Days within which a visit should happen; routine has no limit. */
export const urgencyDays: Record<Urgency, number | null> = {
  routine: null,
  "two-weeks": 14,
  urgent: 2,
};

/** Why the patient is being seen, as intake staff choose it. */
export const reasonCodes = [
  "initial-assessment",
  "follow-up",
  "home-modifications",
  "falls",
  "equipment-review",
] as const;
export type ReasonCode = (typeof reasonCodes)[number];
export const reasonLabel: Record<ReasonCode, string> = {
  "initial-assessment": "Initial assessment",
  "follow-up": "Follow-up",
  "home-modifications": "Home modifications",
  falls: "Falls",
  "equipment-review": "Equipment review",
};

/** Alerts every visiting therapist sees. They warn; they don't start a clinical review. */
export const safetyAlerts = [
  "falls-risk",
  "memory-loss",
  "lives-alone",
  "infection-control",
  "allergies",
] as const;
export type SafetyAlert = (typeof safetyAlerts)[number];
export const safetyAlertLabel: Record<SafetyAlert, string> = {
  "falls-risk": "Falls risk",
  "memory-loss": "Memory loss",
  "lives-alone": "Lives alone",
  "infection-control": "Infection control",
  allergies: "Allergies",
};

/** The alerts as one line for the precautions every therapist reads before visiting. */
export function alertsLine(alerts: readonly SafetyAlert[], allergyNote = ""): string {
  return alerts
    .map((a) =>
      a === "allergies" && allergyNote.trim()
        ? `Allergies: ${allergyNote.trim()}`
        : safetyAlertLabel[a],
    )
    .join(" · ");
}
export type VisitSetting = (typeof visitSettings)[number];
export const visitSettingLabel: Record<VisitSetting, string> = {
  clinic: "Clinic",
  home: "Home",
  telehealth: "Telehealth",
  community: "School or community",
};

/** The optional sections, in the order the form shows them. */
export const toggleSections = [
  "address",
  "representative",
  "funding",
  "referral",
  "clinical",
  "communication",
  "consents",
  "emergency",
] as const;
export type ToggleSection = (typeof toggleSections)[number];

/** Everything intake tracks: the sections, plus a date of birth that was skipped at booking. */
export const intakeSections = [...toggleSections, "dateOfBirth"] as const;
export type IntakeSection = (typeof intakeSections)[number];

export const intakeSectionInfo: Record<IntakeSection, { title: string; pending: string }> = {
  address: { title: "Address and access", pending: "Home address" },
  representative: { title: "Authorised representative", pending: "Representative" },
  funding: { title: "Funding", pending: "Funding" },
  referral: { title: "Referral and source", pending: "Referral details" },
  clinical: { title: "Clinical and safety", pending: "Safety and precautions" },
  communication: { title: "Communication and access needs", pending: "Communication needs" },
  consents: { title: "Consents", pending: "Consent" },
  emergency: { title: "Emergency contact", pending: "Emergency contact" },
  dateOfBirth: { title: "Date of birth", pending: "Date of birth" },
};

export type IntakeItemState = "complete" | "pending" | "not-applicable";

/** Stored on the patient record: how far intake has got, section by section. */
export type IntakeStatus = {
  /** "complete" once nothing is pending; stored so the pending queue is a cheap query. */
  state: "complete" | "pending";
  sections: Partial<
    Record<IntakeSection, { state: IntakeItemState; reason: string; byName: string; at: Date }>
  >;
  source: "direct" | "referral" | "booking-agent" | "migrated";
  /**
   * Set when a patient was added with a reported risk and no referral to carry the clinical triage.
   * Pending until a Clinical Lead records a decision; no visit is booked and no therapist is
   * allotted meanwhile.
   */
  clinicalReview?: PatientClinicalReview;
};

export type PatientClinicalReview = {
  state: "pending" | "complete";
  requestedAt: Date;
  decision?: "Accepted" | "Waitlisted" | "Declined" | "More information";
  notes?: string;
  riskAction?: string;
  precaution?: string;
  byName?: string;
  at?: Date;
};

/** True while a Clinical Lead still has to review a risk reported when the patient was added. */
export const clinicalReviewOpen = (
  c: { intake?: Pick<IntakeStatus, "clinicalReview"> } | null | undefined,
) => c?.intake?.clinicalReview?.state === "pending";

export const CLINICAL_REVIEW_OPEN =
  "A Clinical Lead has to review the reported risk first. No visit can be booked and no therapist allotted until they do.";

/* ------------------------------------------------------------------ schemas */

const objectId = z.string().regex(/^[a-f0-9]{24}$/, "Choose a record");

/** Always shown and always needed: who the patient is, how to reach them, and the visit. */
export const coreSchema = z.object({
  firstName: required("the first name", 60),
  /** Required for a new patient (see addPatientSchema); a one-name record on file has none. */
  lastName: text(60),
  /** Blank only when the clinic allows it and a reason is given; it then becomes pending. */
  dateOfBirth: day,
  dobSkipReason: text(120),
  phone,
  email: optionalEmail,
  contactMethod: z.enum(contactMethods),
  /** Someone calling for the patient means a representative is needed. */
  caller: z.enum(["patient", "someone-else"]),
  discipline: z.enum(disciplines),
  visitPurpose: z.enum(visitPurposes),
  setting: z.enum(visitSettings),
  therapistId: objectId,
  start: z.iso.datetime(),
  minutes: z.number().int().min(15).max(240),
  reason: required("the reason in the patient's words", 300),
  /** How soon they need to be seen; older callers leave it out. */
  urgency: z.enum(urgencies).default("routine"),
  reasonCode: z.enum(reasonCodes).optional(),
  /** Why a visit is later than its urgency allows; kept in the audit. */
  urgencyNote: text(200).default(""),
  /** An existing referral or care plan this visit belongs to. */
  referralId: objectId.optional(),
  planId: objectId.optional(),
  /** The visit whose sign-off asked for this follow-up, so the two stay linked. */
  followUpOf: objectId.optional(),
  /** The school, daycare or other place, for a visit away from home and clinic. */
  place: z.object({ name: text(120), address: text(200) }).default({ name: "", address: "" }),
});
export type CoreInput = z.infer<typeof coreSchema>;

export const sectionSchemas = {
  address: homeAddressSchema.extend({ accessNotes: text(300), parking: text(120) }),
  representative: z.object({
    name: required("the representative's name", 120),
    relationship: required("their relationship to the patient", 60),
    phone,
    email: optionalEmail,
    mayBook: z.boolean(),
    mayReceiveReports: z.boolean(),
  }),
  funding: fundingSchema,
  referral: z.object({
    role: z.enum(submitterRoles),
    name: required("the referrer's name", 120),
    organisation: text(120),
    phone,
    email: optionalEmail,
    /** Documents or answers still to come, in intake's words. */
    outstanding: text(500),
  }),
  clinical: clinicalSchema.extend({ precautions: text(500), allergies: text(300) }),
  communication: z.object({
    language: text(40),
    interpreter: z.boolean(),
    accessibility: z.array(z.enum(accessibilityNeeds)).max(10),
    notes: text(500),
    contactTime: text(80),
  }),
  consents: z.object({
    generalCare: z.enum(consentStates),
    privacyNotice: z.enum(consentStates),
    respondent: required("who gave the answers", 120),
  }),
  emergency: z.object({
    name: required("the emergency contact's name", 120),
    relationship: text(60),
    phone: phone.refine((v) => v !== "", "Enter the phone number"),
  }),
} satisfies Record<ToggleSection, z.ZodType>;

export type SectionValues = { [K in ToggleSection]: z.infer<(typeof sectionSchemas)[K]> };
/** A section is present when it was switched on; absent when it was left off. */
export type SectionsInput = Partial<SectionValues>;

export const sectionsInputSchema = z.object({
  address: sectionSchemas.address.optional(),
  representative: sectionSchemas.representative.optional(),
  funding: sectionSchemas.funding.optional(),
  referral: sectionSchemas.referral.optional(),
  clinical: sectionSchemas.clinical.optional(),
  communication: sectionSchemas.communication.optional(),
  consents: sectionSchemas.consents.optional(),
  emergency: sectionSchemas.emergency.optional(),
});

/* ------------------------------------------------------------------ services, contacts, goals and notes */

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

/** What the form adds beyond the core and sections; all optional so a quick add stays quick. */
export const intakeExtrasShape = {
  services: servicesRequestedSchema.optional(),
  contacts: intakeContactsSchema.optional(),
  goals: text(3000).optional(),
  comments: text(3000).optional(),
  /** Safety alerts shown to every visiting therapist. */
  alerts: z.array(z.enum(safetyAlerts)).max(safetyAlerts.length).optional(),
  allergyNote: text(120).optional(),
  /** Only the funding stream is known; plan details are left for intake. */
  fundingLater: z.boolean().optional(),
};

export const addPatientSchema = z
  .object({
    mode: z.enum(["new", "existing"]),
    clientId: objectId.optional(),
    /** Made once when the form opens, so a retried request returns the original booking. */
    idempotencyKey: z.uuid(),
    core: coreSchema,
    sections: sectionsInputSchema,
    /** Sections staff marked as not applicable, with the reason. */
    notApplicable: z.partialRecord(z.enum(toggleSections), text(200)).default({}),
    /** Why staff booked a new record when a possible match was shown; kept in the audit. */
    duplicateNote: text(200).default(""),
    ...intakeExtrasShape,
  })
  .superRefine((v, ctx) => {
    if (v.mode === "existing" && !v.clientId) {
      ctx.addIssue({ code: "custom", path: ["clientId"], message: "Choose the patient" });
    }
    if (v.mode === "new" && !v.core.lastName) {
      ctx.addIssue({ code: "custom", path: ["core", "lastName"], message: "Enter the last name" });
    }
  });
export type AddPatientInput = z.infer<typeof addPatientSchema>;

/** Adding a patient on their own: who they are and how to reach them, with no visit to book. */
export const patientOnlyCoreSchema = coreSchema
  .pick({
    firstName: true,
    lastName: true,
    dateOfBirth: true,
    dobSkipReason: true,
    phone: true,
    email: true,
    contactMethod: true,
    caller: true,
  })
  .extend({ lastName: required("the last name", 60) });

/** What the patient needs, when they are added without a visit: it opens a service request. */
export const needRequestSchema = z.object({
  discipline: z.enum(disciplines),
  setting: z.enum(visitSettings),
  urgency: z.enum(urgencies),
  reasonCode: z.enum(reasonCodes),
  reason: required("the reason", 300),
});
export type NeedRequest = z.infer<typeof needRequestSchema>;

export const addPatientOnlySchema = z.object({
  core: patientOnlyCoreSchema,
  need: needRequestSchema.optional(),
  sections: sectionsInputSchema,
  notApplicable: z.partialRecord(z.enum(toggleSections), text(200)).default({}),
  duplicateNote: text(200).default(""),
  ...intakeExtrasShape,
});
export type AddPatientOnlyInput = z.infer<typeof addPatientOnlySchema>;

/* ------------------------------------------------------------------ settings */

/** What the clinic requires, set by an admin. Defaults follow the plan's suggestions. */
export type IntakeSettings = {
  /** Disciplines that may be booked without a referral; "all" for every discipline. */
  directVisits: "all" | readonly Discipline[];
  /** Whether a booking may go ahead without a date of birth, given a reason. */
  allowDobSkip: boolean;
  /** Sections needed before every booking. */
  requiredAlways: readonly ToggleSection[];
  /** Extra sections needed once the funding stream is known. */
  requiredByFunding: Partial<Record<FundingStream, readonly ToggleSection[]>>;
  /** Where clinic visits happen; with none set, clinic visits can't be booked. */
  clinicSite?: { name: string; address: string };
};

export const defaultIntakeSettings: IntakeSettings = {
  directVisits: "all",
  allowDobSkip: true,
  requiredAlways: [],
  requiredByFunding: { NDIS: ["consents"], "Aged Care": ["consents"] },
};

/* ------------------------------------------------------------------ rules */

export type ForcedSection = { section: ToggleSection; reason: string };

export type IntakeOutcome = {
  /** Sections a rule switches on; the form locks their switch and shows the reason. */
  forced: ForcedSection[];
  /** What stops the booking being confirmed, with the field each belongs to. */
  blockers: RuleIssue[];
  /** The state each intake item will be saved with. */
  items: Record<IntakeSection, { state: IntakeItemState; reason: string }>;
  pending: IntakeSection[];
};

/** The rules only need the shape of the form, so they run on unsaved drafts too. */
export type IntakeDraft = {
  core: Pick<CoreInput, "dateOfBirth" | "dobSkipReason" | "phone" | "email" | "caller"> & {
    /** Left out when no visit is being booked, so visit rules (home address, referral) stay off. */
    discipline?: CoreInput["discipline"];
    setting?: CoreInput["setting"];
    place?: { name: string; address: string };
  };
  sections: SectionsInput;
  notApplicable: Partial<Record<ToggleSection, string>>;
  /** Only the phone-booking shortcut, whose records are completed at intake, may skip the email. */
  emailOptional?: boolean;
  /** Sections an existing patient's record already holds, so a rule needn't ask again. */
  onRecord?: readonly ToggleSection[];
  /** Only the funding stream was given; the plan details stay pending. */
  fundingLater?: boolean;
};

/** Whole years between a date of birth and today, both as YYYY-MM-DD. */
export function ageOn(dateOfBirth: string, today: string): number | null {
  const birth = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  const now = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!birth || !now) return null;
  const years = Number(now[1]) - Number(birth[1]);
  const before = `${now[2]}${now[3]}` < `${birth[2]}${birth[3]}`;
  return years - (before ? 1 : 0);
}

const blank = (v: string) => v.trim() === "";

/** Which sections must be switched on, and why. The first reason found for a section wins. */
export function forcedSections(
  d: IntakeDraft,
  settings: IntakeSettings,
  /** Kept for callers; age no longer forces a section (a child's representative stays pending). */
  _today: string,
): ForcedSection[] {
  const out: ForcedSection[] = [];
  const force = (section: ToggleSection, reason: string) => {
    if (!out.some((f) => f.section === section)) out.push({ section, reason });
  };
  if (d.core.setting === "home") force("address", "Needed for a home visit");
  if (d.core.caller === "someone-else") {
    force("representative", "Needed when someone else is booking for the patient");
  }
  if (
    d.core.discipline &&
    settings.directVisits !== "all" &&
    !settings.directVisits.includes(d.core.discipline)
  ) {
    force("referral", `${d.core.discipline} visits need a referral`);
  }
  for (const s of settings.requiredAlways) force(s, "Your clinic needs this before booking");
  const stream = d.sections.funding?.source;
  if (stream) {
    for (const s of settings.requiredByFunding[stream] ?? []) {
      force(s, `Your clinic needs this for ${stream} patients`);
    }
  }
  return out;
}

/**
 * Everything the form needs to know about the toggles: which are locked on, what blocks the
 * booking, and what each intake item will be saved as.
 */
export function intakeRules(
  d: IntakeDraft,
  settings: IntakeSettings,
  today: string,
): IntakeOutcome {
  const blockers: RuleIssue[] = [];
  const block = (path: (string | number)[], message: string) => blockers.push({ path, message });
  const forced = forcedSections(d, settings, today);

  if (blank(d.core.phone)) block(["core", "phone"], "Enter the phone number");
  if (d.core.setting === "community") {
    if (blank(d.core.place?.name ?? "")) block(["core", "place", "name"], "Name the place");
    if (blank(d.core.place?.address ?? "")) {
      block(["core", "place", "address"], "Enter the address of the place");
    }
  }
  const dob = d.core.dateOfBirth;
  if (!dob) {
    if (!settings.allowDobSkip) block(["core", "dateOfBirth"], "Enter the date of birth");
    else if (blank(d.core.dobSkipReason)) {
      block(["core", "dobSkipReason"], "Say why the date of birth isn't available");
    }
  } else if (today && dob > today) {
    block(["core", "dateOfBirth"], "The date of birth can't be in the future");
  } else if (dob < "1900-01-01") {
    block(["core", "dateOfBirth"], "Check the year of birth");
  }

  for (const f of forced) {
    if (!d.sections[f.section] && !d.onRecord?.includes(f.section)) {
      block(["sections", f.section], f.reason);
    }
  }
  for (const [s, reason] of Object.entries(d.notApplicable) as [ToggleSection, string][]) {
    if (d.sections[s])
      block(["notApplicable", s], "Switch the section off to mark it not applicable");
    else if (forced.some((f) => f.section === s)) {
      block(["notApplicable", s], "This section is needed, so it can't be marked not applicable");
    } else if (blank(reason)) block(["notApplicable", s], "Say why it doesn't apply");
  }

  const { funding, clinical, representative } = d.sections;
  if (funding && !d.fundingLater) blockers.push(...fundingRules(funding, ["sections", "funding"]));
  if (clinical) blockers.push(...clinicalRules(clinical, ["sections", "clinical"]));
  if (representative && blank(representative.phone) && blank(representative.email)) {
    block(["sections", "representative", "phone"], "Give the representative's phone or email");
  }

  const items = {} as IntakeOutcome["items"];
  const age = ageOn(dob, today);
  for (const s of toggleSections) {
    const na = d.notApplicable[s];
    if (
      s === "funding" &&
      d.sections.funding &&
      d.fundingLater &&
      d.sections.funding.source === "NDIS"
    ) {
      items[s] = { state: "pending", reason: "Plan details to confirm" };
    } else if (d.sections[s] || d.onRecord?.includes(s))
      items[s] = { state: "complete", reason: "" };
    else if (na !== undefined) items[s] = { state: "not-applicable", reason: na.trim() };
    // A direct visit has no referral to record, so its absence isn't something to chase.
    else if (s === "referral") items[s] = { state: "not-applicable", reason: "Direct booking" };
    else if (s === "representative" && d.core.caller === "patient" && age !== null && age >= 18) {
      items[s] = { state: "not-applicable", reason: "Adult booking for themselves" };
    } else if (s === "representative" && age !== null && age < 18) {
      items[s] = { state: "pending", reason: "Under 18: a parent or guardian is needed" };
    } else items[s] = { state: "pending", reason: "" };
  }
  items.dateOfBirth = dob
    ? { state: "complete", reason: "" }
    : { state: "pending", reason: d.core.dobSkipReason.trim() };

  const pending = intakeSections.filter((s) => items[s].state === "pending");
  return { forced, blockers, items, pending };
}

/** The intake status saved with the patient, from the outcome of the rules. */
export function intakeStatusFrom(
  outcome: Pick<IntakeOutcome, "items" | "pending">,
  source: IntakeStatus["source"],
  byName: string,
  at: Date,
): IntakeStatus {
  const sections: IntakeStatus["sections"] = {};
  for (const s of intakeSections) sections[s] = { ...outcome.items[s], byName, at };
  return { state: outcome.pending.length ? "pending" : "complete", sections, source };
}

/** "Funding, consent and emergency contact" for tags and notifications. */
export function pendingSummary(pending: readonly IntakeSection[]): string {
  const names = pending.map((s, i) => {
    const label = intakeSectionInfo[s].pending;
    return i === 0 ? label : label.charAt(0).toLowerCase() + label.slice(1);
  });
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/* ------------------------------------------------------------------ blank values */

export function emptySection<K extends ToggleSection>(section: K): SectionValues[K];
export function emptySection(section: ToggleSection): SectionValues[ToggleSection] {
  switch (section) {
    case "address":
      return { street: "", suburb: "", state: "QLD", postcode: "", accessNotes: "", parking: "" };
    case "representative":
      return {
        name: "",
        relationship: "",
        phone: "",
        email: "",
        mayBook: true,
        mayReceiveReports: false,
      };
    case "funding":
      return emptyFunding();
    case "referral":
      return {
        role: "Other referrer",
        name: "",
        organisation: "",
        phone: "",
        email: "",
        outstanding: "",
      };
    case "clinical":
      return { ...emptyClinical(), precautions: "", allergies: "" };
    case "communication":
      return {
        language: "English",
        interpreter: false,
        accessibility: [],
        notes: "",
        contactTime: "",
      };
    case "consents":
      return { generalCare: "Not asked", privacyNotice: "Not asked", respondent: "" };
    case "emergency":
      return { name: "", relationship: "", phone: "" };
  }
}

/* ------------------------------------------------------------------ visit states */

/** Appointment states as the workflow documents name them; stored statuses are unchanged. */
export type VisitState =
  | "Scheduled"
  | "In progress"
  | "Completed"
  | "Incomplete"
  | "Cancelled"
  | "Did not attend"
  | "Rescheduled";

export function visitStateOf(a: {
  status: string;
  checkIn?: unknown;
  checkOut?: unknown;
}): VisitState {
  switch (a.status) {
    case "completed":
      return "Completed";
    case "aborted":
      return "Incomplete";
    case "cancelled":
    case "late-cancelled":
      return "Cancelled";
    case "no-show":
      return "Did not attend";
    case "rescheduled":
      return "Rescheduled";
    default:
      return a.checkIn && !a.checkOut ? "In progress" : "Scheduled";
  }
}

export type DocumentationState = "Due" | "Draft" | "Signed" | "Amended";

/**
 * The note's state, kept separate from attendance. Only a completed or incomplete visit needs a
 * note. A note saved before notes had a status was always signed.
 */
export function documentationStateOf(a: {
  status: string;
  note?: { status?: string } | null;
}): DocumentationState | null {
  if (!a.note) return a.status === "completed" || a.status === "aborted" ? "Due" : null;
  switch (a.note.status ?? "Final") {
    case "Final":
      return "Signed";
    case "Amended":
      return "Amended";
    default:
      return "Draft";
  }
}

/** Purpose and setting for visits booked before they were stored separately. */
export function legacyVisitShape(a: {
  purpose?: string | null;
  modality?: string;
  site?: { location: string } | null;
}): { visitPurpose: VisitPurpose | null; setting: VisitSetting } {
  const visitPurpose: VisitPurpose | null =
    a.purpose === "Initial Assessment"
      ? "first-visit"
      : a.purpose === "Assessment Continuation"
        ? "assessment"
        : a.purpose === "Treatment Session" ||
            a.purpose === "Review" ||
            a.purpose === "Telehealth Consultation"
          ? "follow-up"
          : null;
  const location = a.site?.location;
  const setting: VisitSetting =
    a.modality === "Telehealth" ||
    location === "Telehealth" ||
    a.purpose === "Telehealth Consultation"
      ? "telehealth"
      : !location || location === "Home"
        ? "home"
        : "community";
  return { visitPurpose, setting };
}

/* ------------------------------------------------------------------ booking DTOs */

/** A clinician offered in the form, with free times that fit the chosen length. */
export type BookingClinicianDto = {
  id: string;
  name: string;
  discipline: Discipline;
  region: string;
  sessionMinutes: number;
  /** Caseload health score, for Auto-match: Healthy below 60, Watch 60–79, At Risk from 80. */
  caseloadScore: number;
  slots: string[];
};

export type BookingOptionsDto = {
  clinicians: BookingClinicianDto[];
  settings: IntakeSettings;
  /** Whether this person may record clinical and safety details at booking. */
  canClinical: boolean;
};

/** A patient found by search, with enough to tell two people apart and to fill the form. */
export type PatientMatchDto = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  mrn: string | null;
  dateOfBirth: string | null;
  suburb: string;
  street: string;
  postcode: string;
  phone: string;
  email: string;
  services: string[];
  pendingIntake: number;
  /** Sections the record already holds. */
  onRecord: ToggleSection[];
  region: string;
  /** Clinicians already seeing them, for continuity in Auto-match. */
  therapistIds: string[];
  /** Safety alerts on the record. */
  alerts: SafetyAlert[];
  funding: string;
};

export type DuplicateDto = { id: string; name: string; why: string };

export type AddPatientOnlyResult = {
  mrn: string;
  clientId: string;
  summary: string;
  pending: IntakeSection[];
};

export type AddPatientResult = {
  ref: string;
  mrn: string;
  clientId: string;
  appointmentId: string;
  summary: string;
  pending: IntakeSection[];
  /** True when this answers a retried request with the booking already made. */
  replayed: boolean;
};

/* ------------------------------------------------------------------ settings form */

export const intakeSettingsSchema = z.object({
  directVisits: z.union([z.literal("all"), z.array(z.enum(disciplines)).max(disciplines.length)]),
  allowDobSkip: z.boolean(),
  requiredAlways: z.array(z.enum(toggleSections)).max(toggleSections.length),
  requiredByFunding: z.partialRecord(
    z.enum(fundingStreams),
    z.array(z.enum(toggleSections)).max(toggleSections.length),
  ),
  clinicSite: z.object({ name: text(120), address: text(200) }).optional(),
});

/* ------------------------------------------------------------------ pending intake */

/** A patient with intake still to finish, for the pending intake list. */
export type PendingIntakeDto = {
  clientId: string;
  name: string;
  mrn: string | null;
  pending: IntakeSection[];
  onRecord: ToggleSection[];
  bookedBy: string;
  bookedAt: string;
  /** The next booked visit, so the list can be worked in visit order. */
  nextVisit: { start: string; therapist: string; ref: string } | null;
};

/** Completing intake later: the same sections as booking, for one patient. */
export const completeIntakeSchema = z.object({
  sections: z.object({
    address: sectionSchemas.address.optional(),
    representative: sectionSchemas.representative.optional(),
    funding: sectionSchemas.funding.optional(),
    referral: sectionSchemas.referral.optional(),
    clinical: sectionSchemas.clinical.optional(),
    communication: sectionSchemas.communication.optional(),
    consents: sectionSchemas.consents.optional(),
    emergency: sectionSchemas.emergency.optional(),
  }),
  notApplicable: z.partialRecord(z.enum(toggleSections), text(200)).default({}),
  dateOfBirth: day.default(""),
});
export type CompleteIntakeInput = z.infer<typeof completeIntakeSchema>;

/* ------------------------------------------------------------------ the visit, as booked */

/** What reception recorded, for the clinician's visit card and header. */
export type VisitBookingDto = {
  reason: string | null;
  visitPurpose: VisitPurpose | null;
  setting: VisitSetting | null;
  /** Intake items still to complete for this patient, in plain words. */
  intakePending: string[];
  /** A referral recorded with the booking, while it is still being reviewed. */
  referral: { id: string; reference: string; status: string; ready: boolean } | null;
  /** Held as tentative until the referral recorded with it is accepted. */
  held: boolean;
  /** Consent to care: given, still to confirm at the visit, or not tracked on older records. */
  consent: "given" | "to-confirm" | null;
  /** Communication and access needs, in plain words ("Interpreter: Arabic"). */
  needs: string[];
  /** For a follow-up: the visit that asked for it and the next action recorded then. */
  previous: { ref: string; nextFocus: string; choice: string } | null;
};

/* ------------------------------------------------------------------ closing a visit */

/** What the visit actually was, so a completed encounter is counted by what happened. */
export const servicesDelivered = ["therapy", "assessment", "screening", "other"] as const;
export type ServiceDelivered = (typeof servicesDelivered)[number];
export const serviceDeliveredLabel: Record<ServiceDelivered, string> = {
  therapy: "Therapy session",
  assessment: "Assessment",
  screening: "Screening or advice only",
  other: "Other contact",
};

/** How the visit covers assessment (OT workflow §2): chosen by the clinician at the visit. */
export const assessmentChoices = ["brief", "prior", "formal", "only"] as const;
export type AssessmentChoice = (typeof assessmentChoices)[number];
export const assessmentChoiceLabel: Record<AssessmentChoice, string> = {
  brief: "Brief findings in the note",
  prior: "Use a prior assessment",
  formal: "Formal assessment",
  only: "Assessment only",
};
export const assessmentChoiceHint: Record<AssessmentChoice, string> = {
  brief: "Enough for today: findings go in the note, no assessment record.",
  prior: "A recent assessment still holds. It's linked to this visit.",
  formal: "A full assessment is done or continued at this visit.",
  only: "The visit is an assessment with no therapy. It's counted as an assessment.",
};

/** The next action chosen at sign-off (both workflow documents). */
export const closureChoices = [
  "none",
  "book-follow-up",
  "assessment-needed",
  "continue-plan",
  "start-plan",
  "close-episode",
] as const;
export type ClosureChoice = (typeof closureChoices)[number];
export const closureLabel: Record<ClosureChoice, string> = {
  none: "No follow-up planned",
  "book-follow-up": "Book follow-up",
  "assessment-needed": "Assessment needed",
  "continue-plan": "Continue plan",
  "start-plan": "Start care plan",
  "close-episode": "Close episode",
};

/** Choices that leave work for someone: they need an owner and a due date. */
export const openClosures: readonly ClosureChoice[] = [
  "book-follow-up",
  "assessment-needed",
  "start-plan",
  "close-episode",
];

export const closureOwners = ["Scheduling", "Clinical"] as const;

export const closureFields = z.object({
  serviceDelivered: z.enum(servicesDelivered),
  choice: z.enum(closureChoices),
  nextFocus: text(500),
  owner: z.enum(closureOwners).default("Scheduling"),
  dueDate: day.default(""),
});

/** Open next actions need a due date; a fuller assessment needs the reason for it. */
export function closureRules(
  v: Pick<ClosureInput, "choice" | "dueDate" | "nextFocus">,
): RuleIssue[] {
  const out: RuleIssue[] = [];
  if (openClosures.includes(v.choice) && !v.dueDate) {
    out.push({ path: ["dueDate"], message: "Choose when it's due" });
  }
  if (v.choice === "assessment-needed" && !v.nextFocus.trim()) {
    out.push({ path: ["nextFocus"], message: "Say why a fuller assessment is needed" });
  }
  return out;
}

export const closureSchema = closureFields.superRefine((v, ctx) => {
  for (const i of closureRules(v))
    ctx.addIssue({ code: "custom", path: i.path, message: i.message });
});
export type ClosureInput = z.infer<typeof closureFields>;

/** The closure as the visit shows it. */
export type ClosureDto = {
  serviceDelivered: ServiceDelivered;
  choice: ClosureChoice;
  nextFocus: string;
  owner: string;
  dueDate: string;
  taskId: string | null;
  nextAppointment: { id: string; ref: string; start: string } | null;
  byName: string;
  at: string;
};

export type IntakeSettingsDto = {
  settings: IntakeSettings;
  updatedBy: string | null;
  updatedAt: string | null;
  canChange: boolean;
  canClinical: boolean;
};

/** What reception recorded, for the clinician: reason, purpose, setting, intake and referral. */
export function visitBookingOf(
  a: {
    status?: string;
    reason?: string | null;
    visitPurpose?: VisitPurpose | null;
    setting?: VisitSetting | null;
    purpose?: string | null;
    modality?: string;
    site?: { location: string } | null;
  },
  client:
    | {
        intake?: { sections: IntakeStatus["sections"] };
        consents?: { key: string; state: string }[];
        profile?: {
          language?: string;
          interpreter?: boolean;
          accessibility?: string[];
          accessibilityNotes?: string;
        } | null;
      }
    | null
    | undefined,
  referral:
    { _id: { toHexString(): string }; reference: string; status: string } | null | undefined,
  previous?: {
    ref?: string | null;
    closure?: { choice: ClosureChoice; nextFocus: string } | null;
  } | null,
): VisitBookingDto {
  const shape = a.visitPurpose ? null : legacyVisitShape(a);
  const pending = intakeSections.filter((s) => client?.intake?.sections[s]?.state === "pending");
  const care = client?.consents?.find((c) => c.key === "general-care");
  const p = client?.profile;
  const needs = [
    p?.interpreter ? `Interpreter${p.language ? `: ${p.language}` : ""}` : "",
    !p?.interpreter && p?.language && p.language !== "English" ? `Speaks ${p.language}` : "",
    ...(p?.accessibility ?? []),
    p?.accessibilityNotes ?? "",
  ].filter(Boolean);
  return {
    reason: a.reason ?? null,
    visitPurpose: a.visitPurpose ?? shape?.visitPurpose ?? null,
    setting: a.setting ?? shape?.setting ?? null,
    intakePending: pending.map((s) => intakeSectionInfo[s].pending),
    referral: referral
      ? {
          id: referral._id.toHexString(),
          reference: referral.reference,
          status: referral.status,
          ready: referral.status === "Accepted",
        }
      : null,
    held: a.status === "tentative",
    consent: !care ? null : care.state === "Given" ? "given" : "to-confirm",
    needs,
    previous: previous?.closure
      ? {
          ref: previous.ref ?? "",
          nextFocus: previous.closure.nextFocus,
          choice: closureLabel[previous.closure.choice],
        }
      : null,
  };
}
