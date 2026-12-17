import { adminRequestSchema } from "@/lib/live/patient-summary";
import { requireUser } from "@/server/auth";
import { handle, parseId, readJson } from "@/server/http";
import { askAdmin } from "@/server/therapist-profile";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const input = await readJson(request, adminRequestSchema);
    await askAdmin(user, parseId((await params).id), input);
    return { ok: true };
  });
}
