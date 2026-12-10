import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { handle, parseId } from "@/server/http";
import { therapistHub } from "@/server/therapist-reports";

type Params = { params: Promise<{ id: string }> };

/** One therapist's reports, for an admin who may view therapist reports (or the therapist themself). */
export async function GET(request: Request, { params }: Params) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () =>
      therapistHub(await requireUser("admin", "therapist"), parseId((await params).id)),
    ),
  );
}
