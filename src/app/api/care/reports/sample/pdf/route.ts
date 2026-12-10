import { NextResponse } from "next/server";
import { createElement } from "react";
import { sampleReport, sampleTherapyOf } from "@/data/sample-report";
import { SampleReportDocument } from "@/lib/pdf/documents/sample-report";
import { renderPdf } from "@/lib/pdf/render";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { requireUser } from "@/server/auth";
import { AuthError } from "@/server/auth-error";
import { handle } from "@/server/http";
import { heldPermissions } from "@/server/permissions";

/**
 * The sample assessment report as a PDF for ?therapy=…, drawn from the same content as the page;
 * &download=1 saves it instead of opening it. It is a blank template, so nothing is logged.
 */
export async function GET(request: Request) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin");
    // The same check as the page: an admin needs a permission that opens the reports.
    const access = pageAccessFor({
      permissions: [...heldPermissions(user)],
      staffRoles: user.staffRoles ?? [],
    });
    if (!canOpenPage("/care/reports/sample", access)) {
      throw new AuthError(403);
    }
    const params = new URL(request.url).searchParams;
    const therapy = sampleTherapyOf(params.get("therapy"));
    const bytes = await renderPdf(
      createElement(SampleReportDocument, { report: sampleReport(therapy) }),
    );
    const name = `medisense-sample-${therapy.toLowerCase().replace(/\s+/g, "-")}-report.pdf`;
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${params.get("download") ? "attachment" : "inline"}; filename="${name}"`,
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
