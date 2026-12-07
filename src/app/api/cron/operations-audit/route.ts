import { reportDue } from "@/lib/ops-audit/daily";
import { BRISBANE_OFFSET_MINUTES } from "@/lib/live/time";
import { dailySettings, generateDailyReport } from "@/server/ops-audit/daily-report";

/**
 * The daily operations report. Vercel calls this every hour (vercel.json); it makes yesterday's
 * report once the hour chosen in Report settings has come, Brisbane time, and later calls that day
 * return the same report. Vercel sends the project's CRON_SECRET as a bearer token; without it
 * set, nothing runs.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "Not allowed" }, { status: 401 });
  const settings = await dailySettings();
  const hour = new Date(Date.now() + BRISBANE_OFFSET_MINUTES * 60_000).getUTCHours();
  if (!reportDue(settings.runTime, hour))
    return Response.json({ ok: true, waiting: `Runs at ${settings.runTime} Brisbane time` });
  const report = await generateDailyReport("schedule", null);
  return Response.json({ ok: true, id: report.id, day: report.day, open: report.counts.open });
}
