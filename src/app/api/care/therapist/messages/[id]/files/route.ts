import { requireUser } from "@/server/auth";
import { handle, parseId, UserFacingError } from "@/server/http";
import { sendFile } from "@/server/therapist-messages";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new UserFacingError("Choose a file to send.");
    const body = form?.get("body");
    return {
      message: await sendFile(
        user,
        parseId((await params).id),
        file,
        typeof body === "string" ? body : "",
      ),
    };
  });
}
