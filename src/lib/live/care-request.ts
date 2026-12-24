import { z } from "zod";
import type { ContactRole, SubmitterRole } from "./catalogue";
import { familyRelationships, type FamilyRelationship } from "./family-rules";
import { ageOn } from "./intake";
import { isMobile } from "./intake-form";
import {
  patientReferralErrors,
  patientReferralSchema,
  referralFromPatientRequest,
  type PatientReferralRequest,
} from "./patient-referral";
import type { ReferralInput, ReferralStatus } from "./referral";

/*
 * A request made from someone's own account: therapy for themselves, or care for a family member.
 * It is saved as a referral like any other, so an admin accepts it from the same inbox
 * (docs/patient-access-plan.md, 3.1).
 */

export const requestKinds = ["self", "family"] as const;
export type RequestKind = (typeof requestKinds)[number];

export const careRequestSchema = z.object({
  for: z.enum(requestKinds),
  /** The declined request this one follows. */
  previousId: z
    .string()
    .regex(/^[a-f\d]{24}$/)
    .nullable()
    .default(null),
  relationship: z.enum(familyRelationships),
  /** Anything that could be unsafe for the patient or the therapist. The clinical lead checks it. */
  risk: z.string().trim().max(1000).default(""),
  request: patientReferralSchema,
});
export type CareRequest = Omit<z.infer<typeof careRequestSchema>, "request"> & {
  request: PatientReferralRequest;
};

/** What the form opens with: the account's own details, or the declined request's answers. */
export type CareRequestStart = {
  kind: RequestKind;
  previousId: string | null;
  relationship: FamilyRelationship;
  risk: string;
  request: PatientReferralRequest;
  /** Someone already a patient: their name and birthday come from their record. */
  fixed: boolean;
};

export const requestStatuses = [
  "Sent",
  "Being reviewed",
  "Information needed",
  "Waitlisted",
  "Accepted",
  "Declined",
  "Withdrawn",
] as const;
export type RequestStatus = (typeof requestStatuses)[number];

export type CareRequestDto = {
  id: string;
  reference: string;
  kind: RequestKind;
  name: string;
  relationship: string;
  services: string[];
  sentAt: string;
  status: RequestStatus;
  /** Why it was declined, or what Medisense asked. */
  message: string;
  canRepeat: boolean;
  canWithdraw: boolean;
};

export type CareRequestsDto = {
  requests: CareRequestDto[];
  /** The account has a patient record of its own. */
  isPatient: boolean;
  /** Someone's family member can't add family of their own. */
  canAddFamily: boolean;
  /** One request for yourself at a time. */
  selfOpen: boolean;
};

export type Account = { name: string; email: string; phone: string };

/** The person asking, as the short form's "referred by". */
export function withAccount(c: CareRequest, account: Account): PatientReferralRequest {
  const f = c.request.form;
  const phone = isMobile(account.phone) ? account.phone : f.mobile;
  if (c.for === "self")
    return {
      ...c.request,
      form: { ...f, email: account.email },
      referrer: {
        role: "Participant",
        name: `${f.firstName} ${f.lastName}`.trim(),
        phone: f.mobile,
        email: account.email,
        organisation: "",
      },
    };
  const role: SubmitterRole =
    c.relationship === "Family member" ? "Other referrer" : c.relationship;
  // The account's own address isn't the family member's: they'd share one sign-in.
  const shared = f.email.trim().toLowerCase() === account.email.toLowerCase();
  return {
    ...c.request,
    form: shared ? { ...f, email: "" } : f,
    referrer: { role, name: account.name, phone, email: account.email, organisation: "" },
  };
}

export function careRequestErrors(c: CareRequest, account: Account, today: string, now: Date) {
  return patientReferralErrors(withAccount(c, account), today, now);
}

/** The request as the referral record that admins work from. */
export function referralFromCareRequest(
  c: CareRequest,
  account: Account,
  today: string,
): ReferralInput {
  const request = withAccount(c, account);
  const base = referralFromPatientRequest(request);
  const risk = c.risk.trim();
  const clinical = risk
    ? { ...base.clinical, knownRisk: "Yes" as const, riskDetails: risk }
    : base.clinical;
  if (c.for === "self") return { ...base, clinical };
  const { referrer, form } = request;
  const role: ContactRole =
    c.relationship === "Parent or guardian" ? "Parent or guardian" : "Other";
  const asker = { role, name: referrer.name, email: referrer.email, phone: referrer.phone };
  const age = ageOn(form.dateOfBirth, today);
  const signsOwn = c.relationship === "Family member" && age !== null && age >= 18;
  return {
    ...base,
    clinical,
    booking: { ...base.booking, ...asker },
    signatory: signsOwn ? { ...base.signatory, email: form.email || referrer.email } : asker,
  };
}

/** Where a request is, in the words the person who sent it sees. */
export function requestStatus(status: ReferralStatus, taken: boolean): RequestStatus {
  switch (status) {
    case "Submitted":
      return "Sent";
    case "Under Admin Review":
      return taken ? "Being reviewed" : "Sent";
    case "Needs Information":
      return "Information needed";
    case "Waitlisted":
    case "Declined":
    case "Withdrawn":
    case "Accepted":
      return status;
    case "Closed":
      return "Accepted";
    default:
      return "Being reviewed";
  }
}

export const isOpenRequest = (s: RequestStatus) =>
  s === "Sent" || s === "Being reviewed" || s === "Information needed" || s === "Waitlisted";
