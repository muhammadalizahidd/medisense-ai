import { cached, cacheKey } from "@/server/cache";
import { policyActionSchema } from "@/lib/ask/policies";
import { requireUser } from "@/server/auth";
import { policyAction, policyLibrary } from "@/server/ask/policies";
import { handle, readJson } from "@/server/http";

/** The policy library: every version this person may see, and the changes they may make. */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => policyLibrary(await requireUser("admin"))),
  );
}

export async function POST(request: Request) {
  return handle(async () =>
    policyAction(await requireUser("admin"), await readJson(request, policyActionSchema)),
  );
}
