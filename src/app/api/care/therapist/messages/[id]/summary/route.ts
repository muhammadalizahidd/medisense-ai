import { requireUser } from "@/server/auth";
import { handle, parseId } from "@/server/http";
import { summarise } from "@/server/therapist-messages";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("therapist");
    return summarise(user, parseId((await params).id));
  });
}
