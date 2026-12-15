import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { decideRequest, requestDecisionSchema } from "@/server/schedule-view";

/** The clinician accepts or declines a patient's request to change a visit, or passes it on. */
export async function POST(request: Request) {
  return handle(async () => {
    await decideRequest(
      await requireUser("therapist"),
      await readJson(request, requestDecisionSchema),
    );
    return { ok: true };
  });
}
