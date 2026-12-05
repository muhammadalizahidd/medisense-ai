import { z } from "zod";
import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { checkDuplicates } from "@/server/intake";
import { mustCanAny } from "@/server/permissions";

const probeSchema = z.object({
  firstName: z.string().trim().max(60),
  lastName: z.string().trim().max(60),
  dateOfBirth: z.string().trim().max(10),
  email: z.string().trim().max(200),
  phone: z.string().trim().max(30),
});

/** Patients who might be the person typed in. Staff decide; nothing is merged. */
export async function POST(request: Request) {
  return handle(async () => {
    mustCanAny(await requireUser("admin"), ["schedule.manage", "referrals.process"]);
    const probe = await readJson(request, probeSchema);
    return (await checkDuplicates(probe)).map(({ id, name, why }) => ({ id, name, why }));
  });
}
