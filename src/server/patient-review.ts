import "server-only";
import type { ObjectId } from "mongodb";
import { clinicalReviewOpen } from "@/lib/live/intake";
import { clinicalReviewRules, clinicalReviewSchema } from "@/lib/live/referral-intake";
import type { z } from "zod";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { adminIds, audit, publish } from "./live";
import type { UserDoc } from "./models";
import { can } from "./permissions";

/*
 * The clinical review of a risk reported when a patient was added directly (no referral to carry
 * the clinical triage). Only a Clinical Lead records it, and only an "Accepted" decision with a
 * plan and a precaution opens the patient to booking and allotment. Other decisions keep the review
 * open and leave the reason on the record.
 */

export const patientReviewSchema = clinicalReviewSchema;
export type PatientReviewInput = z.infer<typeof patientReviewSchema>;

export async function recordPatientReview(
  admin: UserDoc,
  clientId: ObjectId,
  input: PatientReviewInput,
) {
  if (!can(admin, "referrals.triage")) {
    throw new UserFacingError("Only a Clinical Lead can make the clinical review decision.", 409);
  }
  const issues = clinicalReviewRules(input, true);
  if (issues.length) throw new UserFacingError(issues.map((i) => i.message).join(" "), 400);
  const { clients } = await collections();
  const client = await clients.findOne({ _id: clientId });
  if (!client) throw new UserFacingError("Patient not found.", 404);
  if (!clinicalReviewOpen(client) || !client.intake?.clinicalReview) {
    throw new UserFacingError("This patient has no clinical review waiting.", 409);
  }
  const now = new Date();
  const accepted = input.decision === "Accepted";
  const review = {
    ...client.intake.clinicalReview,
    state: accepted ? ("complete" as const) : ("pending" as const),
    decision: input.decision,
    notes: input.notes,
    riskAction: input.riskAction,
    precaution: input.precaution,
    byName: admin.name,
    at: now,
  };
  const set: Record<string, unknown> = { "intake.clinicalReview": review };
  if (accepted && input.precaution.trim()) {
    // The precaution is the callout every therapist sees before visiting.
    set.precautions = [client.precautions, input.precaution.trim()].filter(Boolean).join(". ");
  }
  await clients.updateOne({ _id: clientId }, { $set: set });
  await audit(
    admin,
    `Clinical review of the reported risk: ${input.decision}${accepted ? "; patient open to booking and allotment" : "; still waiting"}`,
    clientId,
  );
  await publish(await adminIds(), "care", { clientId: clientId.toHexString() });
  return { state: review.state, decision: input.decision };
}
