import { z } from "zod";
import type { ContactRole, SubmitterRole } from "./catalogue";
import { familyRelationships, type FamilyRelationship } from "./family-rules";
import {
  familyReferralSchema,
  referralSchema,
  type ReferralInput,
  type ReferralStatus,
} from "./referral";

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
});
/** The same answers every referral gives; who is asking comes from the account. */
export type CareRequest = z.infer<typeof careRequestSchema> & { referral: ReferralInput };

/** What the form opens with: the account's own details, or the declined request's answers. */
export type CareRequestStart = {
  kind: RequestKind;
  previousId: string | null;
  relationship: FamilyRelationship;
  referral: ReferralInput;
  account: Account;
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

const submitterRole = (relationship: FamilyRelationship): SubmitterRole =>
  relationship === "Family member" ? "Other referrer" : relationship;
export const contactRoleOf = (relationship: FamilyRelationship): ContactRole =>
  relationship === "Parent or guardian" ? "Parent or guardian" : "Other";

/** The request as the referral record that admins work from, with the account as who asked. */
export function referralFromCareRequest(c: CareRequest, account: Account): ReferralInput {
  const { referral: r } = c;
  const p = r.participant;
  const asker = { organisation: "", email: account.email, authorityConfirmed: true as const };
  if (c.for === "self")
    return {
      ...r,
      submitter: {
        ...asker,
        role: "Participant",
        name: `${p.firstName} ${p.lastName}`.trim(),
        phone: p.phone || account.phone,
      },
      participant: { ...p, email: account.email },
    };
  // The account's own address isn't the family member's: they'd share one sign-in.
  const shared = p.email.trim().toLowerCase() === account.email.toLowerCase();
  return {
    ...r,
    submitter: {
      ...asker,
      role: submitterRole(c.relationship),
      name: account.name,
      phone: account.phone,
    },
    participant: shared ? { ...p, email: "" } : p,
  };
}

/** Checks a request with the rules every referral follows; only family may leave the email out. */
export const parseCareRequest = (c: CareRequest, account: Account) =>
  (c.for === "family" ? familyReferralSchema : referralSchema).safeParse(
    referralFromCareRequest(c, account),
  );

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
