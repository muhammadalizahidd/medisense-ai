import "server-only";
import { ObjectId } from "mongodb";
import {
  clockLabel,
  isShortNotice,
  isoDay,
  nextBusinessDay,
  type CloseOffDto,
  type CloseOffInput,
} from "@/lib/live/close-off";
import { programOf } from "@/lib/live/program";
import { slotLabel, timeOfDay } from "@/lib/live/time";
import { billVisit } from "./billing";
import { createTask } from "./coord";
import { collections } from "./db";
import { needOfVisit, seriesLookup } from "./dto";
import { UserFacingError } from "./http";
import { adminIds, audit, notify, publish } from "./live";
import type { AppointmentDoc, UserDoc } from "./models";
import { partiesOf, visitFor } from "./visits";

async function load(user: UserDoc, id: ObjectId) {
  const { visit, actsFor } = await visitFor(user, id);
  if (actsFor === "client") throw new UserFacingError("Visit not found.", 404);
  return { visit, ...(await partiesOf(visit)) };
}

/** Where the plan stands without this visit: a missed one never moves the session number on. */
async function sessionOf(visit: AppointmentDoc) {
  if (!visit.seriesId) return null;
  const { appointments } = await collections();
  const series = await appointments.find({ seriesId: visit.seriesId }).toArray();
  const total = seriesLookup(series).get(visit._id.toHexString())?.total;
  if (!total) return null;
  const done = series.filter((v) => v.status === "completed" && !v._id.equals(visit._id)).length;
  return { current: Math.min(done + 1, total), total, left: total - done };
}

export async function closeOffDetail(user: UserDoc, id: ObjectId): Promise<CloseOffDto> {
  const { visit, client, therapist } = await load(user, id);
  const need = needOfVisit(client, visit);
  const emergency = client.emergencyContact;
  const contacts = [
    client.name,
    ...(emergency ? [`${emergency.name} (${emergency.relationship.toLowerCase()})`] : []),
    ...(client.contacts ?? [])
      .filter((c) => c.state !== "Revoked" && c.name !== emergency?.name)
      .map((c) => (c.relationship ? `${c.name} (${c.relationship.toLowerCase()})` : c.name)),
  ];
  const purpose = visit.purpose ?? "Treatment Session";
  return {
    id: visit._id.toHexString(),
    clientId: client._id.toHexString(),
    patient: client.name,
    therapist: therapist.name,
    discipline: visit.discipline,
    program: programOf(client.funding, client.dateOfBirth),
    purpose,
    setting:
      visit.modality === "Telehealth"
        ? "Telehealth"
        : (visit.site?.location ?? need?.location ?? "Home"),
    address: visit.site?.address || client.suburb,
    start: visit.start.toISOString(),
    minutes: Math.round((visit.end.getTime() - visit.start.getTime()) / 60_000),
    session: await sessionOf(visit),
    flags: (client.precautions ?? "")
      .split(";")
      .map((p) => p.trim())
      .filter(Boolean),
    arrivedAt: visit.checkIn?.at.toISOString() ?? null,
    phone: client.phone,
    contacts,
    attempts: (visit.contactLog ?? []).map((a) => ({ ...a, at: a.at.toISOString() })),
    isAssessment: /assessment/i.test(purpose),
  };
}

