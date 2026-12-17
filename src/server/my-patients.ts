import "server-only";
import { disciplineShort } from "@/lib/live/catalogue";
import { rowOf, sortRows, type MyPatientsDto, type PatientFacts } from "@/lib/live/my-patients";
import { programOf } from "@/lib/live/program";
import { ageLabel } from "@/lib/live/time";
import { GAS_UNIT } from "@/lib/live/tplan";
import { dayKey, weekOf } from "@/features/live/today/dates";
import { exts as assessExts } from "./assess";
import { docList } from "./docs";
import { collections } from "./db";
import { seriesLookup } from "./dto";
import { UserFacingError } from "./http";
import type { AppointmentDoc, AssessmentDoc, ClientDoc, PlanDoc, UserDoc } from "./models";
import { sessionExts } from "./sessions";

const DAY = 86_400_000;
/** Notes are due within 48 hours of the visit; after that they count as late. */
const GONE = ["cancelled", "late-cancelled", "rescheduled"] as const;
const CURRENT_PLAN = ["Active", "Under Review", "Revised", "Completed"] as const;
/** Only what the rows use: never finance details, never note or session text. */
const CLIENT_FIELDS = {
  name: 1,
  mrn: 1,
  dateOfBirth: 1,
  suburb: 1,
  funding: 1,
  needs: 1,
  consents: 1,
  precautions: 1,
  alerts: 1,
} as const;
const VISIT_FIELDS = {
  clientId: 1,
  start: 1,
  end: 1,
  status: 1,
  holdsSlot: 1,
  seriesId: 1,
  planId: 1,
  needId: 1,
  purpose: 1,
  modality: 1,
  site: 1,
  changeRequests: 1,
  safetyRead: 1,
  "note.status": 1,
} as const;
const OPEN_TASK = { $nin: ["Completed", "Cancelled"] as ("Completed" | "Cancelled")[] };

function settingOf(a: AppointmentDoc, client: ClientDoc): string {
  if (a.modality === "Telehealth") return "Telehealth";
  const loc = a.site?.location ?? client.needs.find((n) => n.id === a.needId)?.location ?? "Home";
  return loc === "Day Program" || loc === "Daycare" ? "School" : loc;
}

const NOT_TO_FINISH = ["Signed", "Addendum", "Awaiting Co-sign"];

/**
 * Everyone the therapist is assigned to treat (rule 1), each described by that therapist's own
 * therapy only (rule 2). Finance fields on the patient record are never read into a row.
 */
