import { requireUser } from "@/server/auth";
import { handle, parseId, readJson } from "@/server/http";
import { mustCan } from "@/server/permissions";
import { changePortalAccess, portalAccess, portalAccessSchema } from "@/server/portal-access";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  return handle(async () => {
    mustCan(await requireUser("admin"), "patient-requests.process");
    return portalAccess(parseId((await params).id));
  });
}

export async function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const admin = await requireUser("admin");
    mustCan(admin, "patient-requests.process");
    return changePortalAccess(
      admin,
      parseId((await params).id),
      await readJson(request, portalAccessSchema),
    );
  });
}
