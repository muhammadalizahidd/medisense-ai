import { mustDecideInInbox } from "@/server/admin-flow";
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
    const id = parseId((await params).id);
    await mustDecideInInbox(id.toHexString());
    return acceptFromIntake(admin, id, input);
  });
}
