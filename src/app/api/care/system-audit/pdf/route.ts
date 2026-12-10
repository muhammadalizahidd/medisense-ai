import { NextResponse } from "next/server";
import { createElement } from "react";
import { SystemAuditDocument } from "@/lib/pdf/documents/system-audit";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/live";
import { handle } from "@/server/http";
import { operationalReport } from "@/server/ops-audit/operational-report";

/**
 * The system audit as a PDF for ?from=YYYY-MM-DD&to=YYYY-MM-DD, worked out live like the page;
 * &download=1 saves it instead of opening it. Access is checked on every request and each file is
 * logged.
 */
export async function GET(request: Request) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin");
    const params = new URL(request.url).searchParams;
    const report = await operationalReport(
      user,
      params.get("from") ?? "",
      params.get("to") ?? "",
      params.get("cfrom") ?? "",
      params.get("cto") ?? "",
    );
    const bytes = await renderPdf(
      createElement(SystemAuditDocument, { report, preparedBy: user.name }),
    );
    await audit(
      user,
      `${params.get("download") ? "Downloaded" : "Viewed"} the system audit PDF for ${report.label}`,
      null,
    );
    const name =
      report.from === report.to
        ? `medisense-system-audit-${report.from}.pdf`
        : `medisense-system-audit-${report.from}-to-${report.to}.pdf`;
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
