import { NextResponse } from "next/server";
import { createElement } from "react";
import { AssessmentDocument } from "@/lib/pdf/documents/assessment";
import { ReviewDocument } from "@/lib/pdf/documents/review";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { assessDetail } from "@/server/assess";
import { handle, parseId, UserFacingError } from "@/server/http";
import { planSessions } from "@/server/plan-sessions";
import { planDetail } from "@/server/tplan";
import { goalProgressTable } from "@/lib/live/goal-progress";
import { reviewedGoals } from "@/lib/live/review-measure";
import { reviewName } from "@/lib/live/review-paper";

type Params = { params: Promise<{ id: string }> };

/**
 * An assessment report as a PDF, for the people who may see the clinical record. `?report=review`
 * gives the review at the end of the plan (progress review or discharge) instead.
 */
export async function GET(request: Request, { params }: Params) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin", "therapist");
    const a = await assessDetail(user, parseId((await params).id));
    if (a.view !== "clinical") throw new UserFacingError("Assessment not found.", 404);
    // An OT report carries the plan's goal progress, session by session, once sessions are rated.
    const plan =
      a.ot && a.planId ? await planDetail(user, parseId(a.planId)).catch(() => null) : null;
    const sessions = plan ? await planSessions(parseId(plan.id)) : [];
    const progress = plan
      ? goalProgressTable(
          // A signed review keeps the goals it reviewed; the next plan version may differ.
          new URL(request.url).searchParams.get("report") === "review" && a.ot
            ? reviewedGoals(plan, a.ot.review, sessions)
            : plan.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state)),
          sessions,
          (iso) =>
            new Intl.DateTimeFormat("en-AU", {
              weekday: "short",
              day: "numeric",
              month: "short",
              timeZone: "Australia/Brisbane",
            }).format(new Date(iso)),
        )
      : null;
    const review = new URL(request.url).searchParams.get("report") === "review";
    if (review && (!a.ot || !plan || plan.view !== "clinical"))
      throw new UserFacingError(
        "There is no review to show yet. Sign the treatment plan first.",
        404,
      );
    const bytes = await renderPdf(
      review && a.ot && plan
        ? createElement(ReviewDocument, { a, p: plan, sessions, review: a.ot.review, progress })
        : createElement(AssessmentDocument, { a, progress }),
    );
    const kind =
      review && a.ot ? reviewName(a.ot.review).toLowerCase().replaceAll(" ", "-") : "assessment";
    const name = `${a.participant.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${a.support.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${kind}.pdf`;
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
