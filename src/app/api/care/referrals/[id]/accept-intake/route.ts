import { requireUser } from "@/server/auth";
import { mustCan } from "@/server/permissions";
import { handle, parseId, readJson } from "@/server/http";
import { acceptIntakeSchema } from "@/lib/live/referral-intake";
import { acceptFromIntake } from "@/server/referral-accept";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  return handle(async () => {
    const admin = await requireUser("admin");
    mustCan(admin, "referrals.process");
    const input = await readJson(request, acceptIntakeSchema);
    return acceptFromIntake(admin, parseId((await params).id), input);
  });
}
