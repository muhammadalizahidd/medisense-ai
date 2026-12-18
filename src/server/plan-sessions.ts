import "server-only";
import { MongoServerError, ObjectId, type Filter } from "mongodb";
import { measuredResults } from "@/lib/live/goal-results";
import { publicHoliday } from "@/lib/live/holidays";
import { daysToBook, sameOccurrence, weekdayDates, weekdayOf } from "@/lib/live/plan-dates";
import { addDays, atBrisbane, brisbaneDay, todayInput } from "@/lib/live/time";
import { nextAptRef } from "./apt-ref";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { publish } from "./live";
import { GAS_UNIT, type BookingPreview, type PlanSessionRow } from "@/lib/live/tplan";
import { busyReason, workWeekdays, worksOn } from "./matching";
import type { AppointmentDoc, PlanDoc, TherapistDoc, UserDoc } from "./models";
import { attendanceOf, recordOf, sessionExts } from "./sessions";
import { nearestFreeOnDay, nextFreeNear } from "./visits";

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

type SeriesOptions = {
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
};

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const dayDate = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const minutesOf = (time: string) => {
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  return hh * 60 + mm;
};

/** A slot held while working out a series, so two planned visits never take the same time. */
const holdFor = (t: TherapistDoc, start: Date) =>
  ({
    start,
    end: new Date(start.getTime() + t.sessionMinutes * 60_000),
    holdsSlot: true,
    therapistId: t._id,
  }) as AppointmentDoc;

/**
 * Everything a booking needs: the therapist at the plan's session length, the visits already
 * counted against the plan, the therapist's held times and the first day still bookable at
 * the chosen time.
 */
async function seriesContext(p: PlanDoc, o: { time: string; minutes: number | null }) {
  const db = await collections();
  const therapist = await db.therapists.findOne({ _id: p.therapistId });
  if (!therapist) throw new UserFacingError("The plan's therapist wasn't found.", 409);
  const visits = await db.appointments
    .find(
      {
        ...(await planVisits(p)),
        status: { $nin: ["cancelled", "late-cancelled", "rescheduled"] },
      },
      { projection: { start: 1, seriesId: 1 } },
    )
    .toArray();
  // A session length set on the plan wins over the therapist's usual length.
  const t = { ...therapist, sessionMinutes: o.minutes ?? therapist.sessionMinutes };
  const held = await db.appointments
    .find({ therapistId: therapist._id, holdsSlot: true, start: { $gte: new Date() } })
    .toArray();
  const now = new Date();
  const slotToday = atBrisbane(brisbaneDay(now), minutesOf(o.time));
  const from = todayInput(slotToday.getTime() > now.getTime() ? now : addDays(now, 1));
  return { t, visits, held, from };
}

/**
 * Free times to offer for a date that couldn't be placed: the first free time in the three
 * weeks after it, and one a gap after the series ends, so the count is still met.
 */
function alternativesFor(
  t: TherapistDoc,
  wanted: Date,
  taken: AppointmentDoc[],
  after: Date,
  everyDays: number,
) {
  const out: Date[] = [];
  for (let i = 3; i <= 21 && !out.length; i += 1) {
    const day = addDays(wanted, i);
    if (!worksOn(t, brisbaneDay(day))) continue;
    const found = nearestFreeOnDay(t, day, taken);
    if (found) out.push(found);
  }
  const atEnd = nextFreeNear(t, addDays(after, everyDays), taken);
  if (atEnd && !out.some((x) => x.getTime() === atEnd.getTime())) out.push(atEnd);
  return out;
}

/** Each date as the diary takes it, holding each placed visit so the next one can't clash. */
function placeSeries(t: TherapistDoc, wanted: Date[], held: AppointmentDoc[], everyDays: number) {
  const taken = [...held];
  const last = wanted.at(-1);
  const out: { wanted: Date; start: Date | null; reason: string; alternatives: Date[] }[] = [];
  for (const w of wanted) {
    const start = nextFreeNear(t, w, taken);
    const usual = start?.getTime() === w.getTime();
    if (start) taken.push(holdFor(t, start));
    out.push({
      wanted: w,
      start,
      reason: usual ? "" : (busyReason(t, w, taken) ?? "No free time near this date"),
      alternatives: [],
    });
  }
  // Offered after every date is placed, so an alternative never takes a planned visit's time.
  for (const x of out) {
    if (!x.start) x.alternatives = alternativesFor(t, x.wanted, taken, last ?? x.wanted, everyDays);
  }
  return out;
}

/** The dates still to book and when each would go, without booking anything. */
async function planSeries(p: PlanDoc, o: SeriesOptions) {
  const ctx = await seriesContext(p, o);
  const left = Math.max(0, o.sessions - ctx.visits.length);
  const wanted = left
    ? daysToBook({
        start: o.start,
        everyDays: o.everyDays,
        days: o.days,
        left,
        from: ctx.from,
        taken: ctx.visits.map((v) => todayInput(v.start)),
        near: o.ownDates ? sameOccurrence(o.everyDays, o.days) : 0,
      }).map((day) => atBrisbane(dayDate(day), minutesOf(o.time)))
    : [];
  return { ...ctx, left, slots: placeSeries(ctx.t, wanted, ctx.held, o.everyDays) };
}

/**
 * What booking would do before it's done (the Book card and the plan's schedule show it): the
 * dates the chosen weekday offers as a start, and each session still to book. Once a session is
 * booked the series keeps its first date; before that, a start that has passed or isn't on the
 * chosen day moves to the first free one.
 */
