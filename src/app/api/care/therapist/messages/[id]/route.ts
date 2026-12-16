import { requireUser } from "@/server/auth";
import { handle, parseId } from "@/server/http";
import { threadContext } from "@/server/therapist-messages";

/** The patient panel beside one conversation. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("therapist");
    return threadContext(user, parseId((await params).id));
  });
}
