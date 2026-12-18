import { requireUser } from "@/server/auth";
import { handle, parseId } from "@/server/http";
import { planBookingPreview } from "@/server/tplan";

type Params = { params: Promise<{ id: string }> };

/**
 * What booking the plan's sessions would do, before anything is booked: the start dates the
 * chosen weekday offers and where each session would go, with reasons and free alternatives.
 */
export async function GET(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("admin", "therapist");
    const id = parseId((await params).id);
    const q = new URL(request.url).searchParams;
    const day = Number(q.get("day"));
    const time = q.get("time") ?? "";
    const start = q.get("start") ?? "";
    return {
      preview: await planBookingPreview(user, id, {
        day: q.has("day") && Number.isInteger(day) && day >= 0 && day <= 6 ? day : null,
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "",
        start: /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : "",
      }),
    };
  });
}
