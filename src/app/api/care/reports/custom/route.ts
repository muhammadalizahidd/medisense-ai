import { requireUser } from "@/server/auth";
import { runCustomReport } from "@/server/ask/custom-report";
import { handle, readJson } from "@/server/http";
import { z } from "zod";

/** Runs a custom visits report and saves it; the answer carries the new result ID. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    const body = await readJson(request, z.object({ query: z.unknown() }));
    return { result: await runCustomReport(user, body.query) };
  });
}
