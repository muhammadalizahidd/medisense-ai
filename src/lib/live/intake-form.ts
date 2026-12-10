import { supportInfo, type Discipline, type Support } from "./catalogue";
import { emptyFunding } from "./form-schemas";
import {
  reasonLabel,
  urgencyDays,
  type BookingClinicianDto,
  type ReasonCode,
  type SafetyAlert,
  type ToggleSection,
  type Urgency,
  type VisitPurpose,
} from "./intake";

/*
 * The one patient intake form (docs/intake-fields-plan.md): the same seven sections whether staff
 * add a referral, add a patient or book a visit. This file holds what the form asks, its rules and
 * how its answers become the request the server already accepts, so the browser and the tests
 * share one definition.
 */

/** The therapies offered on the form, in the order intake staff asked for. */
export const intakeTherapies = [
  "Occupational Therapy",
  "Physiotherapy",
  "Speech Pathology",
  "Podiatry",
  "Dietetics",
  "Psychology",
  "Exercise Physiology",
  "Social Work",
  "Nursing",
] as const satisfies readonly Discipline[];

/** "Occupational therapy": the catalogue's names in sentence case. */
export const therapyLabel = (d: string) => d.charAt(0) + d.slice(1).toLowerCase();

export const formFunding = ["NDIS", "Aged Care", "Private", "DVA"] as const;
export type FormFunding = (typeof formFunding)[number];
export const formFundingLabel: Record<FormFunding, string> = {
  NDIS: "NDIS",
  "Aged Care": "Aged care",
  Private: "Private",
  DVA: "DVA",
};

export const formSettings = ["home", "clinic", "telehealth"] as const;
export type FormSetting = (typeof formSettings)[number];
export const formSettingLabel: Record<FormSetting, string> = {
  home: "Home visit",
  clinic: "Clinic",
  telehealth: "Telehealth",
};

/** Suburbs most patients come from, offered as one-tap picks with their postcodes. */
export const quickSuburbs = [
  ["Indooroopilly", "4068"],
  ["Chermside", "4032"],
  ["Toowong", "4066"],
  ["Kelvin Grove", "4059"],
  ["Carindale", "4152"],
  ["Sunnybank", "4109"],
] as const;

/** How the form was opened: it changes what is required and what saving does. */
export type IntakeIntent = "referral" | "patient" | "book";

export type IntakeForm = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  mobile: string;
  email: string;
  funding: FormFunding | "";
  emergencyName: string;
  emergencyMobile: string;
  referrerName: string;
  referrerPractice: string;
  discipline: Discipline | "";
  setting: FormSetting | "";
  urgency: Urgency | "";
  reasonCode: ReasonCode | "";
  alerts: SafetyAlert[];
  allergyNote: string;
  street: string;
  suburb: string;
  postcode: string;
  therapistId: string;
  start: string;
  /** Why the chosen time is later than the urgency allows. */
  urgencyNote: string;
  consentCare: boolean;
  consentShare: boolean;
};

export const blankIntakeForm = (): IntakeForm => ({
  firstName: "",
  lastName: "",
  dateOfBirth: "",
  mobile: "",
  email: "",
  funding: "",
  emergencyName: "",
  emergencyMobile: "",
  referrerName: "",
  referrerPractice: "",
  discipline: "",
  setting: "",
  urgency: "",
  reasonCode: "",
  alerts: [],
  allergyNote: "",
  street: "",
  suburb: "",
  postcode: "",
  therapistId: "",
  start: "",
  urgencyNote: "",
  consentCare: false,
  consentShare: false,
});

/** What the rules need to know beyond the answers. */
export type FormContext = {
  intent: IntakeIntent;
  mode: "new" | "existing";
  /** A visit is being booked now. */
  book: boolean;
  /** Today in Brisbane, YYYY-MM-DD. */
  today: string;
  /** For the urgency window. */
  now: Date;
  /** Sections the chosen patient's record already holds. */
  onRecord: readonly ToggleSection[];
  clinicSite: boolean;
};

const blank = (v: string) => v.trim() === "";
const digits = (v: string) => v.replace(/\D/g, "");