export async function myPatients(user: UserDoc): Promise<MyPatientsDto> {
  const db = await collections();
  const t = user.therapistId ? await db.therapists.findOne({ _id: user.therapistId }) : null;
  if (!t) throw new UserFacingError("No therapist profile is linked to this account.", 404);
  const now = new Date();

  const caseload = await db.clients
    .find(
      { needs: { $elemMatch: { therapistId: t._id, status: "assigned" } }, discharged: null },
      { projection: CLIENT_FIELDS },
    )
    .toArray();
  const ids = caseload.map((c) => c._id);

  const [visits, plans, assessments, tasks, requests] = await Promise.all([
    db.appointments
      .find({
        therapistId: t._id,
        clientId: { $in: ids },
        status: { $nin: GONE },
        start: { $gte: new Date(now.getTime() - 365 * DAY) },
      })
      .project<AppointmentDoc>(VISIT_FIELDS)
      .sort({ start: 1 })
      .toArray(),
    db.plans
      .find({ therapistId: t._id, clientId: { $in: ids }, status: { $in: CURRENT_PLAN } })
      .project<PlanDoc>({
        clientId: 1,
        needId: 1,
        status: 1,
        reviewDate: 1,
        goals: 1,
        createdAt: 1,
      })
      .sort({ createdAt: -1 })
      .toArray(),
    db.assessments
      .find({ therapistId: t._id, clientId: { $in: ids }, status: { $ne: "Cancelled" } })
      .project<AssessmentDoc>({ clientId: 1, needId: 1, status: 1, updatedAt: 1 })
      .sort({ updatedAt: -1 })
      .toArray(),
    db.opsTasks
      .find({ assigneeId: user._id, clientId: { $in: ids }, status: OPEN_TASK })
      .project<{ clientId: ClientDoc["_id"] }>({ clientId: 1 })
      .toArray(),
    db.assignments.countDocuments({ therapistId: t._id, status: "pending" }),
  ]);

  const done = visits.filter((v) => v.status === "completed");
  const [sExts, aExts] = await Promise.all([
    (await sessionExts())
      .find({ _id: { $in: done.map((v) => v._id) } })
      .project<{
        _id: AppointmentDoc["_id"];
        interventions: { unit: string; result: string; goalIds: string[] }[];
      }>({
        interventions: 1,
      })
      .toArray(),
    (await assessExts())
      .find({ _id: { $in: assessments.map((a) => a._id) } })
      .project<{
        _id: AppointmentDoc["_id"];
        checkIn?: unknown;
        visits?: unknown[];
        ot?: { review?: { outcome: string; signed: unknown; reportSigned?: unknown } };
      }>({
        checkIn: 1,
        visits: 1,
        "ot.review.outcome": 1,
        "ot.review.signed": 1,
        "ot.review.reportSigned": 1,
      })
      .toArray(),
  ]);
  const series = seriesLookup(visits);
  const notes = (await docList(user)).sort((a, b) => b.encounterAt.localeCompare(a.encounterAt));
  const week = weekOf(dayKey(now.getTime()));
  const sExtBy = new Map(sExts.map((e) => [e._id.toHexString(), e]));
  const aExtBy = new Map(aExts.map((e) => [e._id.toHexString(), e]));

  const rows = caseload.map((c) => {
    const id = c._id.toHexString();
    const mine = c.needs.filter((n) => n.therapistId?.equals(t._id) && n.status === "assigned");
    const needIds = new Set(mine.map((n) => n.id));
    const plan: PlanDoc | undefined = plans.find(
      (p) => p.clientId.equals(c._id) && needIds.has(p.needId),
    );
    const need = mine.find((n) => n.id === plan?.needId) ?? mine[0];
    const theirs = visits.filter((v) => v.clientId.equals(c._id));
    const onPlan = plan
      ? theirs.filter((v) => v.planId?.equals(plan._id) || (!v.planId && v.needId === plan.needId))
      : [];
    const upcoming = theirs.filter((v) => v.holdsSlot && v.end > now);
    const next = upcoming[0];

    const assessment = assessments.find(
      (a) => a.clientId.equals(c._id) && (need ? a.needId === need.id : true),
    );
    const aExt = assessment ? aExtBy.get(assessment._id.toHexString()) : undefined;
    const reviewDoc = assessments
      .filter((a) => a.clientId.equals(c._id) && needIds.has(a.needId))
      .map((a) => aExtBy.get(a._id.toHexString())?.ot?.review)
      .find((r) => r && (r.signed || r.outcome));

    const gas: Record<string, number[]> = {};
    for (const v of onPlan.filter((x) => x.status === "completed")) {
      for (const i of sExtBy.get(v._id.toHexString())?.interventions ?? []) {
        if (i.unit !== GAS_UNIT || !/^-?[0-2]$/.test(i.result)) continue;
        for (const g of i.goalIds) (gas[g] ??= []).push(Number(i.result));
      }
    }

    // The same rows the Notes page lists as late, oldest last.
    const late = notes.filter(
      (r) => r.clientId === id && r.lateDays > 0 && !NOT_TO_FINISH.includes(r.status),
    );
    const consent = (key: string) => c.consents?.find((x) => x.key === key)?.state;
    const nextSetting = next ? settingOf(next, c) : null;
    const position = next ? series.get(next._id.toHexString()) : undefined;
    const planIndex = next && plan ? onPlan.findIndex((v) => v._id.equals(next._id)) : -1;

    const facts: PatientFacts = {
      id,
      name: c.name,
      mrn: c.mrn ?? "",
      age: ageLabel(c.dateOfBirth) ?? "",
      suburb: c.suburb,
      program: programOf(c.funding, c.dateOfBirth),
      therapy: need?.support ?? "",
      precaution: c.precautions?.trim() || null,
      seenThisWeek: theirs.some(
        (v) =>
          (v.status === "booked" || v.status === "completed") &&
          dayKey(v.start.getTime()) >= week.from &&
          dayKey(v.start.getTime()) <= week.to,
      ),
      fallsRisk: c.alerts?.includes("falls-risk") ?? false,
      assessment: assessment
        ? {
            id: assessment._id.toHexString(),
            status: assessment.status,
            visited:
              Boolean(aExt?.checkIn) ||
              (aExt?.visits?.length ?? 0) > 0 ||
              theirs.some((v) => v.status === "completed" && v.needId === assessment.needId),
          }
        : null,
      plan: plan
        ? {
            status: plan.status,
            reviewDate: plan.reviewDate || null,
            goals: plan.goals.map((g) => ({ id: g.id, status: g.status })),
          }
        : null,
      review: reviewDoc
        ? {
            outcome: reviewDoc.outcome,
            signed: Boolean(reviewDoc.signed),
            // Reviews signed before reports carried a signature have no field: they read as sent.
            reportSigned: reviewDoc.reportSigned !== null,
          }
        : null,
      sessions: {
        done: onPlan.filter((v) => v.status === "completed").length,
        total: onPlan.length,
      },
      gas,
      next:
        next && nextSetting
          ? {
              visitId: next._id.toHexString(),
              at: next.start.toISOString(),
              purpose: next.purpose ?? "Treatment Session",
              setting: nextSetting,
              index: planIndex >= 0 ? planIndex + 1 : (position?.index ?? null),
              total: planIndex >= 0 ? onPlan.length : (position?.total ?? null),
              accessNotes: Boolean(next.site?.accessNotes?.trim()),
              consentToConfirm:
                nextSetting === "Telehealth"
                  ? consent("telehealth") !== "Given"
                  : nextSetting === "School" && !next.site?.consentPlan,
              addressToCheck:
                nextSetting !== "Telehealth" && !next.site?.address?.trim() && !c.suburb.trim(),
              changeRequest: (next.changeRequests ?? []).some(
                (r) => !r.resolved && r.by !== "Clinician" && !r.note.startsWith("Clinician:"),
              ),
              safetyRead: Boolean(next.safetyRead),
            }
          : null,
      location: need?.location ?? "Home",
      notesLate: { count: late.length, visitId: late.at(-1)?.id ?? null },
      followUps: tasks.filter((x) => x.clientId?.equals(c._id)).length,
      conversationId: null,
    };
    return rowOf(facts, now.getTime());
  });

  const chats = await db.conversations
    .find({ therapistId: t._id, clientId: { $in: ids } }, { projection: { clientId: 1 } })
    .toArray();
  const chatBy = new Map(chats.map((x) => [x.clientId.toHexString(), x._id.toHexString()]));
  for (const r of rows) r.conversationId = chatBy.get(r.id) ?? null;

  return {
    now: now.toISOString(),
    discipline: disciplineShort[t.discipline],
    requests,
    rows: sortRows(rows),
  };
}
