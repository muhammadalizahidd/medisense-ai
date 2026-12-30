import { z } from "zod";
import {
  australianStates,
  contactRoles,
  fundingStreams,
  planTypes,
  yesNoUnknown,
  yesNoUnsure,
} from "./catalogue";

/*
 * Field schemas and rules shared by every form that records a patient's details: the referral
 * form and the add-patient booking form. Keeping them in one place stops the two drifting apart.
 */

export const text = (max = 200) => z.string().trim().max(max);
export const required = (label: string, max = 200) =>
  z.string().trim().min(1, `Enter ${label}`).max(max);
export const optionalEmail = z
  .union([z.literal(""), z.email("Check the email address")])
  .transform((v) => v.toLowerCase());
export const phone = z
  .string()
  .trim()
  .max(30)
  .refine((v) => v === "" || /^[+()\d\s-]{8,}$/.test(v), "Check the phone number");
export const day = z.union([
  z.literal(""),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Check the date"),
]);

/** Any address: every part may still be blank. */
export const addressSchema = z.object({
  street: text(160),
  suburb: text(80),
  state: z.enum(australianStates),
  postcode: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, "A postcode has 4 digits"),
});

/** The patient's home address, where every part is needed. */
export const homeAddressSchema = addressSchema.extend({
  street: required("the street address", 160),
  suburb: required("the suburb", 80),
  postcode: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "A postcode has 4 digits"),
});

export const contactSchema = z.object({
  role: z.enum(contactRoles),
  name: text(120),
  email: optionalEmail,
  phone,
});

export const fundingSchema = z.object({
  source: z.enum(fundingStreams),
  ndisNumber: text(20),
  planEndDate: day,
  /** The plan end date has passed and the referrer says a new plan is on the way. */
  planRenewing: z.boolean().optional(),
  planType: z.union([z.literal(""), z.enum(planTypes)]),
  fundingPeriods: z.union([z.literal(""), z.enum(yesNoUnsure)]),
  /** F05: only when the plan has funding periods. Dates only; no balance is inferred. */
  periods: z
    .array(z.object({ start: day, end: day }))
    .max(12)
    .default([]),
  planManagerCompany: text(120),
  planManagerEmail: optionalEmail,
  otherDetails: text(300),
});
export type FundingInput = z.infer<typeof fundingSchema>;

export const clinicalSchema = z.object({
  diagnosis: text(500),
  behaviours: z.enum(yesNoUnknown, "Answer yes or no"),
  behavioursDetails: text(1000),
  knownRisk: z.enum(yesNoUnknown, "Answer yes or no"),
  riskDetails: text(1000),
  personPresent: z.boolean(),
  personPresentDetails: text(300),
});
export type ClinicalInput = z.infer<typeof clinicalSchema>;

export type RuleIssue = { path: (string | number)[]; message: string };
type Path = (string | number)[];

// Forms check unsaved text, which the schema hasn't trimmed yet.
const blank = (v: string) => v.trim() === "";

/** Answers that depend on other funding answers, such as an NDIS number once NDIS is chosen. */
export function fundingRules(
  f: FundingInput,
  at: Path,
  /** The referral form asks for the period dates without insisting on them. */
  { periodsOptional = false } = {},
): RuleIssue[] {
  const out: RuleIssue[] = [];
  const issue = (path: Path, message: string) => out.push({ path: [...at, ...path], message });
  if (f.source !== "NDIS") return out;
  if (blank(f.ndisNumber)) issue(["ndisNumber"], "Enter the NDIS number");
  if (!f.planEndDate) issue(["planEndDate"], "Enter the plan end date");
  if (!f.planType) issue(["planType"], "Choose the plan type");
  if (f.fundingPeriods === "Yes") {
    if (!f.periods.length && !periodsOptional)
      issue(["periods"], "Add at least one funding period");
    f.periods.forEach((p, i) => {
      if (!p.start && !periodsOptional) issue(["periods", i, "start"], "Enter the start date");
      if (!p.end && !periodsOptional) issue(["periods", i, "end"], "Enter the end date");
      if (p.start && p.end && p.start > p.end) {
        issue(["periods", i, "end"], "The end date must be after the start date");
      }
    });
  }
  return out;
}

/** A "Yes" to a safety question needs the details that go with it. */
export function clinicalRules(c: ClinicalInput, at: Path): RuleIssue[] {
  const out: RuleIssue[] = [];
  const issue = (path: Path, message: string) => out.push({ path: [...at, ...path], message });
  if (c.behaviours === "Yes" && blank(c.behavioursDetails)) {
    issue(["behavioursDetails"], "Describe the behaviours of concern");
  }
  if (c.knownRisk === "Yes" && blank(c.riskDetails)) {
    issue(["riskDetails"], "Describe the known risk");
  }
  if (c.personPresent && blank(c.personPresentDetails)) {
    issue(["personPresentDetails"], "Say who needs to be present");
  }
  return out;
}

export function emptyFunding(): FundingInput {
  return {
    source: "NDIS",
    ndisNumber: "",
    planEndDate: "",
    planType: "",
    fundingPeriods: "",
    periods: [],
    planManagerCompany: "",
    planManagerEmail: "",
    otherDetails: "",
  };
}

export function emptyClinical(): ClinicalInput {
  return {
    diagnosis: "",
    behaviours: "No",
    behavioursDetails: "",
    knownRisk: "No",
    riskDetails: "",
    personPresent: false,
    personPresentDetails: "",
  };
}