/** An Australian mobile: 04xx xxx xxx, or +61 4xx xxx xxx. */
export function isMobile(v: string): boolean {
  const d = digits(v);
  return /^04\d{8}$/.test(d) || /^614\d{8}$/.test(d);
}

/** The visit purpose that follows from the reason, as the schedule and reports count it. */
export function purposeFor(reason: ReasonCode, mode: "new" | "existing"): VisitPurpose {
  if (reason === "follow-up") return "follow-up";
  if (reason === "equipment-review" && mode === "existing") return "follow-up";
  return "assessment";
}

/** True when the visit is later than the urgency allows. */
export function visitLate(start: string, urgency: Urgency | "", now: Date): boolean {
  const days = urgency ? urgencyDays[urgency] : null;
  if (days === null || !start) return false;
  return Date.parse(start) - now.getTime() > days * 86_400_000;
}

/** A home visit needs an address, unless the patient's record already has one. */
export const addressNeeded = (f: IntakeForm, ctx: FormContext) =>
  f.setting === "home" && !(ctx.mode === "existing" && ctx.onRecord.includes("address"));

/** Consent is asked of every new patient, and of anyone whose record doesn't hold it yet. */
export const consentNeeded = (ctx: FormContext) =>
  ctx.mode === "new" || !ctx.onRecord.includes("consents");

export const hasAddress = (f: IntakeForm) =>
  !blank(f.street) || !blank(f.suburb) || !blank(f.postcode);

