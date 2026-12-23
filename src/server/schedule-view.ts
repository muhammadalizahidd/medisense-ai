import "server-only";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { publicHoliday } from "@/lib/live/holidays";
import {
  addDays,
  atMinute,
  blockKinds,
  dayOf,
  fit,
  hoursFor,
  kindOf,
  minuteOf,
  readinessOf,
  settingOf,
  type AwayDto,
  type HoursDto,
  type MyScheduleDto,
  type ScheduleBlockDto,
  type ScheduleRequestDto,
  type ScheduleSetting,
} from "@/lib/live/schedule-view";
import { slotLabel } from "@/lib/live/time";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { adminIds, audit, notify, publish } from "./live";
import type { AppointmentDoc, TherapistDoc, UserDoc } from "./models";
import { isSlotFree } from "./matching";
import { calendarEvents } from "./calendar-visits";
import { scheduleAction, scheduleBoard } from "./scheduling";
import { setModality } from "./visits";

/*
 * The therapist's own schedule: one range of visits, blocked time, leave and open requests. It
 * carries nothing about money: no price, rate, payer, claim or invoice (checked in a test).
 */

const MAX_DAYS = 400;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

function mine(user: UserDoc) {
  if (!user.therapistId) throw new UserFacingError("Only clinicians have a schedule here.", 409);
  return user.therapistId;
}

const hoursOf = (t: TherapistDoc): HoursDto[] =>
  t.weekly.map((w) => ({ weekday: w.weekday, start: w.start, end: w.end }));

const awayOf = (t: TherapistDoc): AwayDto[] =>
  (t.timeOff ?? []).map((o) => ({
    from: o.from,
    to: o.to,
    startMin: o.startMin ?? null,
    endMin: o.endMin ?? null,
    label: o.reason,
  }));

const blocksOf = (t: TherapistDoc): ScheduleBlockDto[] =>
  (t.blocks ?? [])
    .filter((b) => !b.removedAt)
    .map((b) => ({
      id: b.id,
      start: b.start.toISOString(),
      end: b.end.toISOString(),
      kind: b.kind,
      note: b.note,
    }));

/** Where a stored visit happens, for a request on a visit outside the range being shown. */
function settingOfDoc(v: AppointmentDoc): ScheduleSetting {
  return settingOf({
    modality: v.modality ?? "In person",
    location: v.site?.location ?? "Home",
    booking: { setting: v.setting ?? null } as never,
    site: v.site ?? null,
  });
}

const settingFromRequest = (s: string | undefined): ScheduleSetting | null =>
  s === "telehealth"
    ? "Telehealth"
    : s === "home"
      ? "Home"
      : s === "clinic"
        ? "Clinic"
        : s === "community"
          ? "Community"
          : null;

