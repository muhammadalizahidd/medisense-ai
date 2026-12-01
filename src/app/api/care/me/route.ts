import { requireUser } from "@/server/auth";
import { clientHome } from "@/server/care-client";
import { patientProfileSchema, savePatientProfile } from "@/server/discharge";
import { mustScopeAction, scopeHome } from "@/server/family";
import { handle, readJson } from "@/server/http";

export async function GET() {
  return handle(async () => {
    const user = await requireUser("client");
    return scopeHome(user, await clientHome(user));
  });
}

export async function PUT(request: Request) {
  return handle(async () => {
    const user = await requireUser("client");
    if (user.homeClientId) mustScopeAction(user, "profile");
    await savePatientProfile(user, await readJson(request, patientProfileSchema));
    return { ok: true };
  });
}
