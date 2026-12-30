import "server-only";
import { loadsSamples } from "./sample-data";
import { Binary, ObjectId } from "mongodb";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { collections } from "./db";
import { serverLog } from "./log";
import type { AppointmentDoc, DirectChatDoc, MessageDoc, UserDoc } from "./models";

const FLAG = "messages-screen-seed";
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

type Line = {
  mine?: boolean;
  text: string;
  /** Minutes ago. */
  ago: number;
  unread?: boolean;
  pdf?: string;
};

/**
 * Sample conversations for the demo therapist's Messages screen: family, coordinators and team,
 * added once. Real patients' chats that already hold messages are left as they are.
 */
export async function ensureMessagesSeed(user: UserDoc) {
  if (!loadsSamples()) return;
  if (user.email !== "sarah.thompson@medisense.test" || !user.therapistId) return;
  await once(FLAG, () => addChats(user, user.therapistId!));
  await once(`${FLAG}-request`, () => addChangeRequest(user.therapistId!));
}

/** Runs a step one time only. Claimed first, so two requests together don't both do it. */
async function once(flag: string, step: () => Promise<void>) {
  const { db } = await collections();
  const flags = db.collection<{ _id: string; at: Date }>("settings");
  if (await flags.findOne({ _id: flag })) return;
  try {
    await flags.insertOne({ _id: flag, at: new Date() });
  } catch {
    return;
  }
  await step();
}

async function addChats(user: UserDoc, therapistId: ObjectId) {
  const db = await collections();
  const clients = await db.clients
    .find({ needs: { $elemMatch: { therapistId, status: "assigned" } }, discharged: null })
    .toArray();
  const patient = (name: string) => clients.find((c) => c.name === name);
  const files = db.db.collection<{ _id: ObjectId }>("messageFiles");
  const pdf = await readFile(
    join(process.cwd(), "public", "demo-media", "home-program-meal-prep.pdf"),
  ).catch(() => null);

  async function write(conversationId: ObjectId, other: ObjectId, lines: Line[]) {
    const docs: MessageDoc[] = [];
    for (const l of lines) {
      let attachment: MessageDoc["attachment"] = null;
      if (l.pdf && pdf) {
        const fileId = new ObjectId();
        await files.insertOne({
          _id: fileId,
          conversationId,
          name: l.pdf,
          mime: "application/pdf",
          data: new Binary(pdf),
          createdAt: new Date(),
        } as never);
        attachment = {
          kind: "document",
          name: l.pdf,
          url: `/api/conversations/${conversationId.toHexString()}/files/${fileId.toHexString()}`,
          mime: "application/pdf",
          size: pdf.length,
        };
      }
      docs.push({
        _id: new ObjectId(),
        conversationId,
        senderId: l.mine ? user._id : other,
        body: l.text,
        createdAt: new Date(Date.now() - l.ago * MIN),
        readBy: l.unread ? [other] : [user._id, other],
        ...(attachment ? { attachment } : {}),
      });
    }
    await db.messages.insertMany(docs);
    const last = docs.at(-1)!;
    return { body: last.body, senderId: last.senderId, at: last.createdAt };
  }

  async function direct(
    pairKey: string,
    fields: Pick<DirectChatDoc, "memberIds" | "clientId" | "contact">,
    other: ObjectId,
    lines: Line[],
  ) {
    if (await db.directChats.findOne({ pairKey })) return;
    const _id = new ObjectId();
    const lastMessage = await write(_id, other, lines);
    await db.directChats.insertOne({
      _id,
      pairKey,
      startedBy: user._id,
      createdAt: new Date(Date.now() - 6 * DAY),
      lastMessage,
      ...fields,
    });
  }

  /** A family member or coordinator without an account, taken from the patient's own contacts. */
  async function contact(
    patientName: string,
    match: RegExp,
    kind: "family" | "coordinator",
    lines: Line[],
  ) {
    const c = patient(patientName);
    const k = c?.contacts?.find((x) => match.test(`${x.role} ${x.relationship}`));
    if (!c || !k) return;
    // Their messages carry an id of their own: nobody signs in as them.
    const them = new ObjectId();
    await direct(
      `${user._id.toHexString()}:contact:${c._id.toHexString()}:${k.id}`,
      {
        memberIds: [user._id],
        clientId: c._id,
        contact: {
          name: k.name,
          kind,
          relation: k.relationship || k.role,
          phone: k.phone || null,
        },
      },
      them,
      lines,
    );
  }

  await contact("Harper Nguyen", /nominee|parent|daughter|mother/i, "family", [
    {
      mine: true,
      ago: 5 * 24 * 60,
      text: "Hi Linh, here are Harper's two home exercises for the weekend. 10 minutes each day is plenty.",
    },
    { mine: true, ago: 5 * 24 * 60 - 1, text: "", pdf: "Home program - week 8.pdf" },
    { ago: 5 * 24 * 60 - 50, text: "Thank you! The step-ups went well." },
    {
      ago: 42,
      unread: true,
      text: "Hi Sarah, Harper has a cold. Can we do the next visit by telehealth? Fine to do the exercises, just a runny nose.",
    },
    { ago: 41, unread: true, text: "Same time is good for us." },
  ]);
  await contact("Harper Nguyen", /coordinator/i, "coordinator", [
    {
      ago: 26 * 60,
      unread: true,
      text: "Plan dates attached to our records. Can you please confirm the review week?",
    },
  ]);
  await contact("Alex Chen", /coordinator/i, "coordinator", [
    { ago: 28 * 60, text: "Is the equipment trial booked?" },
  ]);
  await contact("Noah Bennett", /parent|mother/i, "family", [
    { mine: true, ago: 4 * 24 * 60, text: "How is the visual schedule going at home?" },
    { ago: 4 * 24 * 60 - 90, text: "Thanks! The visual schedule is working really well." },
  ]);

  const staff = await db.users
    .find({ role: { $in: ["therapist", "admin"] }, disabled: { $ne: true } })
    .toArray();
  const harper = patient("Harper Nguyen");
  const teamId = harper?.needs.find(
    (n) => n.therapistId && !n.therapistId.equals(therapistId),
  )?.therapistId;
  const colleague =
    staff.find((u) => teamId && u.therapistId?.equals(teamId)) ??
    staff.find((u) => u.role === "therapist" && !u._id.equals(user._id));
  const admin = staff.find((u) => u.role === "admin");
  const team = async (other: UserDoc, clientId: ObjectId | null, lines: Line[]) => {
    const memberIds = [user._id, other._id];
    const pairKey = memberIds
      .map((m) => m.toHexString())
      .sort()
      .join(":");
    await direct(pairKey, { memberIds, clientId }, other._id, lines);
  };
  if (colleague)
    await team(colleague, harper?._id ?? null, [
      { mine: true, ago: 4 * 24 * 60 + 30, text: "Can you keep an eye on standing balance?" },
      { ago: 4 * 24 * 60, text: "Agreed, I'll focus on standing balance this fortnight." },
    ]);
  if (admin)
    await team(admin, null, [
      { ago: 6 * 24 * 60, text: "Leah Park's assessment is confirmed for tomorrow morning." },
    ]);

  serverLog("Added sample conversations for the Messages screen.");
}

