import { requireUser } from "@/server/auth";
import { handle, parseId, UserFacingError } from "@/server/http";
import { uploadPatientDocument } from "@/server/therapist-profile";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new UserFacingError("Choose a file to upload.");
    await uploadPatientDocument(user, parseId((await params).id), file);
    return { ok: true };
  });
}
