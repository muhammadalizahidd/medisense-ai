import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { myTasks } from "@/server/operations-hub";

/** A therapist's assigned operational tasks (section 2: view and complete their own). */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => myTasks(await requireUser("therapist", "admin"))),
  );
}
