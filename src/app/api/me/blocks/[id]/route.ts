import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { removeBlock } from "@/server/schedule-view";

/** Takes one piece of blocked time back off the clinician's schedule. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await removeBlock(await requireUser("therapist"), (await params).id);
    return { ok: true };
  });
}
