import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { therapistEarningsReport } from "@/server/pay";
import { readFilter } from "./filter";

/** Billing reports: each therapist's visits, billed amount, pay and margin. Finance only. */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () =>
      therapistEarningsReport(await requireUser("admin"), readFilter(request)),
    ),
  );
}
