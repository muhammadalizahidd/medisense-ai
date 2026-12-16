import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { ensureMessagesSeed } from "@/server/messages-seed";
import { inbox } from "@/server/therapist-messages";

/** The therapist's conversations, with who each person is and whether they're waiting. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser("therapist");
    await ensureMessagesSeed(user);
    return { threads: await inbox(user) };
  });
}
