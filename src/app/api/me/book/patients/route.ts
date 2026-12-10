import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { searchOwnPatients } from "@/server/therapist-book";

/** Your own patients by name, MRN, phone or date of birth. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
    return await searchOwnPatients(user, q);
  });
}
