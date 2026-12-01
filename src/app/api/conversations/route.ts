import { requireUser } from "@/server/auth";
import { cached, cacheKey } from "@/server/cache";
import { listConversations } from "@/server/chat";
import { scopeAllows } from "@/server/family";
import { handle } from "@/server/http";

export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => ({
      conversations: await (async () => {
        const user = await requireUser("therapist", "client", "admin");
        // A linked person without Messages sees no conversations for that patient.
        return user.role === "client" && !scopeAllows(user, "Messages")
          ? []
          : listConversations(user);
      })(),
    })),
  );
}
