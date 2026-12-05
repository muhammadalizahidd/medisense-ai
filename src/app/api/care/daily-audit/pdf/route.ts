import { NextResponse } from "next/server";
import { createElement } from "react";
import { DailyReportDocument } from "@/lib/pdf/documents/daily-report";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/live";
import { handle, UserFacingError } from "@/server/http";
import { getDailyReport } from "@/server/ops-audit/daily-report";

/**
 * The daily operations report as a PDF: ?report=id, &kind=summary|detail, &download=1 to save it
 * instead of opening it. Access is checked again on every request, and each file is logged.
 */
export async function GET(request: Request) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin");
    const params = new URL(request.url).searchParams;
    const kind = params.get("kind") === "detail" ? "detail" : "summary";
    const report = await getDailyReport(user, params.get("report"));
    if (!report) throw new UserFacingError("Report not found.", 404);
    const bytes = await renderPdf(
      createElement(DailyReportDocument, { report, kind, preparedBy: user.name }),
    );
    await audit(
      user,
      `${params.get("download") ? "Downloaded" : "Viewed"} the daily operations report PDF for ${report.dayLabel} (${kind})`,
      null,
    );
    const name = `medisense-daily-report-${report.day}-r${report.revision}-${kind}.pdf`;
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
