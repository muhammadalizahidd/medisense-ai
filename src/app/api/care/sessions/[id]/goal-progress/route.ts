import { z } from "zod";
import { requireUser } from "@/server/auth";
import { handle, parseId, readJson } from "@/server/http";
import { aiGoalProgress } from "@/server/sessions";

type Params = { params: Promise<{ id: string }> };

const body = z.object({ text: z.string().trim().max(6000).default("") });

/** AI suggestions, from the session note, for how far each plan goal moved. Saves nothing. */
export async function POST(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("admin", "therapist");
    const { text } = await readJson(request, body);
    return aiGoalProgress(user, parseId((await params).id), text);
  });
}
