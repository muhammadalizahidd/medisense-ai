import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { myTherapistDetail } from "@/server/therapists";

/** Read only: a change of hours goes to HR from My profile, Availability. */
export async function GET() {
  return handle(async () => {
    const t = await myTherapistDetail(await requireUser("therapist"));
    return { weekly: t.weekly, timeOff: t.timeOff, availability: t.availability };
  });
}
