import "server-only";
import { Binary, ObjectId } from "mongodb";
import { z } from "zod";
import { generateJson } from "@/lib/ai/engine";
import { rethrowDisabled } from "@/lib/ai/types";
import {
  FILE_TYPES,
  MAX_FILE_BYTES,
  type SuggestionDto,
  type ThreadContextDto,
  type ThreadDto,
  type ThreadKind,
  type ThreadPersonDto,
  type ThreadVisitDto,
} from "@/lib/live/messages";
import { programOf } from "@/lib/live/program";
import { ageLabel, slotLabel } from "@/lib/live/time";
import { myConversation, sendMessage } from "./chat";
import { taskCol } from "./coord";
import { collections } from "./db";
import { seriesLookup } from "./dto";
import { UserFacingError } from "./http";
import { audit } from "./live";
import type { AppointmentDoc, ClientDoc, DirectChatDoc, GoalDoc, UserDoc } from "./models";

const GONE = ["cancelled", "late-cancelled", "rescheduled"] as const;
/** Only what a chat needs: funding stream for the program tag, never budgets or invoices. */
const CLIENT_FIELDS = {
  name: 1,
  mrn: 1,
  dateOfBirth: 1,
  suburb: 1,
  funding: 1,
  needs: 1,
  contacts: 1,
  profile: 1,
  userId: 1,
  phone: 1,
} as const;

async function myTherapist(user: UserDoc) {
  const { therapists } = await collections();
  const t = user.therapistId ? await therapists.findOne({ _id: user.therapistId }) : null;
  if (!t) throw new UserFacingError("No therapist profile is linked to this account.", 404);
  return t;
}

const first = (name: string) => name.split(" ")[0] ?? name;

/** "Plan nominee · Mum" reads better as the contact's own relationship when one is recorded. */
const contactKind = (role: string): "family" | "coordinator" =>
  /coordinator|manager|plan(?!\s*nominee)/i.test(role) ? "coordinator" : "family";

async function myClients(user: UserDoc) {
  const t = await myTherapist(user);
  const { clients } = await collections();
  return clients
    .find(
      { needs: { $elemMatch: { therapistId: t._id, status: "assigned" } }, discharged: null },
      { projection: CLIENT_FIELDS },
    )
    .toArray();
}

