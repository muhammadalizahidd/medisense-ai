import { allowAttempt, currentUser } from "@/server/auth";
import { handle, UserFacingError } from "@/server/http";
import { submitPatientReferral } from "@/server/patient-referral";
import { clientAddress } from "@/server/uploads";

/** A referral for a new patient, sent from the patient app or by anyone who knows them. */
export async function POST(request: Request) {
  return handle(async () => {
    if (!allowAttempt(`referral:${clientAddress(request)}`)) {
      throw new UserFacingError("Too many referrals from this connection. Try again in a minute.");
    }
    const body: unknown = await request.json().catch(() => {
      throw new UserFacingError("The request couldn't be read.");
    });
    const user = await currentUser();
    return submitPatientReferral(body, user?.role === "client" ? user : null);
  });
}