export async function previewPlanSessions(
  p: PlanDoc,
  o: Omit<SeriesOptions, "ownDates"> & { day: number; booked: boolean },
): Promise<BookingPreview> {
  const ctx = await seriesContext(p, o);
  const at = minutesOf(o.time);
  const starts = weekdayDates(o.day, ctx.from, 8).map((date) => {
    const holiday = publicHoliday(date);
    const reason = holiday ?? busyReason(ctx.t, atBrisbane(dayDate(date), at), ctx.held);
    return { date, ok: !reason, reason: reason ?? "" };
  });
  const fixedStart = o.booked && DAY_KEY.test(o.start);
  const onDay = (d: string) =>
    DAY_KEY.test(d) && (o.days.length ? o.days : [o.day]).includes(weekdayOf(d));
  const start = fixedStart
    ? o.start
    : onDay(o.start) && o.start >= ctx.from
      ? o.start
      : ((starts.find((x) => x.ok) ?? starts[0])?.date ?? "");
  const series = start
    ? await planSeries(p, { ...o, start, ownDates: fixedStart })
    : { left: 0, slots: [] };
  return {
    day: o.day,
    time: o.time,
    workDays: workWeekdays(ctx.t),
    starts,
    start,
    fixedStart,
    left: series.left,
    slots: series.slots.map((x) => ({
      wanted: x.wanted.toISOString(),
      start: x.start?.toISOString() ?? null,
      state: !x.start ? "conflict" : x.reason ? "moved" : "usual",
      reason: x.reason,
      alternatives: x.alternatives.map((d) => d.toISOString()),
    })),
  };
}

/** One treatment visit booked from the plan, in the series when there is one. */
function planVisit(
  t: TherapistDoc,
  p: PlanDoc,
  start: Date,
  telehealth: boolean,
  seriesId: ObjectId | null,
  ref: string,
): AppointmentDoc {
  const id = new ObjectId();
  return {
    _id: id,
    therapistId: t._id,
    clientId: p.clientId,
    discipline: t.discipline,
    start,
    end: new Date(start.getTime() + t.sessionMinutes * 60_000),
    status: "booked",
    holdsSlot: true,
    seriesId: seriesId ?? id,
    replaces: null,
    cancellation: null,
    modality: telehealth ? "Telehealth" : "In person",
    needId: p.needId,
    planId: p._id,
    purpose: "Treatment Session",
    visitPurpose: "follow-up",
    ref,
    createdAt: new Date(),
  };
}

function onlyTreatingTherapist(u: UserDoc, p: PlanDoc) {
  if (u.role !== "therapist" || !u.therapistId?.equals(p.therapistId))
    throw new UserFacingError("Only the treating therapist books the plan's sessions.", 409);
}

async function announce(p: PlanDoc) {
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
}

/**
 * Books the sessions a signed treatment plan asks for, from the first date and time the therapist
 * chose: the same weekday and time where they're free, the nearest free time otherwise. Sessions
 * already booked from the plan, or from a version it was edited from, count towards the total, so
 * booking again only fills the gaps. A first date that has passed carries on the same pattern
 * from today rather than refusing.
 * Sessions that can't be placed are reported with the reason, never dropped silently.
 */
export async function bookPlanSessions(u: UserDoc, p: PlanDoc, o: SeriesOptions) {
  onlyTreatingTherapist(u, p);
  const plan = await planSeries(p, o);
  const db = await collections();
  const booked: Date[] = [];
  const skipped: { at: Date; reason: string }[] = [];
  let moved = 0;
  let seriesId: ObjectId | null = null;
  for (const x of plan.slots) {
    if (!x.start) {
      skipped.push({ at: x.wanted, reason: x.reason });
      continue;
    }
    const visit = planVisit(plan.t, p, x.start, o.telehealth, seriesId, await nextAptRef());
    seriesId ??= visit._id;
    try {
      await db.appointments.insertOne(visit);
      booked.push(x.start);
      if (x.reason) moved += 1;
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000)
        skipped.push({ at: x.wanted, reason: "Taken while booking" });
      else throw error;
    }
  }
  if (booked.length) await announce(p);
  return { booked, skipped, moved, before: plan.visits.length };
}

/**
 * Books one session the therapist picked from the offered free times, counted against the plan
 * like the rest. The time is checked again here, since the offer was made a moment ago.
 */
export async function bookOneSession(
  u: UserDoc,
  p: PlanDoc,
  start: Date,
  o: { sessions: number; minutes: number | null; telehealth: boolean },
) {
  onlyTreatingTherapist(u, p);
  const ctx = await seriesContext(p, { time: "00:00", minutes: o.minutes });
  if (ctx.visits.length >= o.sessions)
    throw new UserFacingError("Every session the plan sets out is already booked.", 409);
  const reason = busyReason(ctx.t, start, ctx.held);
  if (reason) throw new UserFacingError(`That time can't be booked: ${reason.toLowerCase()}.`, 409);
  const series = ctx.visits.find((v) => v.seriesId)?.seriesId ?? null;
  const db = await collections();
  const visit = planVisit(ctx.t, p, start, o.telehealth, series, await nextAptRef());
  try {
    await db.appointments.insertOne(visit);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000)
      throw new UserFacingError("That time was just taken. Choose another.", 409);
    throw error;
  }
  await announce(p);
  return start;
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
