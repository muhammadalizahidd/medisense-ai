/*
 * Lines Sarah's sample data up with the 16 Dec therapist portal spec, dated from today:
 * 6 notes to finish (2 late), 6 signed recently, 3 unread messages, 4 tasks due (2 overdue)
 * and Harper's next home visit asking to move to telehealth.
 *
 * Run before a demo:  node --env-file=.env.local scripts/align-demo-counts.mjs
 * Every record it changes is first copied to the `demoBackup` collection.
 */
import { MongoClient, ObjectId } from "mongodb";

const DAY = 86_400_000;
const client = await new MongoClient(
  process.env.CONNECTION_STRING ?? process.env.MONGODB_URI,
).connect();
const db = client.db(process.env.MONGODB_DB ?? "Medisense");
const runAt = new Date();
const now = runAt.getTime();

async function change(name, doc, update) {
  await db
    .collection("demoBackup")
    .insertOne({ runAt, collection: name, document: structuredClone(doc) });
  await db.collection(name).updateOne({ _id: doc._id }, update);
}

/** 3 pm Brisbane, `n` business days before today. */
function businessDaysAgo(n) {
  const at = new Date(now);
  at.setUTCHours(5, 0, 0, 0);
  for (let left = n; left > 0;) {
    at.setTime(at.getTime() - DAY);
    const day = at.getUTCDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return at;
}

const sarah = await db.collection("users").findOne({ name: "Sarah Thompson" });
const tid = sarah.therapistId;
const clients = await db.collection("clients").find({ "needs.therapistId": tid }).toArray();
const byName = (name) => clients.find((c) => c.name === name);
const needOf = (c) => c?.needs.find((n) => n.therapistId?.equals(tid));

/* Notes */
const SECTIONS = {
  "Phone call note": [
    ["who", "Who and why", true],
    ["outcome", "Outcome and topics", true],
    ["actions", "Actions taken", false],
  ],
};
const wanted = [
  ["Chloe Tran", "Initial assessment summary", "Capturing", 5, "Telehealth"],
  ["Ava Lindqvist", "SOAP", "AI Draft", 5, "Telehealth"],
  ["Isabella Kowalski", "SOAP", "Capturing", 2, "Home"],
  ["Mason Fernando", "Initial assessment summary", "Needs Review", 1, "Home"],
  ["Stella Chen", "SOAP", "Editing", 1, "Home"],
  ["Harper Nguyen", "Phone call note", "Capturing", 1, "Phone"],
];
const notes = db.collection("clinicalDocs");
const all = await notes.find({ therapistId: tid }).toArray();
const template = all.find((d) => !d.demoAlign);
const keep = [];
for (const [name, noteType, status, ago, mode] of wanted) {
  const patient = byName(name);
  const need = needOf(patient);
  if (!need) continue;
  // Chloe is an hour older than the other late note, so they are named as the oldest.
  const at = new Date(businessDaysAgo(ago).getTime() - (name === "Chloe Tran" ? 3_600_000 : 0));
  const old = all.find((d) => d.demoAlign && d.clientId.equals(patient._id));
  if (old) {
    await change("clinicalDocs", old, { $set: { status, encounterAt: at, signed: null } });
    keep.push(old._id);
    continue;
  }
  const shape =
    SECTIONS[noteType]?.map(([key, title, required]) => ({ key, title, required })) ??
    all.find((d) => d.noteType === noteType)?.sections ??
    template.sections;
  const ai = status === "AI Draft" || status === "Needs Review";
  const seq = await db
    .collection("counters")
    .findOneAndUpdate(
      { _id: "clinicalDoc" },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after" },
    );
  const _id = new ObjectId();
  await notes.insertOne({
    ...template,
    _id,
    demoAlign: true,
    ref: `DOC-${String(seq.seq).padStart(5, "0")}`,
    clientId: patient._id,
    needId: need.id,
    discipline: need.discipline,
    appointmentId: null,
    unlinkedReason: "Sample note for the demo",
    noteType,
    capture: "Typed",
    mode,
    encounterAt: at,
    status,
    observations: "",
    dictation: { seconds: 0, language: "English (Australia)" },
    transcript: [],
    sections: shape.map((s) => ({
      key: s.key,
      title: s.title,
      required: s.required,
      text: "",
      origin: ai ? "ai" : "clinician",
      state: ai ? "pending" : "clinician",
      cites: [],
    })),
    warnings: [],
    extraSources: [],
    signed: null,
    supervised: false,
    coSign: { status: "Not required", note: "", by: "", at: null },
    addenda: [],
    shares: [],
    reviewedAck: false,
    aiAt: ai ? at : null,
    timeline: [],
  });
  keep.push(_id);
}
// Everything else becomes signed; the six latest of those count as this month's.
const rest = (await notes.find({ therapistId: tid, _id: { $nin: keep } }).toArray()).sort(
  (a, b) => b.encounterAt - a.encounterAt,
);
for (const [i, d] of rest.entries()) {
  const at = i < 6 ? new Date(now - (i + 1) * DAY) : new Date(d.encounterAt.getTime() + DAY);
  await change("clinicalDocs", d, {
    $set: { status: "Signed", signed: { by: sarah.name, at } },
  });
}
console.log("notes to finish", keep.length, "signed", rest.length);

/* Messages: exactly three unread for Sarah. */
const messages = db.collection("messages");
const directs = await db.collection("directChats").find({ memberIds: sarah._id }).toArray();
const chatIds = directs.map((d) => d._id);
const unread = await messages
  .find({
    conversationId: { $in: chatIds },
    senderId: { $ne: sarah._id },
    readBy: { $ne: sarah._id },
  })
  .toArray();
for (const m of unread) await change("messages", m, { $addToSet: { readBy: sarah._id } });
const latest = await messages
  .aggregate([
    { $match: { conversationId: { $in: chatIds }, senderId: { $ne: sarah._id } } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: "$conversationId", message: { $first: "$$ROOT" } } },
    { $sort: { "message.createdAt": -1 } },
    { $limit: 3 },
  ])
  .toArray();
