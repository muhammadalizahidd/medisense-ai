import { z } from "zod";
import { keepIntakeFiles } from "@/server/admin-flow";
import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { emailSchema } from "@/server/referral-inbox";

const schema = z.object({
  key: z.string().regex(/^[\w-]{6,80}$/),
  files: emailSchema.shape.files,
});

/** Keeps files added in the intake form, before the person is saved. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    const { key, files } = await readJson(request, schema);
    return keepIntakeFiles(user, key, files);
  });
}
