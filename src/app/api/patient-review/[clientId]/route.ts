import { reviewActionSchema } from "@/lib/ask/patient-review";
import { requireUser } from "@/server/auth";
import { reviewAction, reviewOverview } from "@/server/ask/patient-review";
import { handle, parseId, readJson } from "@/server/http";

type Params = { params: Promise<{ clientId: string }> };

/** Patient AI Review: the evidence packet and every version for one service. */
export async function GET(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser();
    const need = new URL(request.url).searchParams.get("need");
    return reviewOverview(user, parseId((await params).clientId), need);
  });
}

export async function POST(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser();
    const action = await readJson(request, reviewActionSchema);
    return reviewAction(user, parseId((await params).clientId), action);
  });
}
