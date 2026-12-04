import { NextResponse } from "next/server";
import { createElement } from "react";
import { PatientReviewDocument } from "@/lib/pdf/documents/patient-review";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { reviewVersion } from "@/server/ask/patient-review";
import { handle, parseId } from "@/server/http";
import { audit } from "@/server/live";

type Params = { params: Promise<{ clientId: string; versionId: string }> };

/** One review version as a PDF; a draft prints with a Draft banner and no signature. */
export async function GET(_: Request, { params }: Params) {
  let failure: unknown = null;
  try {
    const user = await requireUser();
    const p = await params;
    const clientId = parseId(p.clientId);
    const v = await reviewVersion(user, clientId, p.versionId);
    const bytes = await renderPdf(createElement(PatientReviewDocument, { v }));
    await audit(user, `Downloaded patient review v${v.version} as PDF`, clientId);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="progress-review-v${v.version}.pdf"`,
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