export async function myScheduleRange(
  user: UserDoc,
  from: string,
  to: string,
): Promise<MyScheduleDto> {
  const therapistId = mine(user);
  day.parse(from);
  day.parse(to);
  if (to < from) throw new UserFacingError("The end of the range is before its start.", 400);
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > MAX_DAYS)
    throw new UserFacingError(`Ask for at most ${MAX_DAYS} days at a time.`, 400);
  const start = new Date(atMinute(from, 0));
  const end = new Date(atMinute(addDays(to, 1), 0));
  const { therapists, appointments, assignments } = await collections();
  const [board, t, pending, movedDocs, openDocs] = await Promise.all([
    scheduleBoard(start, end, therapistId),
    therapists.findOne({ _id: therapistId }),
    assignments.countDocuments({ therapistId, status: "pending" }),
    appointments
      .find(
        { therapistId, start: { $gte: start, $lt: end }, moved: { $ne: null } },
        { projection: { moved: 1 } },
      )
      .toArray(),
    appointments
      .find({
        therapistId,
        status: { $in: ["booked", "tentative"] },
        start: { $gte: new Date(Date.now() - 86_400_000) },
        "changeRequests.resolved": false,
      })
      .toArray(),
  ]);
  if (!t) throw new UserFacingError("Clinician not found.", 404);
  const movedFrom = new Map(movedDocs.map((d) => [d._id.toHexString(), d.moved?.from]));
  const away = awayOf(t);
  const blocks = blocksOf(t);
  const hours = hoursOf(t);
  const me = therapistId.toHexString();

  const recorded = board.events
    .filter((e) => e.therapistId === me)
    .map((e) => {
      const was = movedFrom.get(e.id);
      const from = was ? dayOf(was) : null;
      return {
        ...e,
        reminders: [],
        kind: kindOf(e.purpose),
        setting: settingOf(e),
        readiness: readinessOf(e),
        movedFrom: from ? { day: from, holiday: publicHoliday(from) } : null,
        done: e.status === "Completed",
      };
    });
  const events = [...recorded, ...(await calendarEvents(t, from, to))].sort((a, b) =>
    a.start.localeCompare(b.start),
  );

  // Open requests are checked against the visits around each asked-for time, which may be outside
  // the range on screen, so those visits are read separately.
  const withTime = openDocs.flatMap((v) =>
    (v.changeRequests ?? []).filter((r) => !r.resolved && r.start).map((r) => r.start as Date),
  );
  const around = withTime.length
    ? await appointments
        .find({
          therapistId,
          holdsSlot: true,
          start: {
            $gte: new Date(Math.min(...withTime.map((d) => d.getTime())) - 86_400_000),
            $lt: new Date(Math.max(...withTime.map((d) => d.getTime())) + 86_400_000),
          },
        })
        .toArray()
    : [];
  const names = new Map(events.map((e) => [e.clientId, e.patient]));
  const missing = [...new Set(openDocs.map((v) => v.clientId.toHexString()))].filter(
    (id) => !names.has(id),
  );
  if (missing.length) {
    const { clients } = await collections();
    for (const c of await clients
      .find({ _id: { $in: missing.map((id) => new ObjectId(id)) } }, { projection: { name: 1 } })
      .toArray())
      names.set(c._id.toHexString(), c.name);
  }
  const requests: ScheduleRequestDto[] = openDocs.flatMap((v) =>
    (v.changeRequests ?? []).flatMap((r, index) => {
      // What the clinician asked scheduling for is theirs to follow up, not a request to answer.
      if (r.resolved || r.note.startsWith("Clinician:")) return [];
      const asked = r.start
        ? {
            start: r.start,
            end: r.end ?? new Date(r.start.getTime() + (v.end.getTime() - v.start.getTime())),
          }
        : null;
      const verdict = asked
        ? verdictFor(t, v, asked.start, asked.end, around, blocks, away, hours)
        : null;
      return [
        {
          appointmentId: v._id.toHexString(),
          index,
          patient: names.get(v.clientId.toHexString()) ?? "Patient",
          by: r.by ?? "Patient",
          kind: r.kind ?? "other",
          from: {
            start: v.start.toISOString(),
            end: v.end.toISOString(),
            setting: settingOfDoc(v),
          },
          to: {
            start: asked?.start.toISOString() ?? null,
            end: asked?.end.toISOString() ?? null,
            setting: settingFromRequest(r.setting),
          },
          reason: r.reason ?? r.note,
          fit: verdict?.fit ?? null,
          clashWith: verdict?.clashWith ?? null,
          at: r.at.toISOString(),
        },
      ];
    }),
  );

  const holidays: MyScheduleDto["holidays"] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const name = publicHoliday(d);
    if (name) holidays.push({ day: d, name });
  }
  return { from, to, events, blocks, away, holidays, hours, requests, pending };
}

/* ------------------------------------------------------------------ blocked time */

export const blockSchema = z.object({
  start: z.iso.datetime(),
  end: z.iso.datetime(),
  kind: z.enum(blockKinds),
  note: z.string().trim().max(200).default(""),
});