export async function inbox(user: UserDoc): Promise<ThreadDto[]> {
  const db = await collections();
  await myTherapist(user);
  const [care, directs] = await Promise.all([
    db.conversations.find({ memberIds: user._id }).toArray(),
    db.directChats.find({ memberIds: user._id }).toArray(),
  ]);
  const otherId = (d: DirectChatDoc) => d.memberIds.find((m) => !m.equals(user._id));
  const clientIds = [
    ...care.map((c) => c.clientId),
    ...directs.flatMap((d) => (d.clientId ? [d.clientId] : [])),
  ];
  const [clients, others, unread] = await Promise.all([
    db.clients.find({ _id: { $in: clientIds } }, { projection: CLIENT_FIELDS }).toArray(),
    db.users.find({ _id: { $in: directs.flatMap((d) => otherId(d) ?? []) } }).toArray(),
    db.messages
      .aggregate<{ _id: ObjectId; count: number }>([
        {
          $match: {
            conversationId: { $in: [...care, ...directs].map((c) => c._id) },
            senderId: { $ne: user._id },
            readBy: { $ne: user._id },
          },
        },
        { $group: { _id: "$conversationId", count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);
  // A question stays waiting until it has a reply, even once it has been read.
  const spoke = await db.messages
    .aggregate<{ _id: ObjectId; mine: Date | null; asked: Date | null }>([
      { $match: { conversationId: { $in: [...care, ...directs].map((c) => c._id) } } },
      {
        $group: {
          _id: "$conversationId",
          mine: { $max: { $cond: [{ $eq: ["$senderId", user._id] }, "$createdAt", null] } },
          asked: {
            $max: {
              $cond: [
                {
                  $and: [
                    { $ne: ["$senderId", user._id] },
                    { $regexMatch: { input: "$body", regex: "[?]" } },
                  ],
                },
                "$createdAt",
                null,
              ],
            },
          },
        },
      },
    ])
    .toArray();
  const waiting = new Set(
    spoke.filter((s) => s.asked && (!s.mine || s.asked > s.mine)).map((s) => s._id.toHexString()),
  );
  const therapists = await db.therapists
    .find({ _id: { $in: others.flatMap((o) => o.therapistId ?? []) } })
    .toArray();
  const clientBy = new Map(clients.map((c) => [c._id.toHexString(), c]));
  const otherBy = new Map(others.map((o) => [o._id.toHexString(), o]));
  const therapistBy = new Map(therapists.map((t) => [t._id.toHexString(), t]));
  const unreadBy = new Map(unread.map((u) => [u._id.toHexString(), u.count]));

  function row(
    chat: { _id: ObjectId; lastMessage: DirectChatDoc["lastMessage"]; createdAt: Date },
    rest: Pick<ThreadDto, "kind" | "name" | "link" | "clientId" | "onApp" | "phone">,
  ) {
    const id = chat._id.toHexString();
    const last = chat.lastMessage;
    const lastMine = Boolean(last?.senderId.equals(user._id));
    const count = unreadBy.get(id) ?? 0;
    const dto: ThreadDto = {
      id,
      ...rest,
      lastMessage: last?.body ?? null,
      lastAt: last?.at.toISOString() ?? null,
      lastMine,
      unread: count,
      needsReply: count > 0 || waiting.has(id),
    };
    return { at: (last?.at ?? chat.createdAt).getTime(), dto };
  }

  const rows = [
    ...care.map((c) => {
      const client = clientBy.get(c.clientId.toHexString());
      return row(c, {
        kind: "patient",
        name: client?.name ?? "Patient",
        link: client ? `Patient · ${programOf(client.funding, client.dateOfBirth)}` : "Patient",
        clientId: c.clientId.toHexString(),
        onApp: true,
        phone: client?.phone ?? null,
      });
    }),
    ...directs.map((d) => {
      const client = d.clientId ? clientBy.get(d.clientId.toHexString()) : undefined;
      const about = client ? first(client.name) : "";
      if (d.contact) {
        const { contact } = d;
        const program = client ? programOf(client.funding, client.dateOfBirth) : "";
        return row(d, {
          kind: contact.kind,
          name: contact.name,
          link:
            contact.kind === "family"
              ? [`${contact.relation} of ${about}`, program].filter(Boolean).join(" · ")
              : [contact.relation, client?.name].filter(Boolean).join(" · "),
          clientId: client?._id.toHexString() ?? null,
          onApp: false,
          phone: contact.phone,
        });
      }
      const other = otherBy.get(otherId(d)?.toHexString() ?? "");
      const t = other?.therapistId ? therapistBy.get(other.therapistId.toHexString()) : undefined;
      const job = t?.discipline ?? other?.staffRoles?.join(", ") ?? "Team";
      return row(d, {
        kind: "team",
        name: other?.name ?? "Team member",
        link: client ? `${job} · ${about}'s team` : job,
        clientId: client?._id.toHexString() ?? null,
        onApp: true,
        phone: null,
      });
    }),
  ];
  return rows.sort((a, b) => b.at - a.at).map((r) => r.dto);
}

/* ------------------------------------------------------------ new chats */

/** Who this therapist may start a chat with: their patients, those patients' people, and staff. */
export async function people(user: UserDoc): Promise<ThreadPersonDto[]> {
  const db = await collections();
  const clients = await myClients(user);
  const [care, directs] = await Promise.all([
    db.conversations.find({ memberIds: user._id }).toArray(),
    db.directChats.find({ memberIds: user._id }).toArray(),
  ]);
  const careBy = new Map(care.map((c) => [c.clientId.toHexString(), c._id.toHexString()]));
  const teamIds = clients.flatMap((c) => c.needs.flatMap((n) => n.therapistId ?? []));
  const staff = await db.users
    .find({
      _id: { $ne: user._id },
      disabled: { $ne: true },
      $or: [{ role: "admin" }, { therapistId: { $in: teamIds } }],
    })
    .toArray();
  const patientUsers = await db.users
    .find(
      { _id: { $in: clients.map((c) => c.userId) }, passwordHash: { $ne: null } },
      { projection: { _id: 1 } },
    )
    .toArray();
  const signedUp = new Set(patientUsers.map((u) => u._id.toHexString()));
  const out: ThreadPersonDto[] = [];
  for (const c of clients) {
    const id = c._id.toHexString();
    const conversationId = careBy.get(id) ?? null;
    if (conversationId || signedUp.has(c.userId.toHexString()))
      out.push({
        key: `patient:${id}`,
        name: c.name,
        kind: "patient",
        detail: `Patient · ${c.suburb || "no suburb"}`,
        conversationId,
      });
    for (const k of c.contacts ?? []) {
      if (k.revoked || k.contactAllowed === false) continue;
      const chat = directs.find((d) => d.clientId?.equals(c._id) && d.contact?.name === k.name);
      out.push({
        key: `contact:${id}:${k.id}`,
        name: k.name,
        kind: contactKind(k.role),
        detail: `${k.relationship || k.role} · ${c.name}`,
        conversationId: chat?._id.toHexString() ?? null,
      });
    }
  }
  for (const s of staff) {
    const chat = directs.find((d) => !d.contact && d.memberIds.some((m) => m.equals(s._id)));
    out.push({
      key: `staff:${s._id.toHexString()}`,
      name: s.name,
      kind: "team",
      detail: s.role === "therapist" ? "Therapist" : s.staffRoles?.join(", ") || "Office staff",
      conversationId: chat?._id.toHexString() ?? null,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export const startThreadSchema = z.object({ key: z.string().max(120) });

export async function startThread(user: UserDoc, key: string) {
  const person = (await people(user)).find((p) => p.key === key);
  if (!person) throw new UserFacingError("That person can't be messaged.", 404);
  if (person.conversationId) return { id: person.conversationId };
  const db = await collections();
  const now = new Date();
  const [type, id = "", contactId] = key.split(":");

  if (type === "patient") {
    const t = await myTherapist(user);
    const client = await db.clients.findOne({ _id: new ObjectId(id) });
    if (!client) throw new UserFacingError("Patient not found.", 404);
    const chat = await db.conversations.findOneAndUpdate(
      { clientId: client._id, therapistId: t._id },
      {
        $setOnInsert: {
          _id: new ObjectId(),
          memberIds: [client.userId, user._id],
          lastMessage: null,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    return { id: chat!._id.toHexString() };
  }

  const base = { startedBy: user._id, lastMessage: null, createdAt: now };
  let pairKey: string;
  let fields: Omit<DirectChatDoc, "_id" | "pairKey" | keyof typeof base>;
  if (type === "contact") {
    const client = await db.clients.findOne({ _id: new ObjectId(id) });
    const k = client?.contacts?.find((x) => x.id === contactId);
    if (!client || !k) throw new UserFacingError("Contact not found.", 404);
    pairKey = `${user._id.toHexString()}:contact:${id}:${k.id}`;
    fields = {
      memberIds: [user._id],
      clientId: client._id,
      contact: {
        name: k.name,
        kind: contactKind(k.role),
        relation: k.relationship || k.role,
        phone: k.phone || null,
      },
    };
  } else {
    const memberIds = [user._id, new ObjectId(id)];
    pairKey = memberIds
      .map((m) => m.toHexString())
      .sort()
      .join(":");
    fields = { memberIds };
  }
  const chat = await db.directChats.findOneAndUpdate(
    { pairKey },
    { $setOnInsert: { _id: new ObjectId(), ...base, ...fields } },
    { upsert: true, returnDocument: "after" },
  );
  return { id: chat!._id.toHexString() };
}

/* ------------------------------------------------------------ the panel */

/** The patient a conversation of this person's is about, if any. */
async function chatPatient(user: UserDoc, id: ObjectId) {
  await myConversation(user, id);
  const db = await collections();
  const care = await db.conversations.findOne({ _id: id });
  const direct = care ? null : await db.directChats.findOne({ _id: id });
  const clientId = care?.clientId ?? direct?.clientId ?? null;
  const client = clientId
    ? await db.clients.findOne({ _id: clientId }, { projection: CLIENT_FIELDS })
    : null;
  return { client, contact: direct?.contact ?? null };
}

const settingOf = (a: AppointmentDoc, client: ClientDoc) => {
  if (a.modality === "Telehealth") return "Telehealth";
  return a.site?.location ?? client.needs.find((n) => n.id === a.needId)?.location ?? "Home";
};

const openRequest = (v: AppointmentDoc) =>
  (v.changeRequests ?? []).findIndex(
    (r) => !r.resolved && r.by !== "Clinician" && !r.note.startsWith("Clinician:"),
  );

async function nextVisit(therapistId: ObjectId, client: ClientDoc): Promise<ThreadVisitDto | null> {
  const { appointments } = await collections();
  const visits = await appointments
    .find({ therapistId, clientId: client._id, status: { $nin: [...GONE] } })
    .sort({ start: 1 })
    .toArray();
  const upcoming = visits.filter((v) => v.holdsSlot && v.end > new Date());
  // A visit with an open request comes first, so it can be answered from the chat.
  const next = upcoming.find((v) => openRequest(v) >= 0) ?? upcoming[0];
  if (!next) return null;
  const series = seriesLookup(visits).get(next._id.toHexString());
  const index = openRequest(next);
  const r = next.changeRequests?.[index];
  const setting = settingOf(next, client);
  let request: ThreadVisitDto["request"] = null;
  if (r) {
    const target =
      r.kind === "setting" && r.setting
        ? r.setting === "telehealth"
          ? "Telehealth"
          : "Home"
        : r.kind === "time" && r.start
          ? slotLabel(r.start)
          : null;
    request = {
      index,
      by: r.by ?? "Patient",
      target,
      summary: target
        ? r.kind === "setting"
          ? `${setting} → ${target} · same time`
          : `New time: ${target}`
        : r.note,
    };
  }
  return {
    id: next._id.toHexString(),
    at: next.start.toISOString(),
    setting,
    index: series?.index ?? null,
    total: series?.total ?? null,
    request,
  };
}

/** Progress in the goal's own unit: a share when its values are numbers, otherwise words. */
function goalRow(g: GoalDoc) {
  const [base, target, now] = [g.baseline, g.target, g.current].map((v) => Number.parseFloat(v));
  const numeric = [base, target, now].every((n) => Number.isFinite(n)) && target !== base;
  const share = numeric
    ? Math.max(0, Math.min(1, (now! - base!) / (target! - base!)))
    : g.status === "Achieved"
      ? 1
      : null;
  const unit = /\((.+)\)/.exec(g.measure)?.[1] ?? "";
  return {
    id: g.id,
    label: g.description,
    share,
    progress: numeric
      ? `${g.baseline} → ${g.current} of ${g.target} ${unit}`.trim()
      : g.status === "Achieved"
        ? "Achieved"
        : `${g.current || g.baseline} → ${g.target}`,
  };
}

export async function threadContext(user: UserDoc, id: ObjectId): Promise<ThreadContextDto> {
  const t = await myTherapist(user);
  const { client, contact } = await chatPatient(user, id);
  const empty: ThreadContextDto = {
    patient: null,
    contactMode: null,
    visit: null,
    plan: null,
    followUps: [],
    people: [],
  };
  if (!client) return empty;
  const db = await collections();
  const teamIds = client.needs.flatMap((n) =>
    n.therapistId && !n.therapistId.equals(t._id) ? [n.therapistId] : [],
  );
  const [visit, plan, tasks, team] = await Promise.all([
    nextVisit(t._id, client),
    db.plans.findOne(
      {
        clientId: client._id,
        therapistId: t._id,
        status: { $in: ["Active", "Under Review", "Revised"] },
      },
      { sort: { createdAt: -1 } },
    ),
    (await taskCol())
      .find({
        clientId: client._id,
        assigneeId: user._id,
        status: { $nin: ["Completed", "Cancelled"] },
      })
      .sort({ dueAt: 1 })
      .limit(4)
      .toArray(),
    db.therapists.find({ _id: { $in: teamIds } }).toArray(),
  ]);
  const mine = client.needs.find((n) => n.therapistId?.equals(t._id));
  return {
    patient: {
      id: client._id.toHexString(),
      name: client.name,
      age: ageLabel(client.dateOfBirth) ?? "",
      mrn: client.mrn ?? "",
      suburb: client.suburb,
      program: programOf(client.funding, client.dateOfBirth),
      therapy: mine?.support ?? t.discipline,
    },
    contactMode: contact ? null : client.profile?.contactMode || null,
    visit,
    plan: plan
      ? {
          id: plan._id.toHexString(),
          label: `Plan v${plan.version}`,
          goals: plan.goals.slice(0, 4).map(goalRow),
        }
      : null,
    followUps: tasks.map((x) => ({
      id: x._id.toHexString(),
      title: x.title,
      dueAt: x.dueAt?.toISOString() ?? null,
    })),
    people: [
      ...(client.contacts ?? [])
        .filter((k) => !k.revoked)
        .map((k) => ({
          name: k.name,
          role: k.relationship || k.role,
          kind: contactKind(k.role),
        })),
      ...team.map((x) => ({
        name: x.name,
        role: `${x.discipline} · same team`,
        kind: "team" as ThreadKind,
      })),
    ],
  };
}

/* ------------------------------------------------------------ files */

type MessageFile = {
  _id: ObjectId;
  conversationId: ObjectId;
  name: string;
  mime: string;
  data: Binary;
  createdAt: Date;
};

async function files() {
  const { db } = await collections();
  return db.collection<MessageFile>("messageFiles");
}

export async function sendFile(user: UserDoc, id: ObjectId, file: File, body: string) {
  await myConversation(user, id);
  if (!FILE_TYPES.includes(file.type))
    throw new UserFacingError("Attach a PDF or a PNG, JPG or WebP picture.");
  if (file.size > MAX_FILE_BYTES) throw new UserFacingError("Files can be up to 5 MB.");
  const fileId = new ObjectId();
  const name = file.name.slice(0, 120) || "file";
  await (
    await files()
  ).insertOne({
    _id: fileId,
    conversationId: id,
    name,
    mime: file.type,
    data: new Binary(Buffer.from(await file.arrayBuffer())),
    createdAt: new Date(),
  });
  return sendMessage(user, id, body.trim().slice(0, 2000), {
    kind: file.type === "application/pdf" ? "document" : "image",
    name,
    url: `/api/conversations/${id.toHexString()}/files/${fileId.toHexString()}`,
    mime: file.type,
    size: file.size,
  });
}

export async function readFile(user: UserDoc, id: ObjectId, fileId: ObjectId) {
  await myConversation(user, id);
  const file = await (await files()).findOne({ _id: fileId, conversationId: id });
  if (!file) throw new UserFacingError("File not found.", 404);
  return file;
}

/* ------------------------------------------------------------ AI */

/** The last messages as plain lines, plus the few facts a reply may rely on. */
async function transcript(user: UserDoc, id: ObjectId) {
  const t = await myTherapist(user);
  const { client, contact } = await chatPatient(user, id);
  const db = await collections();
  const rows = (
    await db.messages.find({ conversationId: id }).sort({ createdAt: -1 }).limit(20).toArray()
  ).reverse();
  const visit = client ? await nextVisit(t._id, client) : null;
  const facts = [
    `Therapist: ${user.name}`,
    contact ? `Writing with: ${contact.name} (${contact.relation})` : "",
    client ? `Patient: ${client.name}` : "",
    visit ? `Next visit: ${slotLabel(visit.at)}, currently ${visit.setting}` : "",
  ].filter(Boolean);
  const lines = rows.map(
    (m) =>
      `${m.senderId.equals(user._id) ? "Therapist" : "Them"} (${slotLabel(m.createdAt)}): ${m.body || `[file: ${m.attachment?.name ?? ""}]`}`,
  );
  return { text: `${facts.join("\n")}\n\nConversation:\n${lines.join("\n")}`, client, visit, rows };
}

const replyShape = z.object({
  reply: z.string().min(1),
  change: z.enum(["telehealth", "home", "none"]),
});

export async function suggestReply(user: UserDoc, id: ObjectId): Promise<SuggestionDto> {
  const { text, client, visit, rows } = await transcript(user, id);
  if (!rows.length) throw new UserFacingError("There's nothing to reply to yet.");
  const out = await generateJson("message-reply", {
    system:
      "You draft a short reply for an allied health therapist in Australia to check, edit and send. Plain Australian English, warm and direct, at most 60 words. Say 'patient', never 'client'. No diagnosis, clinical advice, money, invoices or prices. Do not invent times, links or facts. Set change to 'telehealth' or 'home' only when the latest messages ask to switch the next visit to that setting and the reply agrees to it; then write the reply as confirming the change. Otherwise 'none'.",
    user: text,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["reply", "change"],
      properties: {
        reply: { type: "string" },
        change: { type: "string", enum: ["telehealth", "home", "none"] },
      },
    },
    schemaName: "message_reply",
    maxTokens: 600,
  });
  let parsed: z.infer<typeof replyShape>;
  try {
    parsed = replyShape.parse(JSON.parse(out.text));
  } catch (error) {
    rethrowDisabled(error);
    throw new UserFacingError("The draft couldn't be written. Try again.");
  }
  await audit(user, "Drafted a message reply with AI", client?._id ?? null);
  const current = visit?.setting === "Telehealth" ? "telehealth" : "home";
  return {
    reply: parsed.reply.trim(),
    change: visit && parsed.change !== "none" && parsed.change !== current ? parsed.change : null,
  };
}

const summaryShape = z.object({ points: z.array(z.string()).min(1).max(6) });

export async function summarise(user: UserDoc, id: ObjectId) {
  const { text, client, rows } = await transcript(user, id);
  if (!rows.length) throw new UserFacingError("There's nothing to summarise yet.");
  const out = await generateJson("message-summary", {
    system:
      "Summarise this conversation for the therapist in 2 to 5 short points: what was asked, what was agreed, what is still open. Plain Australian English. Say 'patient', never 'client'. No diagnosis, money or invented facts. Lines marked 'Them' are the other person: say the therapist agreed or replied only when a 'Therapist' line shows it.",
    user: text,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["points"],
      properties: { points: { type: "array", items: { type: "string" } } },
    },
    schemaName: "message_summary",
    maxTokens: 600,
  });
  let parsed: z.infer<typeof summaryShape>;
  try {
    parsed = summaryShape.parse(JSON.parse(out.text));
  } catch (error) {
    rethrowDisabled(error);
    throw new UserFacingError("The summary couldn't be written. Try again.");
  }
  await audit(user, "Summarised a conversation with AI", client?._id ?? null);
  return parsed;
}
