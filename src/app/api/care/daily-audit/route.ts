import { requireUser } from "@/server/auth";
import { canManageAuditRules } from "@/server/ask/audit-rules";
import {
  actOnFinding,
  dailySettings,
  findingTimeline,
  generateDailyReport,
  getDailyReport,
  listDailyReports,
  previewDailyReport,
  ownerChoices,
  retryNarrative,
  saveDailySettings,
  type FindingActionInput,
} from "@/server/ops-audit/daily-report";
import type { DailySettings } from "@/lib/ops-audit/daily";
import { handle, UserFacingError } from "@/server/http";

/**
 * The daily operations report. GET: one report (?report=id, latest by default) with the report
 * list, settings and owner choices; ?preview=1 builds today's report without saving it;
 * ?timeline=<finding key> gives that finding's history.
 */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    const params = new URL(request.url).searchParams;
    const key = params.get("timeline");
    if (key) return { timeline: await findingTimeline(user, key) };
    const [report, reports, settings, owners] = await Promise.all([
      params.get("preview") ? previewDailyReport(user) : getDailyReport(user, params.get("report")),
      listDailyReports(user),
      dailySettings(),
      ownerChoices(),
    ]);
    return { report, reports, settings, owners, canManage: canManageAuditRules(user) };
  });
}

type Body =
  | { action: "generate" }
  | { action: "retry-summary"; reportId: string }
  | { action: "finding"; reportId: string; key: string; input: FindingActionInput }
  | { action: "settings"; settings: Partial<DailySettings> };

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    const body = (await request.json().catch(() => null)) as Body | null;
    switch (body?.action) {
      case "generate":
        return { report: await generateDailyReport("manual", user) };
      case "retry-summary":
        return { narrative: await retryNarrative(user, String(body.reportId)) };
      case "finding":
        return {
          action: await actOnFinding(user, String(body.reportId), String(body.key), body.input),
        };
      case "settings":
        return { settings: await saveDailySettings(user, body.settings ?? {}) };
      default:
        throw new UserFacingError("Unknown action.");
    }
  });
}
