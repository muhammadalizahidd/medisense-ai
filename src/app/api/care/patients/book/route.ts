import { addPatientSchema } from "@/lib/live/intake";
import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { addPatientAndBook, bookingOptions } from "@/server/intake";
import { canAny, mustCan } from "@/server/permissions";

/** Intake staff may record clinical and safety details while booking; reception may not. */
const CLINICAL = ["referrals.process", "referrals.triage"] as const;

/** Clinicians with free times that fit the visit length, and the clinic's intake settings. */
export async function GET(request: Request) {
  return handle(async () => {
    const admin = await requireUser("admin");
    mustCan(admin, "schedule.manage");
    const url = new URL(request.url);
    const minutes = Number(url.searchParams.get("minutes") ?? "60");
    if (!Number.isInteger(minutes) || minutes < 15 || minutes > 240) {
      throw new Error("Check the visit length.");
    }
    // From a Calendar click: that clinician's free times from the moment clicked.
    const therapistId = url.searchParams.get("therapistId") ?? "";
    const at = new Date(url.searchParams.get("after") ?? "");
    const around =
      /^[a-f0-9]{24}$/.test(therapistId) && !Number.isNaN(at.getTime())
        ? { therapistId, at }
        : null;
    return await bookingOptions(admin, minutes, canAny(admin, CLINICAL), around);
  });
}

/** Adds the patient (or reuses one) and books the visit as one operation. */
export async function POST(request: Request) {
  return handle(async () => {
    const admin = await requireUser("admin");
    mustCan(admin, "schedule.manage");
    const input = await readJson(request, addPatientSchema);
    return await addPatientAndBook(admin, input, canAny(admin, CLINICAL));
  });
}
