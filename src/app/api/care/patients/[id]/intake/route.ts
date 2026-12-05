import { completeIntakeSchema } from "@/lib/live/intake";
import { requireUser } from "@/server/auth";
import { handle, parseId, readJson } from "@/server/http";
import { completeIntake } from "@/server/intake";
import { canAny, mustCanAny } from "@/server/permissions";

/** Intake finishes what the booking left: sections, not-applicable reasons, date of birth. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireUser("admin");
    mustCanAny(admin, ["referrals.process", "schedule.manage"]);
    const input = await readJson(request, completeIntakeSchema);
    return await completeIntake(
      admin,
      parseId((await params).id),
      input,
      canAny(admin, ["referrals.process", "referrals.triage"]),
    );
  });
}
