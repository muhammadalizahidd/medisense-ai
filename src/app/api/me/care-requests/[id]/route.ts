import { z } from "zod";
import { requireUser } from "@/server/auth";
import { changeCareRequest } from "@/server/care-requests";
import { handle, readJson } from "@/server/http";

const schema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("answer"),
    text: z.string().trim().min(1, "Write an answer").max(3000),
  }),
  z.object({ type: z.literal("withdraw") }),
]);

/** Answer what Medisense asked about a request, or take the request back. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("client");
    const change = await readJson(request, schema);
    return changeCareRequest(user, (await params).id, change);
  });
}
