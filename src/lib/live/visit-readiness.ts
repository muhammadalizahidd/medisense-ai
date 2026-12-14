import type { VisitStatus } from "./types";
import type { ConsentReadiness, LocationReadiness } from "./workspace";

export type VisitReadiness = {
  label:
    | "Cancel request"
    | "Change requested"
    | "Address to check"
    | "Consent to confirm"
    | "Awaiting confirmation"
    | "Ready";
  tone: "over" | "watch" | "healthy";
};

type Input = {
  status: VisitStatus;
  /** The unanswered request from the patient, if there is one. */
  changeRequest: string | null;
  readiness: LocationReadiness;
  consent: ConsentReadiness;
  confirmedByPatient: string | null;
};

/** One tag per upcoming visit: the first thing that needs doing, decided by rule. */
export function readinessOf(visit: Input): VisitReadiness | null {
  if (visit.status !== "booked" && visit.status !== "tentative") return null;
  if (visit.changeRequest !== null) {
    return /cancel/i.test(visit.changeRequest)
      ? { label: "Cancel request", tone: "over" }
      : { label: "Change requested", tone: "over" };
  }
  if (visit.readiness === "Address Unconfirmed") return { label: "Address to check", tone: "over" };
  if (visit.consent === "Outstanding" || visit.consent === "Needs Review") {
    return { label: "Consent to confirm", tone: "watch" };
  }
  if (!visit.confirmedByPatient) return { label: "Awaiting confirmation", tone: "watch" };
  return { label: "Ready", tone: "healthy" };
}
