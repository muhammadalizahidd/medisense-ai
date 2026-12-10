import { requireUser } from "@/server/auth";
import { demoEnabled } from "@/server/demo-accounts";
import { unusedTestPatients } from "@/server/duplicates";
import { handle } from "@/server/http";
import { mustCanAny } from "@/server/permissions";

/** Which of the twenty test patients have not been added yet. Empty when test accounts are hidden. */
export async function GET() {
  return handle(async () => {
    mustCanAny(await requireUser("admin"), ["schedule.manage", "referrals.process"]);
    return { ids: demoEnabled() ? await unusedTestPatients() : [] };
  });
}
