import { requireUser } from "@/server/auth";
import { handle, parseId, readJson } from "@/server/http";
import { updateVisitState, visitDrawer, visitStateSchema } from "@/server/visit-drawer";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  return handle(async () => {
    const user = await requireUser("therapist", "admin");
    return visitDrawer(user, parseId((await params).id));
  });
}

export async function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const user = await requireUser("therapist", "admin");
    await updateVisitState(
      user,
      parseId((await params).id),
      await readJson(request, visitStateSchema),
    );
    return { ok: true };
  });
}
