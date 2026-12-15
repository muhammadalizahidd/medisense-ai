import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { myPatients } from "@/server/my-patients";

export async function GET() {
  return handle(async () => myPatients(await requireUser("therapist")));
}
