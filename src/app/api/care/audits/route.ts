import { requireUser } from "@/server/auth";
import {
  auditOverview,
  canReadAudits,
  runOperationsAudit,
  summariseAuditRun,
} from "@/server/ask/audit-job";
import { handle, UserFacingError } from "@/server/http";

/** The operations audit: the chosen run (latest by default) and the run history. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    return auditOverview(user, new URL(request.url).searchParams.get("run"));
  });
}

/**
 * Run now: the same checks the daily schedule runs. With `{ action: "summarise", runId }`, writes
 * the AI summary for a run that has none.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    if (!canReadAudits(user))
      throw new UserFacingError("You don't have access to the operations audit.", 400);
    const body = (await request.json().catch(() => ({}))) as { action?: unknown; runId?: unknown };
    if (body.action === "summarise")
      return { summary: await summariseAuditRun(user, String(body.runId ?? "")) };
    return { run: await runOperationsAudit("manual", user) };
  });
}
