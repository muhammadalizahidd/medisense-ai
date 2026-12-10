import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { therapistChoices } from "@/server/therapist-reports";

/** The therapists whose reports an admin may open. */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => ({
      therapists: await therapistChoices(await requireUser("admin")),
    })),
  );
}
