import { addPatientSchema } from "@/lib/live/intake";
import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { bookOwnPatient, ownBookingOptions } from "@/server/therapist-book";

/** Your own free times, from today, and the clinic's intake settings. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const minutes = Number(new URL(request.url).searchParams.get("minutes") ?? "60");
    if (!Number.isInteger(minutes) || minutes < 15 || minutes > 240) {
      throw new Error("Check the visit length.");
    }
    return await ownBookingOptions(user, minutes);
  });
}

/** Books a visit with you for one of your own patients. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("therapist");
    return await bookOwnPatient(user, await readJson(request, addPatientSchema));
  });
}
