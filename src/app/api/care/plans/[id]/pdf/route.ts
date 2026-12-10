import { NextResponse } from "next/server";
import { createElement } from "react";
import { ObjectId } from "mongodb";
import { PlanDocument, PlanPaperDocument } from "@/lib/pdf/documents/plan";
import { renderPdf } from "@/lib/pdf/render";
import { requireUser } from "@/server/auth";
import { collections } from "@/server/db";
import { handle, parseId, UserFacingError } from "@/server/http";
import { planSessions } from "@/server/plan-sessions";
import { planDetail } from "@/server/tplan";

type Params = { params: Promise<{ id: string }> };

/** A treatment plan as a PDF, for the people who may see its clinical detail. */
export async function GET(request: Request, { params }: Params) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin", "therapist");
    const id = parseId((await params).id);
    const p = await planDetail(user, id);
    if (p.view !== "clinical") throw new UserFacingError("Plan not found.", 404);
    // The unified OT workspace asks for the report's paper layout; elsewhere the usual plan PDF.
    const paper = new URL(request.url).searchParams.get("layout") === "paper";
    const client = paper
      ? await (
          await collections()
        ).clients.findOne({ _id: new ObjectId(p.clientId) }, { projection: { dateOfBirth: 1 } })
      : null;
    const bytes = await renderPdf(
      paper
        ? createElement(PlanPaperDocument, { p, dateOfBirth: client?.dateOfBirth ?? null })
        : createElement(PlanDocument, { p, sessions: await planSessions(id) }),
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
