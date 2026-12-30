import { FUNDING_LABEL } from "./intake";
import { dayFromIso, flowDay } from "./time";
import {
  DISCIPLINES,
  PROGRAMS,
  SERVICE_NAME,
  type Channel,
  type Discipline,
  type Program,
} from "./types";

/*
 * The short set of answers an email or a phone call gives, and how they become a referral. Both
 * use the same fields and the same "what is missing" rule, so they land in the same stage.
 */

export const FIELD_KEYS = [
  "first",
  "last",
  "dob",
  "medicare",
  "street",
  "suburb",
  "postcode",
  "contactName",
  "contactRelation",
  "contactPhone",
  "contactEmail",
  "program",
  "fundingRef",
  "services",
  "reason",
  "goals",
  "urgency",
  "safety",
  "referrerName",
  "referrerType",
  "referrerOrg",
  "referrerEmail",
  "referrerPhone",
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];
export type Answers = Record<FieldKey, string>;

export const FIELD_LABEL: Record<FieldKey, string> = {
  first: "First name",
  last: "Last name",
  dob: "Date of birth",
  medicare: "Medicare number",
  street: "Street address",
  suburb: "Suburb",
  postcode: "Postcode",
  contactName: "Who books visits",
  contactRelation: "Relationship",
  contactPhone: "Mobile",
  contactEmail: "Email",
  program: "Funding",
  fundingRef: "Funding details",
  services: "Therapy",
  reason: "Reason for referral",
  goals: "Goals",
  urgency: "How soon",
  safety: "Safety at visits",
  referrerName: "Name",
  referrerType: "They are a",
  referrerOrg: "Organisation",
  referrerEmail: "Email",
  referrerPhone: "Phone",
};

export const REFERRER_TYPES = [
  "Family",
  "Patient",
  "GP",
  "Support coordinator",
  "Hospital",
  "Other",
] as const;
export const URGENCIES = ["Urgent", "Within 2 weeks", "Routine"] as const;

export const blankAnswers = () =>
  Object.fromEntries(FIELD_KEYS.map((k) => [k, ""])) as unknown as Answers;

export const isProgram = (v: string): v is Program => (PROGRAMS as string[]).includes(v);
/** The therapies named in a "Services" answer ("OT, Speech"). */
export const servicesIn = (v: string): Discipline[] =>
  v
    .split(",")
    .map((x) => x.trim())
    .filter((x): x is Discipline => (DISCIPLINES as string[]).includes(x));

const validDob = (v: string) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const at = new Date(Date.UTC(y, mo - 1, d));
  if (at.getUTCDate() !== d || at.getUTCMonth() !== mo - 1 || y < 1900) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

/** Whole years today, or null when the date isn't a real one in the past. */
export function ageFrom(dob: string): number | null {
  const iso = validDob(dob);
  if (!iso || dayFromIso(iso) > 0) return null;
  const today = flowDay();
  const years = Number(today.slice(0, 4)) - Number(iso.slice(0, 4));
  return today.slice(5) < iso.slice(5) ? years - 1 : years;
}

export const goodPhone = (v: string) => /^(\+?61|0)[2-478]\d{8}$/.test(v.replace(/[\s()-]/g, ""));
export const goodEmail = (v: string) => /^\S+@\S+\.\S+$/.test(v.trim());

export type Missing = { key: FieldKey; label: string };