export async function closeOff(user: UserDoc, id: ObjectId, input: CloseOffInput) {
  const { appointments } = await collections();
  const { visit, client, therapist } = await load(user, id);
  if (visit.status !== "booked")
    throw new UserFacingError("This visit has already been recorded.", 409);
  if (visit.checkOut) throw new UserFacingError("This visit has already been delivered.", 409);
  const now = new Date();
  const when = slotLabel(visit.start);
  const href = `/care/${client._id.toHexString()}`;
  const changed = async () =>
    publish([...(await adminIds()), client.userId, therapist.userId], "care", {
      clientId: client._id.toHexString(),
    });

  if (input.action === "contact") {
    const attempt = {
      id: new ObjectId().toHexString(),
      kind: input.kind,
      at: now,
      result: input.result,
      text: input.text,
    };
    await appointments.updateOne({ _id: id }, { $push: { contactLog: attempt } });
    await audit(
      user,
      `${input.kind === "call" ? "Called" : "Sent an SMS to"} the patient about the visit on ${when}`,
      client._id,
    );
    await changed();
    return { ok: true };
  }

  const save = async (set: Partial<AppointmentDoc>) => {
    const done = await appointments.updateOne({ _id: id, status: "booked" }, { $set: set });
    if (done.modifiedCount !== 1) throw new UserFacingError("This visit has already changed.", 409);
  };
  const admins = (await adminIds()).filter((a) => !a.equals(user._id));

  if (input.action === "dna") {
    if (visit.start > now) throw new UserFacingError("This visit hasn't started yet.", 409);
    const tried = (visit.contactLog ?? []).filter((a) => input.contactIds.includes(a.id));
    const attempts =
      tried
        .map((a) => `${a.kind === "call" ? "Call" : "SMS"} ${timeOfDay(a.at)}, ${a.result}`)
        .join("; ") || "None recorded";
    await save({
      status: "no-show",
      holdsSlot: false,
      cancellation: {
        by: "client",
        reason: input.reason,
        noticeHours: 0,
        chargeable: true,
        actorName: user.name,
        at: now,
      },
      noShow: { attempts, concern: input.safety, byName: user.name, at: now },
      closeOff: {
        note: input.note,
        arrived: input.arrived,
        waitedMinutes: input.waitedMinutes,
        left: input.left,
        byName: user.name,
        at: now,
      },
    });
    const missed = await appointments.findOne({ _id: id });
    if (missed) await billVisit(missed, "cancellation");

    const first = client.name.split(" ")[0];
    const task = (title: string, instructions: string, urgent: boolean) =>
      createTask(user, {
        title,
        category: urgent ? "Safety Review" : "Care Coordination",
        clientId: client._id.toHexString(),
        needId: needOfVisit(client, visit)?.id ?? "",
        assigneeId: user._id.toHexString(),
        priority: urgent ? "Urgent" : "Normal",
        dueAt: `${nextBusinessDay(now)}T17:00:00+10:00`,
        noDue: false,
        reminder: "None",
        visibility: "Care Team",
        instructions,
        checklist: [],
        open: true,
        urgentDetail: urgent ? "Safety concern at a visit; Clinical Lead to know today." : "",
      });
    if (input.rebookTask && user.role === "therapist") {
      await task(
        `Call ${first} to rebook`,
        `Did not attend the visit on ${when} (${input.reason}). Call to arrange a new time.`,
        false,
      );
    }
    if (input.safety) {
      if (user.role === "therapist") {
        await task(
          `Incident report: visit to ${first} on ${when}`,
          `Write the incident report. ${input.note}`,
          true,
        );
      }
      await notify(admins, {
        title: `Safety concern: ${client.name}`,
        body: `${user.name} raised a safety concern about the visit on ${when}.`,
        href,
      });
    }
    if (input.tellAdmin) {
      await notify(admins, {
        title: `Did not attend: ${client.name}`,
        body: `${visit.discipline} with ${therapist.name}, ${when}. ${input.reason}. Left at ${clockLabel(input.left)}. Please review.`,
        href,
      });
    }
    const last = await appointments
      .find({
        clientId: client._id,
        start: { $lte: now },
        status: { $in: ["completed", "no-show"] },
      })
      .sort({ start: -1 })
      .limit(2)
      .toArray();
    if (last.length === 2 && last.every((v) => v.status === "no-show")) {
      await notify(admins, {
        title: `Two missed visits in a row: ${client.name}`,
        body: "Please check in with the family.",
        href,
      });
    }
    await audit(
      user,
      `Recorded the visit on ${when} as did not attend (${input.reason.toLowerCase()}). ${input.note}`,
      client._id,
    );
    await changed();
    return { ok: true };
  }

  const told = new Date(`${input.toldOn}:00+10:00`);
  if (Number.isNaN(told.getTime()) || told.getTime() > now.getTime() + 60_000)
    throw new UserFacingError("“Told on” can't be in the future.", 400);
  if (told >= visit.start)
    throw new UserFacingError("If nobody told us beforehand, record Did not attend.", 409);
  const short = isShortNotice(input.by, told, visit.start);
  const by = input.by === "family" ? "client" : "medisense";
  await save({
    status: short ? "late-cancelled" : "cancelled",
    holdsSlot: false,
    cancellation: {
      by,
      reason: input.reason,
      noticeHours: Math.max(0, Math.floor((visit.start.getTime() - told.getTime()) / 3_600_000)),
      chargeable: short,
      actorName: user.name,
      at: now,
    },
    closeOff: {
      note: input.note,
      how: input.by === "me" ? null : input.how,
      toldOn: told,
      toldBy: input.by === "family" ? input.toldBy : "",
      prefers: input.prefers,
      byName: user.name,
      at: now,
    },
  });
  if (short) {
    const charged = await appointments.findOne({ _id: id });
    if (charged) await billVisit(charged, "cancellation");
  }
  const rebook = input.askAdmin || input.by === "me";
  await notify(admins, {
    title: `${rebook ? "Please rebook" : "Visit cancelled"}: ${client.name}`,
    body: [
      `${visit.discipline} with ${therapist.name}, ${when}. ${input.reason}.`,
      short && "Short notice.",
      input.by === "me" && "Please tell the family.",
      input.prefers && `Preferred: ${input.prefers}.`,
    ]
      .filter(Boolean)
      .join(" "),
    href,
  });
  await audit(
    user,
    `Cancelled ${visit.discipline} visit ${when} (${input.by === "me" ? "therapist" : by === "client" ? "patient side" : "Medisense"}, told ${isoDay(told)}). ${input.note}`,
    client._id,
  );
  await changed();
  return { ok: true };
}
