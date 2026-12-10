import { addPatientOnlySchema } from "@/lib/live/intake";
import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { addPatientOnly } from "@/server/intake";
import { canAny, mustCan } from "@/server/permissions";

/** Intake staff may record clinical and safety details; reception may not. */
const CLINICAL = ["referrals.process", "referrals.triage"] as const;

/** Adds a patient on their own. Booking a visit for them is the separate book route. */
export async function POST(request: Request) {
  return handle(async () => {
    const admin = await requireUser("admin");
    mustCan(admin, "schedule.manage");
    const input = await readJson(request, addPatientOnlySchema);
    return await addPatientOnly(admin, input, canAny(admin, CLINICAL));
  });
}
