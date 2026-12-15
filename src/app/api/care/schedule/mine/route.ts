import { requireUser } from "@/server/auth";
import { cached, cacheKey } from "@/server/cache";
import { handle, readJson } from "@/server/http";
import { myScheduleRange } from "@/server/schedule-view";
import { clinicianChange, clinicianChangeSchema, mySchedule } from "@/server/scheduling";

/** The signed-in clinician's agenda; `ahead` and `back` are how many days forward (up to 180) and back (up to 365) to include. */
export async function GET(request: Request) {
  return handle(() =>
    cached(cacheKey(request), 60_000, async () => {
      const q = new URL(request.url).searchParams;
      // A date range returns the whole schedule view; `ahead` and `back` keep older callers working.
      const from = q.get("from");
      const to = q.get("to");
      if (from && to) return myScheduleRange(await requireUser("therapist"), from, to);
      const ahead = Number(q.get("ahead") ?? 15);
      const back = Number(q.get("back") ?? 7);
      return mySchedule(
        await requireUser("therapist"),
        Number.isFinite(ahead) ? ahead : 15,
        Number.isFinite(back) ? back : 7,
      );
    }),
  );
}

/** The clinician asks scheduling to change one of their visits. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("therapist");
    await clinicianChange(user, await readJson(request, clinicianChangeSchema));
    return { ok: true };
  });
}
