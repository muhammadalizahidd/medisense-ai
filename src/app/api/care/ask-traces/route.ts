import { requireUser } from "@/server/auth";
import { recentTraces } from "@/server/ask/trace";
import { handle } from "@/server/http";
import { canAny } from "@/server/permissions";
import { UserFacingError } from "@/server/http";

/** Ask Medisense tool traces for AI oversight: tool, outcome, access and timing, no free text. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser("admin");
    if (!canAny(user, ["records.view.clinical", "records.view.intake"]))
      throw new UserFacingError("You don't have access to AI oversight.", 400);
    const rows = await recentTraces(200);
    const by = (k: "outcome" | "tool") =>
      rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r[k]]: (m[r[k]] ?? 0) + 1 }), {});
    return { rows, outcomes: by("outcome"), tools: by("tool") };
  });
}
