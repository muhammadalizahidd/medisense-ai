import { requireUser } from "@/server/auth";
import { handle, parseId, readJson } from "@/server/http";
import { mustCan } from "@/server/permissions";
import { addServices, addServicesSchema } from "@/server/patient-services";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireUser("admin");
    mustCan(admin, "schedule.manage");
    return addServices(
      admin,
      parseId((await params).id),
      await readJson(request, addServicesSchema),
    );
  });
}
