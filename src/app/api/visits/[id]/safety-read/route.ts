import { requireUser } from "@/server/auth";
import { precautionRead } from "@/server/clinical";
import { handle, parseId } from "@/server/http";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  return handle(async () =>
    precautionRead(await requireUser("therapist"), parseId((await params).id), false),
  );
}

export async function POST(_request: Request, { params }: Params) {
  return handle(async () =>
    precautionRead(await requireUser("therapist"), parseId((await params).id), true),
  );
}
