import { requireUser } from "@/server/auth";
import { handle, parseId, readJson } from "@/server/http";
import { mustCan } from "@/server/permissions";
import { patientReviewSchema, recordPatientReview } from "@/server/patient-review";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireUser("admin");
    mustCan(admin, "referrals.triage");
    const input = await readJson(request, patientReviewSchema);
    return recordPatientReview(admin, parseId((await params).id), input);
  });
}