/** Sets time aside on the clinician's own schedule; nothing is booked into it afterwards. */
export async function addBlock(user: UserDoc, input: z.infer<typeof blockSchema>) {
  const therapistId = mine(user);
  const { therapists, appointments } = await collections();
  const t = await therapists.findOne({ _id: therapistId });
  if (!t) throw new UserFacingError("Clinician not found.", 404);
  const start = Date.parse(input.start);
  const end = Date.parse(input.end);
  const date = dayOf(start);
  if (end - start < 15 * 60_000)
    throw new UserFacingError("Blocked time is at least 15 minutes.", 400);
  if (dayOf(end - 1) !== date) throw new UserFacingError("Blocked time stays inside one day.", 400);
  const holiday = publicHoliday(date);
  if (holiday) throw new UserFacingError(`${holiday} is a public holiday.`, 409);
  const open = hoursFor(date, hoursOf(t));
  if (!open || minuteOf(start) < open.start || minuteOf(end - 1) >= open.end) {
    throw new UserFacingError("Blocked time stays inside your working hours.", 400);
  }
  const visits = await appointments
    .find({
      therapistId,
      holdsSlot: true,
      start: { $lt: new Date(end) },
      end: { $gt: new Date(start) },
    })
    .toArray();
  const clash = visits[0];
  if (clash) {
    throw new UserFacingError(
      `That overlaps ${clash.ref ?? "a booked visit"} (${slotLabel(clash.start)}).`,
      409,
    );
  }
  const existing = (t.blocks ?? []).find(
    (b) => !b.removedAt && b.start.getTime() < end && b.end.getTime() > start,
  );
  if (existing) {
    throw new UserFacingError(
      `That overlaps your ${existing.kind.toLowerCase()} block at ${slotLabel(existing.start)}.`,
      409,
    );
  }
  const leave = awayOf(t).find(
    (a) =>
      date >= a.from &&
      date <= a.to &&
      (a.startMin === null ||
        (minuteOf(start) < (a.endMin ?? 1440) && minuteOf(end - 1) >= a.startMin)),
  );
  if (leave) throw new UserFacingError("That falls in your leave.", 409);
  const block = {
    id: new ObjectId().toHexString(),
    start: new Date(start),
    end: new Date(end),
    kind: input.kind,
    note: input.note,
    createdAt: new Date(),
  };
  await therapists.updateOne({ _id: therapistId }, { $push: { blocks: block } });
  await audit(
    user,
    `Blocked ${slotLabel(block.start)} for ${input.kind.toLowerCase()}${input.note ? `: ${input.note}` : ""}`,
    null,
  );
  await publish([user._id], "care", {});
  return { id: block.id };
}

/** Takes blocked time back off. The record stays, marked removed, so the audit trail still reads. */
export async function removeBlock(user: UserDoc, id: string) {
  const therapistId = mine(user);
  const { therapists } = await collections();
  const t = await therapists.findOne({ _id: therapistId });
  const block = t?.blocks?.find((b) => b.id === id && !b.removedAt);
  if (!block) throw new UserFacingError("That blocked time isn't there any more.", 404);
  await therapists.updateOne(
    { _id: therapistId, "blocks.id": id },
    { $set: { "blocks.$.removedAt": new Date() } },
  );
  await audit(user, `Removed blocked time at ${slotLabel(block.start)}`, null);
  await publish([user._id], "care", {});
}

/* ------------------------------------------------------------------ requests */

export const requestDecisionSchema = z.object({
  appointmentId: z.string(),
  index: z.number().int().min(0),
  decision: z.enum(["accept", "decline", "to-scheduling"]),
  note: z.string().trim().max(400).default(""),
});

