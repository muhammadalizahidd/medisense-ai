import { AuthError } from "@/server/auth-error";
import { requireUser } from "@/server/auth";
import { clinicalAudit } from "@/server/clinical-audit";
import { handle } from "@/server/http";
import { mayOpen } from "@/server/page-auth";

/** Who did what to a patient's record, newest first. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    if (!mayOpen(user, "/care/records")) throw new AuthError(403);
    const days = new URL(request.url).searchParams.get("days") === "30" ? 30 : 7;
    return { rows: await clinicalAudit(days) };
  });
}
