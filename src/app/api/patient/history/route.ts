import { requireUser } from "@/server/auth";
import { scopeHistory } from "@/server/family";
import { handle } from "@/server/http";
import { portalHistory } from "@/server/portal";
import { ensurePortalSeed } from "@/server/portal-seed";

/** Earlier and current therapies of the patient being looked at. Read only. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser("client");
    await ensurePortalSeed();
    return scopeHistory(user, await portalHistory(user));
  });
}
