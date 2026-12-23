import { z } from "zod";
import { requireUser } from "@/server/auth";
import { actOnFlow, keepVisitsInStep, loadFlow, menuCounts, viewFor } from "@/server/admin-flow";
import { handle, readJson } from "@/server/http";

/**
 * The admin workflow: referrals, bookings, change requests and the queues, for every role.
 * `?counts=1` gives an admin the menu badges only; `?since=<rev>` answers `unchanged` when the
 * caller already has the latest state, so polling doesn't resend it.
 */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin", "therapist", "client");
    const params = new URL(request.url).searchParams;
    const state = await loadFlow();
    keepVisitsInStep();
    if (params.get("counts")) {
      return { counts: user.role === "admin" ? menuCounts(state, user) : {} };
    }
    const since = params.get("since");
    if (since !== null && Number(since) === (state.rev ?? 0)) {
      return { unchanged: true, rev: state.rev ?? 0 };
    }
    return viewFor(user, state);
  });
}

const actionSchema = z.object({ type: z.string().min(1) }).catchall(z.unknown());

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin", "therapist", "client");
    const action = await readJson(request, actionSchema);
    return actOnFlow(user, action);
  });
}
