import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { pendingIntakeList } from "@/server/intake";
import { mustCanAny } from "@/server/permissions";

/** Patients with intake still to finish, the soonest visit first. */
export async function GET() {
  return handle(async () => {
    mustCanAny(await requireUser("admin"), ["referrals.process", "schedule.manage"]);
    return { patients: await pendingIntakeList() };
  });
}
