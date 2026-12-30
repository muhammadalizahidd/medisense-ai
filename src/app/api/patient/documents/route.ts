import { requireUser } from "@/server/auth";
import { mustScope } from "@/server/family";
import { handle, UserFacingError } from "@/server/http";
import { portalUpload } from "@/server/portal";

/** A document sent from the portal, kept with the patient's record. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("client");
    mustScope(user, "Documents");
    const form = await request.formData().catch(() => null);
    if (!form) throw new UserFacingError("The file couldn't be read. Try again.");
    return portalUpload(user, form);
  });
}
