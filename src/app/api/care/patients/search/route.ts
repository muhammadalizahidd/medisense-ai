import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { searchPatients } from "@/server/intake";
import { mustCanAny } from "@/server/permissions";

/** Patients by name, MRN, phone or date of birth, for finding someone before adding them. */
export async function GET(request: Request) {
  return handle(async () => {
    mustCanAny(await requireUser("admin"), ["schedule.manage", "referrals.process"]);
    const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
    return await searchPatients(q);
  });
}
