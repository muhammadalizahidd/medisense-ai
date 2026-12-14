import "server-only";
import { MongoServerError, ObjectId, type Filter } from "mongodb";
import { measuredResults } from "@/lib/live/goal-results";
import { daysToBook, sameOccurrence } from "@/lib/live/plan-dates";
import { addDays, atBrisbane, brisbaneDay, todayInput } from "@/lib/live/time";
import { nextAptRef } from "./apt-ref";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { publish } from "./live";
import { GAS_UNIT, type PlanSessionRow } from "@/lib/live/tplan";
import type { AppointmentDoc, PlanDoc, UserDoc } from "./models";
import { attendanceOf, recordOf, sessionExts } from "./sessions";
import { nextFreeNear } from "./visits";

type PlanKey = Pick<PlanDoc, "_id" | "clientId" | "needId" | "therapistId" | "createdAt">;

/** The versions this plan was edited from, newest first. Empty for a plan never edited. */
async function earlierVersions(p: PlanKey) {
  const { db, plans } = await collections();
  const exts = db.collection<{ _id: ObjectId; supersedes?: ObjectId | null }>("planExt");
  const out: { _id: ObjectId; createdAt: Date }[] = [];
  let id = (await exts.findOne({ _id: p._id }, { projection: { supersedes: 1 } }))?.supersedes;
  while (id && !out.some((x) => x._id.equals(id as ObjectId))) {
    const [plan, ext] = await Promise.all([
      plans.findOne({ _id: id }, { projection: { createdAt: 1 } }),
      exts.findOne({ _id: id }, { projection: { supersedes: 1 } }),
    ]);
    if (!plan) break;
    out.push({ _id: plan._id, createdAt: plan.createdAt });
    id = ext?.supersedes;
  }
  return out;
}

/**
 * The visits that belong to a plan: those booked from it or from the versions it was edited from,
 * and treatment visits for the same patient and service booked anywhere else (the calendar, intake,
 * a follow-up) since the plan was first made. The session record finds its plan the same way, so a
 * visit rated there is counted here too.
 */
export async function planVisits(p: PlanKey): Promise<Filter<AppointmentDoc>> {
  const earlier = await earlierVersions(p);
  return {
    $or: [
      { planId: { $in: [p._id, ...earlier.map((x) => x._id)] } },
      {
        planId: null,
        clientId: p.clientId,
        start: { $gte: earlier.at(-1)?.createdAt ?? p.createdAt },
        $or: [{ needId: p.needId }, { needId: null, therapistId: p.therapistId }],
        purpose: { $nin: ["Initial Assessment", "Assessment Continuation"] },
        visitPurpose: { $nin: ["assessment", "first-visit"] },
      },
    ],
  };
}

/**
 * Books the sessions a signed treatment plan asks for, from the first date and time the therapist
 * chose: the same weekday and time where they're free, the nearest free time otherwise. Sessions
 * already booked from the plan, or from a version it was edited from, count towards the total, so
 * booking again only fills the gaps.
 * Sessions that can't be placed are reported, never dropped silently.
 */
