import { leadOf, therapistOf } from "./derive";
import type { FlowState, Referral } from "./types";

export const JOURNEY = ["Received", "Checked", "Approved", "Matched"] as const;

export type Journey = {
  /** The step being worked on; one past the last when everything is done. */
  at: number;
  /** The person was turned down, so the later steps won't happen. */
  stopped?: boolean;
  /** One line: what happens next, and who does it. */
  next: string;
};

/** Where one person is between first contact and having a therapist. */
export function journeyOf(state: FlowState, r: Referral): Journey {
  const therapist = therapistOf(state, r.offer?.therapistId)?.name ?? "the therapist";
  if (r.stage === "declined")
    return { at: 2, stopped: true, next: "Declined. Nothing more to do unless they ask again." };
  if (r.stage === "waitlisted")
    return { at: 2, next: "On the waitlist. Approve them when there is a place." };
  if (r.stage === "ready") return { at: 3, next: `Find ${r.first} a therapist.` };
  if (r.stage === "matched")
    return r.offer?.status === "waiting" || r.offer?.status === "suggested"
      ? { at: 3, next: `Waiting for ${therapist} to answer the offer.` }
      : { at: 4, next: `${therapist === "the therapist" ? "A therapist" : therapist} said yes.` };
  if (r.pills.some((p) => p.label === "Possible duplicate"))
    return { at: 1, next: "Say whether this is someone we already know." };
  if ((r.behaviours || r.risk) && !r.clinicalCheck)
    return { at: 1, next: `${leadOf(state)} checks the reported risk first.` };
  if (r.stage === "needs-info") return { at: 1, next: "Waiting for an answer to our question." };
  return { at: 1, next: `Check the details, then approve ${r.first} or decide otherwise.` };
}
