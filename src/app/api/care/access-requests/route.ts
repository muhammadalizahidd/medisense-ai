import { cached, cacheKey } from "@/server/cache";
import { accessDecisionSchema } from "@/lib/live/family";
import { requireUser } from "@/server/auth";
import { accessRequests, decideAccess } from "@/server/family";
import { handle, readJson } from "@/server/http";
import { mustCan } from "@/server/permissions";

/** Staff verification queue: people asking to see a patient's record as a parent or representative. */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      const user = await requireUser("admin");
      mustCan(user, "patient-requests.process");
      return { requests: await accessRequests() };
    }),
  );
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    mustCan(user, "patient-requests.process");
    const body = await readJson(request, accessDecisionSchema);
    return decideAccess(user, body.id, body.decision, body.reason, body.scope);
  });
}
