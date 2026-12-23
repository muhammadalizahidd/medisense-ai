import { z } from "zod";
import { knownPatients } from "@/server/admin-flow";
import { requireUser } from "@/server/auth";
import { handle, readJson } from "@/server/http";

const short = z.string().max(200).default("");
const schema = z.object({ first: short, last: short, dob: short, phone: short, email: short });

/** Patient records that might be the person being typed in. A POST, so names stay out of URLs. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    return { matches: await knownPatients(user, await readJson(request, schema)) };
  });
}
