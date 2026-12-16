import { requireUser } from "@/server/auth";
import { clinicalTeam } from "@/server/clinical-team";
import { handle } from "@/server/http";

/** Other therapists' work on this therapist's patients, view only. */
export async function GET() {
  return handle(async () => clinicalTeam(await requireUser("therapist")));
}
