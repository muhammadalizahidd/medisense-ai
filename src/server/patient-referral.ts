import "server-only";
import {
  patientReferralErrors,
  patientReferralSchema,
  referralFromPatientRequest,
} from "@/lib/live/patient-referral";
import { brisbaneDay } from "@/lib/live/time";
import { UserFacingError } from "./http";
import type { UserDoc } from "./models";
import { submitReferral } from "./referrals";

/** A referral from the patient app: linked to the person making it, then reviewed by admin. */
export async function submitPatientReferral(raw: unknown, referrer: UserDoc | null) {
  const request = patientReferralSchema.parse(raw);
  const now = new Date();
  const problems = Object.values(
    patientReferralErrors(request, brisbaneDay(now).toISOString().slice(0, 10), now),
  );
  if (problems[0]) throw new UserFacingError(problems[0]);
  return submitReferral(referralFromPatientRequest(request), [], null, null, referrer);
}
