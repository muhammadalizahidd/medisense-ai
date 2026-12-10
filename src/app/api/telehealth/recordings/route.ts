import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { listRecordings } from "@/server/telehealth";

export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      const user = await requireUser("therapist", "admin");
      return { recordings: await listRecordings(user) };
    }),
  );
}