/** Every answer that needs attention, keyed by the field it belongs to. */
export function intakeFormErrors(f: IntakeForm, ctx: FormContext): Record<string, string> {
  const e: Record<string, string> = {};
  if (ctx.mode === "new") {
    if (blank(f.firstName)) e.firstName = "Enter the first name";
    if (blank(f.lastName)) e.lastName = "Enter the last name";
    if (!f.dateOfBirth) e.dateOfBirth = "Enter the date of birth";
    else if (ctx.today && f.dateOfBirth > ctx.today) {
      e.dateOfBirth = "The date of birth can't be in the future";
    } else if (f.dateOfBirth < "1900-01-01") e.dateOfBirth = "Check the year of birth";
    if (blank(f.mobile)) e.mobile = "Enter the mobile number";
    else if (!isMobile(f.mobile)) e.mobile = "Enter a mobile like 0412 345 678";
    if (!blank(f.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) {
      e.email = "Check the email address";
    }
    if (!f.funding) e.funding = "Choose how it's funded";
  }
  if (blank(f.emergencyName) !== blank(f.emergencyMobile)) {
    if (blank(f.emergencyName)) e.emergencyName = "Enter the emergency contact's name";
    else e.emergencyMobile = "Enter the emergency contact's mobile";
  } else if (!blank(f.emergencyMobile) && !isMobile(f.emergencyMobile)) {
    e.emergencyMobile = "Enter a mobile like 0412 345 678";
  }
  if (ctx.intent === "referral" && blank(f.referrerName)) {
    e.referrerName = "Enter who referred them";
  }
  if (!f.discipline) e.discipline = "Choose the therapy";
  if (!f.setting) e.setting = "Choose where";
  else if (f.setting === "clinic" && !ctx.clinicSite) {
    e.setting = "No clinic site is set up yet. Choose a home visit or telehealth.";
  }
  if (!f.urgency) e.urgency = "Choose how soon";
  if (!f.reasonCode) e.reasonCode = "Choose the reason";
  if (f.alerts.includes("allergies") && blank(f.allergyNote)) {
    e.allergyNote = "Say what they're allergic to";
  }
  if (addressNeeded(f, ctx) || hasAddress(f)) {
    const why = addressNeeded(f, ctx) ? "" : ", or clear the address";
    if (blank(f.street)) e.street = `Enter the street address${why}`;
    if (blank(f.suburb)) e.suburb = `Enter the suburb${why}`;
    if (!/^\d{4}$/.test(f.postcode.trim())) e.postcode = "A postcode has 4 digits";
  }
  if (ctx.book) {
    if (!f.therapistId) e.therapistId = "Choose a therapist";
    else if (!f.start) e.start = "Choose a time";
    else if (visitLate(f.start, f.urgency, ctx.now) && blank(f.urgencyNote)) {
      e.urgencyNote = "Say why this time is later than the urgency allows";
    }
  }
  if (consentNeeded(ctx)) {
    if (!f.consentCare) e.consentCare = "The patient needs to agree to care and a clinical record";
    if (!f.consentShare) e.consentShare = "The patient needs to agree to share their details";
  }
  return e;
}

export type RequestExtra = {
  idempotencyKey: string;
  clientId?: string;
  /** The chosen patient's name, for an existing patient. */
  patient?: { firstName: string; lastName: string };
  duplicateNote: string;
  minutes: number;
  followUpOf?: string;
};

/** The sections the server stores, built from the answers that were given. */
function sectionsFrom(f: IntakeForm, ctx: FormContext) {
  const out: Record<string, unknown> = {};
  if (ctx.mode === "new" && f.funding) out.funding = { ...emptyFunding(), source: f.funding };
  if (!blank(f.emergencyName) && !blank(f.emergencyMobile)) {
    out.emergency = { name: f.emergencyName.trim(), relationship: "", phone: f.emergencyMobile };
  }
  if (!blank(f.referrerName)) {
    out.referral = {
      role: "Other referrer",
      name: f.referrerName.trim(),
      organisation: f.referrerPractice.trim(),
      phone: "",
      email: "",
      outstanding: "",
    };
  }
  if (hasAddress(f)) {
    out.address = {
      street: f.street.trim(),
      suburb: f.suburb.trim(),
      state: "QLD",
      postcode: f.postcode.trim(),
      accessNotes: "",
      parking: "",
    };
  }
  if (consentNeeded(ctx) && f.consentCare && f.consentShare) {
    out.consents = {
      generalCare: "Given",
      privacyNotice: "Given",
      respondent: `${f.firstName} ${f.lastName}`.trim() || "The patient",
    };
  }
  return out;
}

function identity(f: IntakeForm, patient?: { firstName: string; lastName: string }) {
  return {
    firstName: patient?.firstName ?? f.firstName.trim(),
    lastName: patient?.lastName ?? f.lastName.trim(),
    dateOfBirth: patient ? "" : f.dateOfBirth,
    dobSkipReason: patient ? "On the patient record" : "",
    phone: patient ? "" : f.mobile.trim(),
    email: patient ? "" : f.email.trim(),
    contactMethod: "SMS" as const,
    caller: "patient" as const,
  };
}

const extras = (f: IntakeForm, ctx: FormContext) => ({
  ...(f.alerts.length ? { alerts: f.alerts } : {}),
  ...(f.alerts.includes("allergies") ? { allergyNote: f.allergyNote.trim() } : {}),
  ...(ctx.mode === "new" && f.funding === "NDIS" ? { fundingLater: true } : {}),
});

/** The request for `POST …/patients/book`: patient (new or existing) and the visit together. */
export function toBookRequest(f: IntakeForm, ctx: FormContext, x: RequestExtra) {
  const reasonCode = f.reasonCode || "initial-assessment";
  return {
    mode: ctx.mode,
    ...(x.clientId ? { clientId: x.clientId } : {}),
    idempotencyKey: x.idempotencyKey,
    core: {
      ...identity(f, x.patient),
      discipline: f.discipline,
      visitPurpose: purposeFor(reasonCode, ctx.mode),
      setting: f.setting,
      therapistId: f.therapistId,
      start: f.start,
      minutes: x.minutes,
      reason: reasonLabel[reasonCode],
      urgency: f.urgency || "routine",
      reasonCode,
      urgencyNote: visitLate(f.start, f.urgency, ctx.now) ? f.urgencyNote.trim() : "",
      place: { name: "", address: "" },
      ...(x.followUpOf ? { followUpOf: x.followUpOf } : {}),
    },
    sections: sectionsFrom(f, ctx),
    notApplicable: {},
    duplicateNote: x.duplicateNote,
    ...extras(f, ctx),
  };
}

/** The request for `POST …/patients/add`: a new patient and what they need, with no visit. */
export function toAddRequest(f: IntakeForm, ctx: FormContext, duplicateNote: string) {
  const reasonCode = f.reasonCode || "initial-assessment";
  return {
    core: identity(f),
    need: {
      discipline: f.discipline,
      setting: f.setting,
      urgency: f.urgency || "routine",
      reasonCode,
      reason: reasonLabel[reasonCode],
    },
    sections: sectionsFrom(f, ctx),
    notApplicable: {},
    duplicateNote,
    ...extras(f, ctx),
  };
}

/* ------------------------------------------------------------------ Auto-match */

export type MatchReason = { label: string; tone: "good" | "warn" };
export type RankedClinician = {
  clinician: BookingClinicianDto;
  score: number;
  reasons: MatchReason[];
};

/** Brisbane North or South from a Queensland postcode, as the server places patients. */
export function regionForPostcode(postcode: string): string | null {
  if (!/^\d{4}$/.test(postcode.trim())) return null;
  const n = Number(postcode);
  if (n >= 4100 && n <= 4299) return "Brisbane South";
  if ((n >= 4000 && n <= 4099) || (n >= 4500 && n <= 4599)) return "Brisbane North";
  return null;
}

/**
 * The therapists for the chosen therapy, best first, with the rules that placed them. It only
 * orders the list: a person still picks the therapist, so a suggestion never acts on its own.
 */
export function rankClinicians(
  clinicians: readonly BookingClinicianDto[],
  opts: {
    discipline: string;
    region: string | null;
    urgency: Urgency | "";
    now: Date;
    seenBy: readonly string[];
  },
): RankedClinician[] {
  const days = opts.urgency ? urgencyDays[opts.urgency] : null;
  return clinicians
    .filter((c) => c.discipline === opts.discipline)
    .map((c) => {
      const reasons: MatchReason[] = [];
      let score = 0;
      if (opts.seenBy.includes(c.id)) {
        score += 40;
        reasons.push({ label: "Already sees them", tone: "good" });
      }
      if (opts.region && c.region === opts.region) {
        score += 25;
        reasons.push({ label: "Same region", tone: "good" });
      }
      if (c.caseloadScore < 60) {
        score += 15;
        reasons.push({ label: "Has room", tone: "good" });
      } else if (c.caseloadScore >= 80) {
        score -= 20;
        reasons.push({ label: "Caseload at risk", tone: "warn" });
      }
      const first = c.slots[0];
      if (!first) {
        score -= 50;
        reasons.push({ label: "No free times", tone: "warn" });
      } else {
        const wait = (Date.parse(first) - opts.now.getTime()) / 86_400_000;
        if (days !== null && wait <= days) {
          score += 20;
          reasons.push({ label: "Free in time", tone: "good" });
        } else if (days !== null) {
          reasons.push({ label: "Later than needed", tone: "warn" });
        }
        score -= Math.min(Math.max(wait, 0), 30) / 3;
      }
      return { clinician: c, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.clinician.name.localeCompare(b.clinician.name));
}

/* ------------------------------------------------------------------ filling from a referral */

/** A referral read by the reader, as answers for staff to check before saving. */
export function formFromReferral(r: {
  participant: {
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    phone: string;
    email: string;
    address: { street: string; suburb: string; postcode: string };
  };
  submitter: { name: string; organisation: string };
  funding: { source: string };
  location: { type: string };
  supports: readonly { support: Support }[];
  consent: { privacy: boolean; shareWithClinicians: boolean };
}): Partial<IntakeForm> {
  const funding = formFunding.find((f) => f === r.funding.source);
  const first = r.supports.map((s) => supportInfo(s.support).discipline).find(Boolean);
  const discipline = intakeTherapies.find((d) => d === first);
  return {
    firstName: r.participant.firstName,
    lastName: r.participant.lastName,
    dateOfBirth: r.participant.dateOfBirth,
    mobile: r.participant.phone,
    email: r.participant.email,
    ...(funding ? { funding } : {}),
    referrerName: r.submitter.name,
    referrerPractice: r.submitter.organisation,
    ...(discipline ? { discipline } : {}),
    ...(r.location.type === "Telehealth"
      ? { setting: "telehealth" as const }
      : r.location.type === "Home"
        ? { setting: "home" as const }
        : {}),
    street: r.participant.address.street,
    suburb: r.participant.address.suburb,
    postcode: r.participant.address.postcode,
    consentCare: r.consent.shareWithClinicians,
    consentShare: r.consent.privacy,
  };
}
