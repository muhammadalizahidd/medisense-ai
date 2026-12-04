import { requireUser } from "@/server/auth";
import { customResultDto, customResultRows, refreshCustomResult } from "@/server/ask/custom-report";
import { handle } from "@/server/http";

type Params = { params: Promise<{ id: string }> };

/** A saved custom report: its summary, or one page of its detail rows (?page=). */
export async function GET(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("admin");
    const { id } = await params;
    const page = new URL(request.url).searchParams.get("page");
    if (page) return customResultRows(user, id, Number(page));
    return { result: await customResultDto(user, id) };
  });
}

/** Refresh: the same query run again, saved as a new result. */
export async function POST(_: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("admin");
    return { result: await refreshCustomResult(user, (await params).id) };
  });
}
