import { requireUser } from "@/server/auth";
import { handle, parseId } from "@/server/http";
import { planSessions } from "@/server/plan-sessions";
import { planDetail } from "@/server/tplan";

type Params = { params: Promise<{ id: string }> };

/** The sessions booked from one plan, for people who may see the plan's clinical detail. */
export async function GET(_: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("admin", "therapist");
    const id = parseId((await params).id);
    const plan = await planDetail(user, id);
    if (plan.view !== "clinical") return { sessions: [] };
    return { sessions: await planSessions(id) };
  });
}
