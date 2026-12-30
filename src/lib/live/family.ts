import { z } from "zod";

/** Shared by the portal, the apps and the server: one account's patients and link requests. */

export const linkRelationships = ["Parent or guardian", "Authorised representative"] as const;

/**
 * What a linked person may use (the spec's "caregiver with limited scope"). The patient's own
 * account has everything; clinical notes are never shown to anyone in the portal.
 */
export const accessScopes = [
  "Appointments",
  "Telehealth",
  "Care plan",
  "Documents",
  "Messages",
  "Payments",
] as const;
export type AccessScope = (typeof accessScopes)[number];

/** What a part is called on screen. The portal shows funding, never payments, so it says so. */
export const scopeLabel = (s: string) => (s === "Payments" ? "Funding" : s);

export const linkRequestSchema = z.object({
  mrn: z
    .string()
    .trim()
    .toUpperCase()
    .min(6, "Enter the MRN from a Medisense letter or invoice.")
    .max(24),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the patient's date of birth."),
  patientName: z.string().trim().min(2, "Enter the patient's name.").max(120),
  relationship: z.enum(linkRelationships),
  note: z.string().trim().max(400).default(""),
});
export type LinkRequestInput = z.infer<typeof linkRequestSchema>;

export const accessDecisionSchema = z.object({
  id: z.string().length(24),
  /** "Scope" changes what an approved link may use. */
  decision: z.enum(["Approve", "Reject", "Revoke", "Scope"]),
  reason: z.string().trim().max(400).default(""),
  scope: z.array(z.enum(accessScopes)).default([]),
});

export type FamilyPatientDto = {
  clientId: string;
  name: string;
  mrn: string;
  relationship: "Self" | "Parent or guardian" | "Authorised representative" | "Family member";
  /** What this account may use for the patient; null means everything (their own record). */
  scope: AccessScope[] | null;
  active: boolean;
  nextVisit: { start: string; discipline: string; therapistName: string } | null;
  upcoming: number;
  /** Their next visits, for the list of everyone. Empty when visits aren't shared. */
  visits: { id: string; start: string; service: string; clinician: string; mode: string }[];
};

export type FamilyDto = {
  /** False for someone's family member, who can't add family or look at other patients. */
  main: boolean;
  patients: FamilyPatientDto[];
  requests: {
    id: string;
    patientName: string;
    relationship: string;
    status: "Pending" | "Approved" | "Rejected" | "Revoked";
    requestedAt: string;
    reason: string;
    /** What was entered, so a pending request can be corrected. */
    mrn: string;
    dob: string;
    note: string;
  }[];
};

export type AccessRequestDto = {
  id: string;
  account: { name: string; email: string };
  entered: { mrn: string; dob: string; patientName: string };
  matched: { clientId: string; name: string; mrn: string } | null;
  relationship: string;
  note: string;
  scope: string[];
  status: "Pending" | "Approved" | "Rejected" | "Revoked";
  requestedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  reason: string;
};