/** The clinician answers a patient's request to change a visit. Nothing moves without this. */
export async function decideRequest(user: UserDoc, input: z.infer<typeof requestDecisionSchema>) {
  const therapistId = mine(user);
  if (!ObjectId.isValid(input.appointmentId)) throw new UserFacingError("Visit not found.", 404);
  const { appointments, clients } = await collections();
  const id = new ObjectId(input.appointmentId);
  const v = await appointments.findOne({ _id: id });
  if (!v || !v.therapistId.equals(therapistId)) throw new UserFacingError("Visit not found.", 404);
  const r = v.changeRequests?.[input.index];
  if (!r || r.resolved) throw new UserFacingError("That request has already been answered.", 409);
  if (v.status !== "booked" && v.status !== "tentative")
    throw new UserFacingError("Only an upcoming visit can change.", 409);
  const c = await clients.findOne({ _id: v.clientId });
  const who = c?.name ?? "The patient";
  const set = (outcome: "Accepted" | "Declined" | "Sent to scheduling", note: string) => ({
    [`changeRequests.${input.index}.resolved`]: true,
    [`changeRequests.${input.index}.decision`]: {
      outcome,
      note,
      byName: user.name,
      at: new Date(),
    },
  });

  if (input.decision === "decline") {
    if (input.note.length < 3)
      throw new UserFacingError("Say why, so the patient hears it from you.", 400);
    await appointments.updateOne({ _id: id }, { $set: set("Declined", input.note) });
    if (c)
      await notify([c.userId], {
        title: "Your request to change a visit",
        body: `${user.name} can't change the visit on ${slotLabel(v.start)}: ${input.note}`,
        href: "/mobile/patient",
      });
    await audit(
      user,
      `Declined ${who}'s request to change ${v.ref ?? "a visit"}: ${input.note}`,
      v.clientId,
    );
  } else if (input.decision === "to-scheduling") {
    await appointments.updateOne({ _id: id }, { $set: set("Sent to scheduling", input.note) });
    await notify(await adminIds(), {
      title: `${user.name} passed a change request on ${v.ref ?? "a visit"} to scheduling`,
      body: r.reason ?? r.note,
      href: "/care/schedule",
    });
    await audit(
      user,
      `Sent ${who}'s request to change ${v.ref ?? "a visit"} to scheduling`,
      v.clientId,
    );
  } else if (r.kind === "time" && r.start) {
    // The visit moves only when the time is free, by the same code scheduling uses.
    const verdict = await fitOfRequest(therapistId, v, r.start, r.end);
    if (verdict.fit !== "free") {
      throw new UserFacingError(
        verdict.clashWith ? `That time isn't free: ${verdict.clashWith}.` : "That time isn't free.",
        409,
      );
    }
    await scheduleAction(user, id, {
      type: "move",
      start: r.start.toISOString(),
      expectedStart: v.start.toISOString(),
      reason: `Requested by ${r.by ?? "the patient"}`,
    });
    await appointments.updateOne({ _id: id }, { $set: set("Accepted", input.note) });
    await audit(
      user,
      `Accepted ${who}'s request to move ${v.ref ?? "a visit"} to ${slotLabel(r.start)}`,
      v.clientId,
    );
  } else if (r.kind === "setting" && r.setting) {
    if (r.setting !== "telehealth" && r.setting !== "home")
      throw new UserFacingError("Ask scheduling for that change.", 409);
    await setModality(user, id, {
      modality: r.setting === "telehealth" ? "Telehealth" : "In person",
    });
    await appointments.updateOne({ _id: id }, { $set: set("Accepted", input.note) });
  } else {
    throw new UserFacingError(
      "This request names no time or setting. Decline it, or send it to scheduling.",
      409,
    );
  }
  await publish([user._id], "care", { clientId: v.clientId.toHexString() });
}

/** Whether the time a patient asked for is free, read fresh at the moment the clinician answers. */
async function fitOfRequest(therapistId: ObjectId, v: AppointmentDoc, start: Date, end?: Date) {
  const { therapists, appointments } = await collections();
  const t = await therapists.findOne({ _id: therapistId });
  if (!t) throw new UserFacingError("Clinician not found.", 404);
  const to = end ?? new Date(start.getTime() + (v.end.getTime() - v.start.getTime()));
  const around = await appointments
    .find({
      therapistId,
      holdsSlot: true,
      start: { $lt: new Date(to.getTime() + 86_400_000) },
      end: { $gt: new Date(start.getTime() - 86_400_000) },
    })
    .toArray();
  return verdictFor(t, v, start, to, around, blocksOf(t), awayOf(t), hoursOf(t));
}

/**
 * The asked-for time against everything that takes the clinician's time: visits, blocked time,
 * leave and hours, then the same free-time check booking uses (travel buffers and the rest of
 * their load), so "free" here means a booking would go ahead.
 */
function verdictFor(
  t: TherapistDoc,
  v: AppointmentDoc,
  start: Date,
  end: Date,
  around: AppointmentDoc[],
  blocks: ScheduleBlockDto[],
  away: AwayDto[],
  hours: HoursDto[],
) {
  const own = v._id.toHexString();
  const first = fit(start.getTime(), end.getTime(), {
    events: around.map((o) => ({
      id: o._id.toHexString(),
      ref: o.ref ?? "Visit",
      patient: "",
      start: o.start.toISOString(),
      end: o.end.toISOString(),
      status: "Confirmed" as const,
    })),
    blocks,
    away,
    hours,
    ignoreId: own,
  });
  if (first.fit !== "free") return first;
  const minutes = (end.getTime() - start.getTime()) / 60_000;
  const others = around.filter((o) => !o._id.equals(v._id));
  if (!isSlotFree({ ...t, sessionMinutes: minutes }, start, others)) {
    return { fit: "clash" as const, clashWith: "Travel time or another commitment" };
  }
  return first;
}
