import { NextResponse } from "next/server";
import { createElement } from "react";
import { PlanDocument } from "@/lib/pdf/documents/plan";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { handle, parseId, UserFacingError } from "@/server/http";
import { planSessions } from "@/server/plan-sessions";
import { planDetail } from "@/server/tplan";

type Params = { params: Promise<{ id: string }> };

/** A treatment plan as a PDF, for the people who may see its clinical detail. */
export async function GET(_: Request, { params }: Params) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin", "therapist");
    const id = parseId((await params).id);
    const p = await planDetail(user, id);
    if (p.view !== "clinical") throw new UserFacingError("Plan not found.", 404);
    const bytes = await renderPdf(
      createElement(PlanDocument, { p, sessions: await planSessions(id) }),
    );
    const name = `${p.participant.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-treatment-plan-v${p.version}.pdf`;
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
