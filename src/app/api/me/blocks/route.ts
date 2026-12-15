import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { addBlock, blockSchema } from "@/server/schedule-view";

/** The clinician sets time aside on their own schedule. */
export async function POST(request: Request) {
  return handle(async () =>
    addBlock(await requireUser("therapist"), await readJson(request, blockSchema)),
  );
}
