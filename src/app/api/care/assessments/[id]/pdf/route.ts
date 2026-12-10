import { NextResponse } from "next/server";
import { createElement } from "react";
import { AssessmentDocument } from "@/lib/pdf/documents/assessment";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { assessDetail } from "@/server/assess";
import { handle, parseId, UserFacingError } from "@/server/http";
import { planSessions } from "@/server/plan-sessions";
import { planDetail } from "@/server/tplan";
import { goalProgressTable } from "@/lib/live/goal-progress";

type Params = { params: Promise<{ id: string }> };

/** An assessment report as a PDF, for the people who may see the clinical record. */
export async function GET(_: Request, { params }: Params) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin", "therapist");
    const a = await assessDetail(user, parseId((await params).id));
    if (a.view !== "clinical") throw new UserFacingError("Assessment not found.", 404);
    // An OT report carries the plan's goal progress, session by session, once sessions are rated.
    const plan =
      a.ot && a.planId ? await planDetail(user, parseId(a.planId)).catch(() => null) : null;
    const progress = plan
      ? goalProgressTable(
          plan.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state)),
          await planSessions(parseId(plan.id)),
          (iso) =>
            new Intl.DateTimeFormat("en-AU", {
              weekday: "short",
              day: "numeric",
              month: "short",
              timeZone: "Australia/Brisbane",
            }).format(new Date(iso)),
        )
      : null;
    const bytes = await renderPdf(createElement(AssessmentDocument, { a, progress }));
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
