import { cached, cacheKey } from "@/server/cache";
import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { operationalReport } from "@/server/ops-audit/operational-report";

/** The operational report for ?from=YYYY-MM-DD&to=YYYY-MM-DD (Brisbane days), compared with the days before. */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      const user = await requireUser("admin");
      const params = new URL(request.url).searchParams;
      return {
        report: await operationalReport(
          user,
          params.get("from") ?? "",
          params.get("to") ?? "",
          params.get("cfrom") ?? "",
          params.get("cto") ?? "",
        ),
      };
    }),
  );
}
