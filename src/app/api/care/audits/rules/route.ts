import type { AuditRuleInput } from "@/lib/ask/audit-rules";
import { requireUser } from "@/server/auth";
import {
  auditRulesOverview,
  draftAuditRule,
  removeAuditRule,
  restoreAuditRule,
  saveAuditRule,
  setAuditRuleEnabled,
} from "@/server/ask/audit-rules";
import { handle, UserFacingError } from "@/server/http";

/** The operations audit rules, the templates they're built from and the policies they can cite. */
export async function GET() {
  return handle(async () => auditRulesOverview(await requireUser("admin")));
}

type Body =
  | { action: "save"; rule: AuditRuleInput }
  | { action: "toggle"; id: string; enabled: boolean }
  | { action: "remove"; id: string }
  | { action: "restore"; id: string }
  | { action: "draft"; text: string };

/** Changes a rule, or drafts one from a sentence (nothing is saved until a person confirms). */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    const body = (await request.json().catch(() => null)) as Body | null;
    switch (body?.action) {
      case "save":
        return saveAuditRule(user, body.rule);
      case "toggle":
        await setAuditRuleEnabled(user, String(body.id), Boolean(body.enabled));
        return { ok: true };
      case "remove":
        await removeAuditRule(user, String(body.id));
        return { ok: true };
      case "restore":
        await restoreAuditRule(user, String(body.id));
        return { ok: true };
      case "draft":
        return { draft: await draftAuditRule(user, String(body.text ?? "")) };
      default:
        throw new UserFacingError("Unknown action.");
    }
  });
}
