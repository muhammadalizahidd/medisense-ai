import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { ownOpenTimes } from "@/server/open-times";

/** Every open time for you, from today, for the "show all dates" calendar. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const days = Number(new URL(request.url).searchParams.get("days") ?? 90);
    return { slots: await ownOpenTimes(user, days) };
  });
}
