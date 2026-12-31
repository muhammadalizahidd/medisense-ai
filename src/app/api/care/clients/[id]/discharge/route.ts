import { requireUser } from "@/server/auth";
import { dischargePatient, dischargeSchema, unsharedPlans } from "@/server/discharge";
import { handle, parseId, readJson } from "@/server/http";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () =>
    unsharedPlans(await requireUser("admin", "therapist"), parseId((await params).id)),
  );
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("admin", "therapist");
    return dischargePatient(
      user,
      parseId((await params).id),
      await readJson(request, dischargeSchema),
    );
  });
}
