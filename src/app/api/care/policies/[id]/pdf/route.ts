import { NextResponse } from "next/server";
import { createElement } from "react";
import { PolicyDocument } from "@/lib/pdf/documents/policy";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { policyLibrary } from "@/server/ask/policies";
import { handle, UserFacingError } from "@/server/http";

type Params = { params: Promise<{ id: string }> };

/** One policy version as a PDF, for anyone who can see it in the library. */
export async function GET(_: Request, { params }: Params) {
  let failure: unknown = null;
  try {
    const { id } = await params;
    const { versions } = await policyLibrary(await requireUser("admin"));
    const v = versions.find((x) => x.id === id);
    if (!v) throw new UserFacingError("Policy not found.", 404);
    const bytes = await renderPdf(createElement(PolicyDocument, { v }));
    const file = `${
      v.title
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase() || "policy"
    }-v${v.version}.pdf`;
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${file}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    failure = error;
  }
  return handle(async () => {
    throw failure;
  });
}
