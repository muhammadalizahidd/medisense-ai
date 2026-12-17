import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { handle, parseId } from "@/server/http";
import { therapistSummary } from "@/server/therapist-profile";

/** What the treating therapist sees beside the record. Read only, no funding detail. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      const user = await requireUser("therapist");
      return { summary: await therapistSummary(user, parseId((await params).id)) };
    }),
  );
}
