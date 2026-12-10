import { z } from "zod";
import { planTypes, submitterRoles, supportCatalogue, type Discipline } from "./catalogue";
import { emptyClinical, emptyFunding } from "./form-schemas";
import {
  formFunding,
  formSettings,
  intakeFormErrors,
  intakeTherapies,
  isMobile,
  type IntakeForm,
} from "./intake-form";
import {
  reasonCodes,
  reasonLabel,
  safetyAlertLabel,
  safetyAlerts,
  urgencies,
  urgencyLabel,
} from "./intake";
import type { ReferralInput } from "./referral";

/*
 * Referring a new patient from the patient app. It asks what the intake form asks (the fields of
 * IntakeForm) without a visit to book, plus who is referring. Admin review accepts it, and only
 * then does a patient record exist.
 */

export type PatientReferrer = {
  role: (typeof submitterRoles)[number];
  name: string;
  phone: string;
  email: string;
  organisation: string;
};

/** The NDIS details a referral can't be filed without. */
export type NdisDetails = {
  number: string;
  planType: "" | (typeof planTypes)[number];
  planEndDate: string;
};

export type PatientReferralRequest = {
  referrer: PatientReferrer;
  form: IntakeForm;
  ndis: NdisDetails;
};

const str = (max: number) => z.string().max(max);

export const patientReferralSchema = z.object({
  referrer: z.object({
    role: z.enum(submitterRoles),
    name: str(120),
    phone: str(30),
    email: str(120),
    organisation: str(120),
  }),
  form: z.object({
    firstName: str(60),
    lastName: str(60),
    dateOfBirth: str(10),
    mobile: str(30),
    email: str(120),
    funding: z.union([z.literal(""), z.enum(formFunding)]),
    emergencyName: str(120),
    emergencyMobile: str(30),
    referrerName: str(120),
    referrerPractice: str(120),
    discipline: z.union([z.literal(""), z.enum(intakeTherapies)]),
    setting: z.union([z.literal(""), z.enum(formSettings)]),
    urgency: z.union([z.literal(""), z.enum(urgencies)]),
    reasonCode: z.union([z.literal(""), z.enum(reasonCodes)]),
    alerts: z.array(z.enum(safetyAlerts)).max(10),
    allergyNote: str(300),
    street: str(160),
    suburb: str(80),
    postcode: str(4),
    therapistId: str(24),
    start: str(40),
    urgencyNote: str(300),
    consentCare: z.boolean(),
    consentShare: z.boolean(),
  }),
  ndis: z.object({
    number: str(20),
    planType: z.union([z.literal(""), z.enum(planTypes)]),
    planEndDate: str(10),
  }),
});

const blank = (v: string) => v.trim() === "";

/** Every answer that needs attention, keyed like the intake form's errors. */
export function patientReferralErrors(
  r: PatientReferralRequest,
  today: string,
  now: Date,
): Record<string, string> {
  const form = { ...r.form, referrerName: r.referrer.name };
  const e = intakeFormErrors(form, {
    intent: "referral",
    mode: "new",
    book: false,
    today,
    now,
    onRecord: [],
    clinicSite: false,
  });
  delete e.referrerName;
  if (blank(r.referrer.name)) e.referrerName = "Enter your name";
  if (r.referrer.phone.trim() && !isMobile(r.referrer.phone)) {
    e.referrerPhone = "Enter a mobile like 0412 345 678";
  }
  if (blank(r.form.email) && blank(r.referrer.email)) {
    e.referrerEmail = "Give an email for the patient or for you";
  } else if (
    !blank(r.referrer.email) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.referrer.email.trim())
  ) {
    e.referrerEmail = "Check the email address";
  }
  if (blank(r.form.street)) e.street ??= "Enter the street address";
  if (blank(r.form.suburb)) e.suburb ??= "Enter the suburb";
  if (!/^\d{4}$/.test(r.form.postcode.trim())) e.postcode ??= "A postcode has 4 digits";
  if (r.form.funding === "NDIS") {
    if (blank(r.ndis.number)) e.ndisNumber = "Enter the NDIS number";
    if (!r.ndis.planType) e.planType = "Choose the plan type";
    if (!r.ndis.planEndDate) e.planEndDate = "Enter the plan end date";
  }
  return e;
}

const supportFor = (d: Discipline) =>
  supportCatalogue.find((s) => s.discipline === d && s.kind === "treatment")?.name ?? "Other";

/** The answers laid out as the referral record that admin review works from. */
export function referralFromPatientRequest(r: PatientReferralRequest): ReferralInput {
  const { form: f, referrer } = r;
  const name = `${f.firstName} ${f.lastName}`.trim();
  const reason = f.reasonCode ? reasonLabel[f.reasonCode] : "";
  const notes = [
    f.urgency ? `How soon: ${urgencyLabel[f.urgency]}.` : "",
    f.alerts.length ? `Safety alerts: ${f.alerts.map((a) => safetyAlertLabel[a]).join(", ")}.` : "",
    f.alerts.includes("allergies") && f.allergyNote.trim()
      ? `Allergic to: ${f.allergyNote.trim()}.`
      : "",
    f.emergencyName.trim()
      ? `Emergency contact: ${f.emergencyName.trim()} ${f.emergencyMobile}.`
      : "",
  ].filter(Boolean);
  const contact = {
    role: "Participant" as const,
    name,
    email: f.email.trim(),
    phone: f.mobile.trim(),
  };
  const funding =
    f.funding === "NDIS"
      ? {
          ...emptyFunding(),
          source: "NDIS" as const,
          ndisNumber: r.ndis.number.trim(),
          planType: r.ndis.planType,
          planEndDate: r.ndis.planEndDate,
        }
      : { ...emptyFunding(), source: f.funding === "" ? ("Private" as const) : f.funding };
  return {
    submitter: {
      role: referrer.role,
      name: referrer.name.trim(),
      organisation: referrer.organisation.trim(),
      email: referrer.email.trim(),
      phone: referrer.phone.trim(),
      authorityConfirmed: true,
    },
    participant: {
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      dateOfBirth: f.dateOfBirth,
      email: f.email.trim(),
      phone: f.mobile.trim(),
      address: {
        street: f.street.trim(),
        suburb: f.suburb.trim(),
        state: "QLD",
        postcode: f.postcode.trim(),
      },
    },
    funding,
    supportCoordinator: { name: "", email: "", phone: "" },
    signatory: contact,
    booking: {
      ...contact,
      email: contact.email || referrer.email.trim(),
      method: "SMS",
      preferredTime: "",
    },
    location: {
      type: f.setting === "telehealth" ? "Telehealth" : "Home",
      sameAsHome: true,
      address: { street: "", suburb: "", state: "QLD", postcode: "" },
      contactName: "",
      contactEmail: "",
      contactPhone: "",
      contactNotes: "",
    },
    clinical: emptyClinical(),
    supports: [
      {
        support: supportFor(f.discipline === "" ? "Occupational Therapy" : f.discipline),
        frequency: "Assessment",
        frequencyOther: "",
        nursingType: "",
        details: reason,
      },
    ],
    goals: "",
    comments: notes.join(" "),
    consent: { privacy: f.consentShare as true, shareWithClinicians: f.consentCare as true },
  };
}