export async function bookPlanSessions(
  u: UserDoc,
  p: PlanDoc,
  o: {
    start: string;
    time: string;
    sessions: number;
    everyDays: number;
    /** Weekly sessions on these weekdays (0 Sunday); empty keeps the first session's day. */
    days: number[];
    minutes: number | null;
    telehealth: boolean;
    /**
     * The start is the plan's own first date, which may have passed for an edited plan: booked
     * occurrences are skipped, even ones moved to a nearby day.
     */
    ownDates?: boolean;
  },
) {
  const db = await collections();
  const therapist = await db.therapists.findOne({ _id: p.therapistId });
  if (!therapist) throw new UserFacingError("The plan's therapist wasn't found.", 409);
  if (u.role !== "therapist" || !u.therapistId?.equals(p.therapistId))
    throw new UserFacingError("Only the treating therapist books the plan's sessions.", 409);
  const visits = await db.appointments
    .find(
      {
        ...(await planVisits(p)),
        status: { $nin: ["cancelled", "late-cancelled", "rescheduled"] },
      },
      { projection: { start: 1 } },
    )
    .toArray();
  const left = o.sessions - visits.length;
  if (left <= 0) return { booked: [] as Date[], skipped: [] as Date[] };

  const [y, m, d] = o.start.split("-").map(Number) as [number, number, number];
  const [hh, mm] = o.time.split(":").map(Number) as [number, number];
  const first = atBrisbane(new Date(Date.UTC(y, m - 1, d)), hh * 60 + mm);
  const passed = first.getTime() < Date.now();
  // An edited plan keeps its first date; only a plan with nothing booked yet needs a future one.
  if (passed && !(o.ownDates && visits.length))
    throw new UserFacingError("Choose a first session in the future.");
  // A session length set on the plan wins over the therapist's usual length.
  const length = o.minutes ?? therapist.sessionMinutes;
  const t = { ...therapist, sessionMinutes: length };
  const held = await db.appointments
    .find({ therapistId: therapist._id, holdsSlot: true, start: { $gte: new Date() } })
    .toArray();
  const booked: Date[] = [];
  const skipped: Date[] = [];
  let seriesId: ObjectId | null = null;
  const now = new Date();
  const slotToday = atBrisbane(brisbaneDay(now), hh * 60 + mm);
  // The same dates the plan shows (every chosen weekday, or one every few days from the first),
  // without those that have a visit already.
  const offsets = daysToBook({
    start: o.start,
    everyDays: o.everyDays,
    days: o.days,
    left,
    from: todayInput(slotToday.getTime() > now.getTime() ? now : addDays(now, 1)),
    taken: visits.map((v) => todayInput(v.start)),
    near: o.ownDates ? sameOccurrence(o.everyDays, o.days) : 0,
  }).map((day) => Math.round((Date.parse(day) - Date.UTC(y, m - 1, d)) / 86_400_000));
  for (const offset of offsets) {
    const wanted = addDays(first, offset);
    const start = nextFreeNear(t, wanted, held);
    if (!start) {
      skipped.push(wanted);
      continue;
    }
    const visit: AppointmentDoc = {
      _id: new ObjectId(),
      therapistId: therapist._id,
      clientId: p.clientId,
      discipline: therapist.discipline,
      start,
      end: new Date(start.getTime() + length * 60_000),
      status: "booked",
      holdsSlot: true,
      seriesId,
      replaces: null,
      cancellation: null,
      modality: o.telehealth ? "Telehealth" : "In person",
      needId: p.needId,
      planId: p._id,
      purpose: "Treatment Session",
      visitPurpose: "follow-up",
      ref: await nextAptRef(),
      createdAt: new Date(),
    };
    seriesId ??= visit._id;
    visit.seriesId ??= visit._id;
    try {
      await db.appointments.insertOne(visit);
      held.push(visit);
      booked.push(start);
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) skipped.push(wanted);
      else throw error;
    }
  }
  const { users } = await collections();
  await publish(
    (
      await users
        .find({ role: { $in: ["admin", "therapist"] } }, { projection: { _id: 1 } })
        .toArray()
    ).map((x) => x._id),
    "care",
    { clientId: p.clientId.toHexString(), plan: p._id.toHexString() },
  );
  return { booked, skipped };
}

/** The sessions booked from a plan, oldest first, for the unified workspace's Sessions tab. */
export async function planSessions(planId: ObjectId): Promise<PlanSessionRow[]> {
  const db = await collections();
  const plan = await db.plans.findOne({ _id: planId });
  if (!plan) return [];
  const visits = await db.appointments
    .find({ ...(await planVisits(plan)), status: { $ne: "rescheduled" } })
    .sort({ start: 1 })
    .limit(80)
    .toArray();
  const ids = visits.map((v) => v._id);
  const [exts, calls] = await Promise.all([
    (await sessionExts()).find({ _id: { $in: ids } }).toArray(),
    db.telehealth.find({ appointmentId: { $in: ids } }).toArray(),
  ]);
  return visits.map((v) => {
    const e = exts.find((x) => x._id.equals(v._id));
    const gas: Record<string, number> = {};
    for (const i of e?.interventions ?? []) {
      if (i.unit !== GAS_UNIT || !/^-?[0-2]$/.test(i.result)) continue;
      for (const g of i.goalIds) gas[g] = Number(i.result);
    }
    const call = calls.find((c) => c.appointmentId.equals(v._id));
    return {
      id: v._id.toHexString(),
      ref: v.ref ?? e?.ref ?? "",
      start: v.start.toISOString(),
      end: v.end.toISOString(),
      modality: v.modality ?? "In person",
      attendance: attendanceOf(v, e ?? { safetyStop: false, partial: null }),
      record: recordOf(v),
      gas,
      results: measuredResults(e?.interventions ?? []),
      late: Boolean(e?.late),
      home: e?.wrap?.homeProgram ?? "",
      note: v.note?.assessment || v.note?.text?.slice(0, 200) || "",
      recording: call?.recording.deleted ? "Deleted per policy" : (call?.recording.status ?? "Off"),
    };
  });
}