for (const { message } of latest)
  await change("messages", message, { $pull: { readBy: sarah._id } });
console.log("unread messages", latest.length);

/* Tasks: two overdue, two more due this week, the rest later. */
const tasks = db.collection("careTasks");
const open = (
  await tasks
    .find({
      assigneeId: sarah._id,
      status: { $nin: ["Completed", "Cancelled"] },
      suggestion: { $ne: "pending" },
    })
    .toArray()
).filter((t) => !/reassess/i.test(t.title));
const first = [
  "Call GP for referral letter",
  "Send home program handout",
  "Trial a shower stool",
  "Check in by phone about the new routine",
];
const rank = (t) => (first.includes(t.title) ? first.indexOf(t.title) : first.length);
open.sort((a, b) => rank(a) - rank(b) || a.dueAt - b.dueAt);
const offsets = [-2, -1, 1, 2];
for (const [i, t] of open.entries())
  await change("careTasks", t, {
    $set: { dueAt: new Date(now + (offsets[i] ?? 8 + (i % 20)) * DAY) },
  });
console.log("open tasks", open.length);

/* Harper's home visit: a request to move to telehealth, not to cancel. */
const harper = byName("Harper Nguyen");
const visit = await db
  .collection("appointments")
  .find({
    therapistId: tid,
    clientId: harper._id,
    status: "booked",
    modality: "In person",
    start: { $gte: runAt },
  })
  .sort({ start: 1 })
  .limit(1)
  .next();
if (visit) {
  await change("appointments", visit, {
    $set: {
      changeRequests: [
        ...(visit.changeRequests ?? []).map((c) => ({ ...c, resolved: true })),
        {
          at: runAt,
          note: "Linh asks for telehealth",
          resolved: false,
          kind: "setting",
          setting: "telehealth",
          by: "Linh (mother)",
          reason: "Linh asks for telehealth",
        },
      ],
    },
  });
}
console.log("Harper change request", visit ? "added" : "no home visit booked");

await client.close();
