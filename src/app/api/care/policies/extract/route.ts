import { requireUser } from "@/server/auth";
import { canManagePolicies } from "@/server/ask/policies";
import { readPolicyFile } from "@/server/ask/policy-file";
import { handle, UserFacingError } from "@/server/http";

/** Reads an uploaded policy file into text for the form; nothing is saved until Save draft. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    if (!canManagePolicies(user))
      throw new UserFacingError("Only the Super Admin and Clinical Leads add policies.", 400);
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new UserFacingError("Choose a file to upload.", 400);
    }
    const file = form.get("file");
    if (!(file instanceof File)) throw new UserFacingError("Choose a file to upload.", 400);
    return readPolicyFile(file);
  });
}
