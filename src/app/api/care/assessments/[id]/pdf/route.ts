import { NextResponse } from "next/server";
import { createElement } from "react";
import { AssessmentDocument } from "@/lib/pdf/documents/assessment";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { assessDetail } from "@/server/assess";
import { handle, parseId, UserFacingError } from "@/server/http";

type Params = { params: Promise<{ id: string }> };

/** An assessment report as a PDF, for the people who may see the clinical record. */
export async function GET(_: Request, { params }: Params) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin", "therapist");
    const a = await assessDetail(user, parseId((await params).id));
    if (a.view !== "clinical") throw new UserFacingError("Assessment not found.", 404);
    const bytes = await renderPdf(createElement(AssessmentDocument, { a }));
    const name = `${a.participant.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${a.support.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-assessment.pdf`;
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${name}"`,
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
