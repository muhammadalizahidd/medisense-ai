import { closeOffSchema } from "@/lib/live/close-off";
import { requireUser } from "@/server/auth";
import { closeOff, closeOffDetail } from "@/server/close-off";
import { handle, parseId, readJson } from "@/server/http";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  return handle(async () => {
    const user = await requireUser("therapist", "admin");
    return closeOffDetail(user, parseId((await params).id));
  });
}

export async function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const user = await requireUser("therapist", "admin");
    return closeOff(user, parseId((await params).id), await readJson(request, closeOffSchema));
  });
}
