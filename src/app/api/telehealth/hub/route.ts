import { requireUser } from "@/server/auth";
import { handle } from "@/server/http";
import { teleHub } from "@/server/telehealth-hub";
import { ensureTelehealthSeed } from "@/server/telehealth-seed";

export async function GET() {
  return handle(async () => {
    const user = await requireUser("therapist");
    await ensureTelehealthSeed(user);
    return teleHub(user);
  });
}
