import { z } from "zod";
import type { ConsentState, ContactState } from "./participant";

/** What a treating therapist sees of the participant record. Never any funding detail. */
export type PatientSummaryDto = {
  completeness: { percent: number; missing: string[] };
  contacts: {
    id: string;
    name: string;
    role: string;
    relationship: string;
    phone: string;
    responsibilities: string[];
    state: ContactState;
    authorityExpires: string;
  }[];
  consents: {
    key: string;
    label: string;
    state: ConsentState;
    respondent: string;
    at: string | null;
  }[];
  details: {
    preferredName: string;
    pronouns: string;
    street: string;
    suburb: string;
    postcode: string;
    language: string;
    interpreter: boolean;
    accessibility: string[];
    accessibilityNotes: string;
    contactMode: string;
    contactTime: string;
  };
  clinical: {
    diagnosis: string;
    medicines: string;
    allergies: string;
    risksReviewed: { byName: string; at: string } | null;
    updated: { byName: string; at: string } | null;
  };
  /** The viewer's own open tasks about this patient. */
  tasks: { id: string; title: string; dueAt: string | null; overdue: boolean }[];
  /** Unanswered requests from the family on the viewer's visits. */
  changeRequests: {
    appointmentId: string;
    start: string;
    by: string;
    reason: string;
    setting: string;
  }[];
  /** Visits that were moved after the family asked. */
  moved: string[];
  referrals: { id: string; reference: string; status: string; createdAt: string; from: string }[];
};

export const clinicalContextSchema = z.object({
  risks: z.string().trim().max(1500),
  diagnosis: z.string().trim().max(500),
  medicines: z.string().trim().max(500),
  allergies: z.string().trim().max(500),
  risksReviewed: z.boolean(),
});
export type ClinicalContextInput = z.infer<typeof clinicalContextSchema>;

export const adminRequestSchema = z.object({
  kind: z.enum(["details", "review"]),
  note: z.string().trim().min(5, "Say what you need").max(1000),
});
export type AdminRequestInput = z.infer<typeof adminRequestSchema>;
