import type { Frequency } from "./catalogue";

/**
 * Whether the clinician has to say yes before a booking is confirmed.
 *
 * - "case": a new patient, or a service with no clinician yet. Accepting also takes the patient on.
 * - "visit": an extra visit for a service the clinician already has, or a visit with a clinician
 *   who is not the service's own. Accepting confirms that visit only.
 * - null: confirmed straight away. That is a clinician booking their own patient, or a follow-up
 *   inside a routine (weekly, fortnightly or monthly) the clinician already agreed to.
 */
export type AcceptanceKind = "case" | "visit";

export const routineFrequencies: readonly Frequency[] = ["Weekly", "Fortnightly", "Monthly"];

export function acceptanceKind(input: {
  /** The clinician is booking the visit themselves. */
  bySelf: boolean;
  /** The patient's open service for this discipline, if they have one. */
  need: { therapistId: string | null; frequency: Frequency } | null;
  therapistId: string;
  visitPurpose: string;
}): AcceptanceKind | null {
  if (input.bySelf) return null;
  const { need } = input;
  if (!need || !need.therapistId) return "case";
  if (need.therapistId !== input.therapistId) return "visit";
  const routine = routineFrequencies.includes(need.frequency) && input.visitPurpose === "follow-up";
  return routine ? null : "visit";
}
