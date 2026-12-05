import { NextResponse } from "next/server";
import { createElement } from "react";
import { CustomReportDocument } from "@/lib/pdf/documents/custom-report";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { getCustomResult } from "@/server/ask/custom-report";
import { handle } from "@/server/http";
import { audit } from "@/server/live";

type Params = { params: Promise<{ id: string }> };

/** The PDF of one saved result: the same summary and rows the viewer shows, permissions rechecked. */
export async function GET(_: Request, { params }: Params) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin");
    const doc = await getCustomResult(user, (await params).id);
    const bytes = await renderPdf(
      createElement(CustomReportDocument, {
        r: {
          id: doc._id.toHexString(),
          title: doc.title,
          generatedAt: doc.createdAt.toISOString(),
          filters: doc.filters,
          coverage: doc.coverage,
          columns: doc.columns,
          rows: doc.rows,
          totals: doc.totals,
          detail: doc.detail,
          detailCount: doc.detailCount,
          detailTruncated: doc.detailTruncated,
        },
      }),
    );
    await audit(user, `Downloaded custom report ${doc._id.toHexString()} as PDF`, null);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="visits-report-${doc._id.toHexString().slice(-6)}.pdf"`,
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
