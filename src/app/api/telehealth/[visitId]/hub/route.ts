import { requireUser } from "@/server/auth";
import { handle, parseId, readJson } from "@/server/http";
import { callDetail, hubAction, hubSchema } from "@/server/telehealth-hub";

type Params = { params: Promise<{ visitId: string }> };

export async function GET(_: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("therapist");
    return callDetail(user, parseId((await params).visitId));
  });
}

export async function POST(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const id = parseId((await params).visitId);
    await hubAction(user, id, await readJson(request, hubSchema));
    return callDetail(user, id);
  });
}
