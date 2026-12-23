import { z } from "zod";
import { openFromSchedule } from "@/server/admin-flow";
import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";

/** Makes the record of a visit that was only in the Calendar, so it can be opened and started. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const { visitId } = await readJson(request, z.object({ visitId: z.string().min(1).max(80) }));
    return openFromSchedule(user, visitId);
  });
}
