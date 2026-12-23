import { z } from "zod";
import { addEmail, readEmailAgain } from "@/server/admin-flow";
import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { emailSchema } from "@/server/referral-inbox";

export const maxDuration = 60;

/** Adds an email or fax by hand, with its attachments, to be checked like any other. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    return addEmail(user, await readJson(request, emailSchema.omit({ messageId: true })));
  });
}

/** Asks AI to read a waiting email again. */
export async function PUT(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    const { id } = await readJson(request, z.object({ id: z.string().min(1).max(100) }));
    return readEmailAgain(user, id);
  });
}