/** What must still be asked before clinical review. An address can follow later on a phone call. */
export function missingFrom(a: Answers, channel: Channel): Missing[] {
  const out: Missing[] = [];
  const need = (ok: boolean, key: FieldKey, label: string) => {
    if (!ok) out.push({ key, label });
  };
  need(!!a.first.trim() && !!a.last.trim(), "first", "Patient's full name");
  need(ageFrom(a.dob) !== null, "dob", "Date of birth");
  need(!!a.suburb.trim(), "suburb", "Suburb");
  need(!!a.street.trim() && /^4\d{3}$/.test(a.postcode.trim()), "street", "Home address");
  need(!!a.contactName.trim(), "contactName", "Who books visits");
  need(goodPhone(a.contactPhone), "contactPhone", "Mobile number");
  need(goodEmail(a.contactEmail), "contactEmail", "Email to sign in with");
  need(isProgram(a.program), "program", "Funding");
  if (isProgram(a.program)) {
    const label = FUNDING_LABEL[a.program];
    if (label) {
      const digits = a.fundingRef.replace(/\s/g, "");
      const ok =
        a.program === "NDIS" || a.program === "Early Childhood"
          ? /^\d{9}$/.test(digits)
          : digits.length >= 4;
      need(ok, "fundingRef", label);
    }
  }
  need(servicesIn(a.services).length > 0, "services", "Which therapy");
  need(!!a.referrerName.trim(), "referrerName", "Referrer's name");
  if (channel === "Email" || channel === "Fax")
    need(
      goodEmail(a.referrerEmail) || goodPhone(a.referrerPhone),
      "referrerEmail",
      "How to reach the referrer",
    );
  return out;
}

/** The `referral.add` form for these answers. */
export function formFrom(
  a: Answers,
  extra: { channel: Channel; owner: string; comments?: string; consent?: boolean },
) {
  const missing = missingFrom(a, extra.channel);
  const program: Program = isProgram(a.program) ? a.program : "Private";
  const gap = new Set(missing.map((m) => m.key));
  const age = ageFrom(a.dob);
  const fundingLabel = isProgram(a.program) ? FUNDING_LABEL[a.program] : null;
  return {
    first: a.first.trim(),
    last: a.last.trim(),
    age: age ?? 0,
    dob: a.dob.trim(),
    street: a.street.trim(),
    suburb: a.suburb.trim(),
    postcode: a.postcode.trim(),
    medicare: a.medicare.trim(),
    program,
    fundingRef: a.fundingRef.trim(),
    channel: extra.channel,
    referrerType: a.referrerType || "Other",
    referrerName: a.referrerName.trim(),
    org: a.referrerOrg.trim(),
    referrerEmail: a.referrerEmail.trim(),
    referrerPhone: a.referrerPhone.trim(),
    owner: extra.owner,
    checks: [
      { label: "Patient and date of birth", ok: !gap.has("first") && !gap.has("dob") },
      { label: "Address", ok: !gap.has("street") && !gap.has("suburb") },
      { label: "No duplicate found", ok: true },
      isProgram(a.program)
        ? { label: fundingLabel ?? "Funding", ok: !gap.has("fundingRef") }
        : { label: "Funding", ok: false },
      { label: "Booking contact", ok: !gap.has("contactName") && !gap.has("contactPhone") },
      { label: "Patient email", ok: !gap.has("contactEmail") },
      { label: "At least one support", ok: !gap.has("services") },
      { label: "Consent to collect and share information", ok: false },
    ],
    missing: missing.map((m) => m.label),
    diagnosis: a.reason.trim(),
    services: servicesIn(a.services).map((discipline) => ({ discipline, freq: "Fortnightly" })),
    places: "Home",
    urgency: a.urgency || "Routine",
    signName: a.contactName.trim(),
    signRole: a.contactRelation.trim() || "contact",
    bookName: a.contactName.trim(),
    bookBy: "text",
    bookPhone: a.contactPhone.trim(),
    bookEmail: a.contactEmail.trim(),
    // A parent's or carer's email is the sign-in when they look after the visits.
    email: a.contactEmail.trim(),
    behaviours: "",
    // An email or a short call rarely says No, so it is asked before approving.
    behavioursSaid: "unanswered",
    riskSaid: a.safety.trim() ? "yes" : "unanswered",
    presentSaid: "unanswered",
    // A dog or a hard driveway is a risk at the visit, not something about the patient.
    risk: a.safety.trim(),
    present: "",
    goals: a.goals.trim(),
    comments: extra.comments?.trim() ?? "",
    consent: extra.consent === true,
  };
}

export const serviceText = (v: string) =>
  servicesIn(v)
    .map((d) => SERVICE_NAME[d])
    .join(", ");
