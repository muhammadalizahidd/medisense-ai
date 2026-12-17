import { clinicalContextSchema } from "@/lib/live/patient-summary";
import { requireUser } from "@/server/auth";
import { handle, parseId, readJson } from "@/server/http";
import { saveClinicalContext } from "@/server/therapist-profile";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const input = await readJson(request, clinicalContextSchema);
    await saveClinicalContext(user, parseId((await params).id), input);
    return { ok: true };
  });
}
