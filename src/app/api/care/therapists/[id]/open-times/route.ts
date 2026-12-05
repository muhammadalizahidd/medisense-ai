import { requireUser } from "@/server/auth";
import { handle, parseId } from "@/server/http";
import { openTimesFor } from "@/server/open-times";

/** Every open first-visit time for one clinician, for the "show all dates" calendar. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("admin");
    const days = Number(new URL(request.url).searchParams.get("days") ?? 90);
    return { slots: await openTimesFor(user, parseId((await params).id), days) };
  });
}
