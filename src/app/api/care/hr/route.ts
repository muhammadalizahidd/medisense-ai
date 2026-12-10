import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { credentialAlerts } from "@/server/hr";

export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => credentialAlerts(await requireUser("admin"))),
  );
}