/**
 * The family's request on a real visit, so it can be accepted from the chat: a home visit a week
 * after Harper's latest one, asked to be moved to telehealth.
 */
async function addChangeRequest(therapistId: ObjectId) {
  const db = await collections();
  const harper = await db.clients.findOne({
    name: "Harper Nguyen",
    needs: { $elemMatch: { therapistId } },
  });
  if (!harper) return;
  const latest = await db.appointments.findOne(
    { clientId: harper._id, therapistId, holdsSlot: true },
    { sort: { start: -1 } },
  );
  if (!latest) return;
  const week = 7 * DAY;
  const from = Math.max(latest.start.getTime(), Date.now());
  const start = new Date(latest.start.getTime());
  while (start.getTime() <= from) start.setTime(start.getTime() + week);
  await db.appointments.insertOne({
    _id: new ObjectId(),
    therapistId,
    clientId: harper._id,
    discipline: latest.discipline,
    start,
    end: new Date(start.getTime() + (latest.end.getTime() - latest.start.getTime())),
    status: "booked",
    holdsSlot: true,
    modality: "In person",
    seriesId: latest.seriesId ?? null,
    planId: latest.planId ?? null,
    needId: latest.needId ?? null,
    purpose: latest.purpose ?? null,
    changeRequests: [
      {
        at: new Date(Date.now() - 41 * MIN),
        note: "Please make this a telehealth visit.",
        resolved: false,
        kind: "setting",
        setting: "telehealth",
        by: "Linh (family)",
      },
    ],
    demo: true,
    createdAt: new Date(),
  } as AppointmentDoc);
}
