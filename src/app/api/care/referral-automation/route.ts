import { cached, cacheKey } from "@/server/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import {
  applyAutomation,
  automationConfigSchema,
  automationRuns,
  previewAutomation,
  reviewException,
  saveAutomationConfig,
} from "@/server/ask/referral-automation";
import { handle, readJson } from "@/server/http";

/** Referral automation: the live preview with its exceptions, and the saved runs. */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      const user = await requireUser("admin");
      const [preview, runs] = await Promise.all([previewAutomation(user), automationRuns(user)]);
      return { preview, runs };
    }),
  );
}

const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("preview"), config: automationConfigSchema }),
  z.object({ type: z.literal("save"), config: automationConfigSchema }),
  z.object({
    type: z.literal("apply"),
    keys: z.array(z.string().max(100)).min(1, "Choose at least one service.").max(200),
  }),
  z.object({
    type: z.literal("review"),
    key: z.string().max(100),
    note: z.string().trim().max(300),
  }),
]);

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    const a = await readJson(request, action);
    if (a.type === "preview") return { preview: await previewAutomation(user, a.config) };
    if (a.type === "save") return saveAutomationConfig(user, a.config);
    if (a.type === "apply") return { run: await applyAutomation(user, a.keys) };
    return reviewException(user, a.key, a.note);
  });
}
