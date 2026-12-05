import { runOperationsAudit } from "@/server/ask/audit-job";

/**
 * The daily operations audit, called by the Vercel schedule in vercel.json. Vercel sends the
 * project's CRON_SECRET as a bearer token; without it set, nothing runs.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "Not allowed" }, { status: 401 });
  const run = await runOperationsAudit("schedule", null);
  return Response.json({ ok: true, id: run.id, status: run.status, findings: run.counts.total });
}
