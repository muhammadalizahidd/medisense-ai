import type { ConsentState, ContactState } from "./participant";

/** What a treating therapist sees of the participant record: who to contact and what was agreed. */
export type PatientSummaryDto = {
  completeness: { percent: number; missing: string[] };
  contacts: {
    id: string;
    name: string;
    role: string;
    responsibilities: string[];
    state: ContactState;
  }[];
  consents: { key: string; label: string; state: ConsentState }[];
};
