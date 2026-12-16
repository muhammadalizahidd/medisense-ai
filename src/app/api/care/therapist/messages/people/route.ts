import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { people, startThread, startThreadSchema } from "@/server/therapist-messages";

export async function GET() {
  return handle(async () => {
    const user = await requireUser("therapist");
    return { people: await people(user) };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("therapist");
    return startThread(user, (await readJson(request, startThreadSchema)).key);
  });
}
