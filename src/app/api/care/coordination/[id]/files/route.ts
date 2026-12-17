import { requireUser } from "@/server/auth";
import { attachToTask } from "@/server/coord";
import { handle, parseId, UserFacingError } from "@/server/http";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("admin", "therapist");
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new UserFacingError("Choose a file to attach.");
    return attachToTask(user, parseId((await params).id), file);
  });
}
