import "server-only";
import { loadsSamples } from "./sample-data";
import { ObjectId } from "mongodb";
import type { Category, Status } from "@/lib/live/coord";
import type { FollowUpNotes } from "@/lib/live/follow-ups";
import { blankFields, nextTaskRef, taskCol, type CareTaskDoc } from "./coord";
import { collections } from "./db";

/*
 * The Follow-ups screen's sample rows for Sarah, dated from the day they are first created
 * (settings flag "followUpSeed"). All content is fictional.
 */

const DAY = 86_400_000;

type Sample = {
  title: string;
  patient: string;
  owner?: string;
  category: Category;
  status: Status;
  dueIn: number;
  meta: FollowUpNotes;
};

const samples: Sample[] = [
  {
    title: "Call GP for referral letter",
    patient: "Harper Nguyen",
    category: "Referral",
    status: "Open",
    dueIn: -2,
    meta: {
      kind: "Call",
      from: "Referral",
      ref: "Referral 0001-2",
      refNote: "Physio + Exercise Phys",
    },
  },
  {
    title: "Send home program handout",
    patient: "Noah Bennett",
    category: "Patient Communication",
    status: "Open",
    dueIn: -1,
    meta: {
      kind: "Home program",
      from: "Session",
      ref: "Session 4 of 10",
      refNote: "Last session",
    },
  },
  {
    title: "Trial a shower stool",
    patient: "Arslan Zafar",
    category: "Clinical Follow-up",
    status: "Open",
    dueIn: 2,
    meta: {
      kind: "Equipment request",
      from: "Plan action",
      ref: "Plan TP-00188 · action",
      refNote: "at next visit",
      dueNote: "with session 3",
    },
  },
  {
    title: "Book the plan review",
    patient: "Harper Nguyen",
    category: "Appointment Request",
    status: "Open",
    dueIn: 4,
    meta: {
      kind: "Booking",
      from: "Review",
      ref: "Plan review overdue",
      refNote: "review visit not booked",
      dueNote: "before session 10",
    },
  },
  {
    title: "Chase grab rail installation",
    patient: "Arslan Zafar",
    owner: "Jo Marsh",
    category: "Administrative Handoff",
    status: "In Progress",
    dueIn: 6,
    meta: {
      kind: "Equipment request",
      from: "Session",
      ref: "Session 2 of 8",
      refNote: "Grab rails",
    },
  },
  {
    title: "Get a quote for bathroom changes",
    patient: "Isabella Kowalski",
    owner: "Jo Marsh",
    category: "Administrative Handoff",
    status: "Waiting on Admin",
    dueIn: 10,
    meta: {
      kind: "Equipment request",
      from: "Review",
      ref: "Assessment ASM-00201",
      refNote: "recommendation",
      visitType: "Assessment",
      dueNote: "waiting for builder",
    },
  },
  {
    title: "Refer to physiotherapy",
    patient: "Stella Chen",
    owner: "Olivia Reyes",
    category: "Referral",
    status: "In Progress",
    dueIn: 9,
    meta: { kind: "Referral", from: "Review", ref: "Review", refNote: "Last review visit" },
  },
  {
    title: "Phone family about visit times",
    patient: "Noah Bennett",
    category: "Clinical Follow-up",
    status: "Completed",
    dueIn: -1,
    meta: { kind: "Call", from: "Message", ref: "Family message" },
  },
  {
    title: "Send pressure-care information sheet",
    patient: "Stella Chen",
    category: "Patient Communication",
    status: "Completed",
    dueIn: -2,
    meta: { kind: "Home program", from: "Session", ref: "Session note" },
  },
];

let inFlight: Promise<void> | null = null;

export function ensureFollowUpSeed() {
  inFlight ??= seedOnce()
    .then(seedTasksScreen)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** What the 16 Dec Tasks screen adds to the sample rows. Runs once, after the first seed. */
async function seedTasksScreen() {
  const db = await collections();
  const flags = db.db.collection<{ _id: string; at: Date }>("settings");
  if (await flags.findOne({ _id: "taskScreenSeed" })) return;
  if (!loadsSamples()) return;
  const sarah = await db.users.findOne({ name: "Sarah Thompson" });
  const mine = sarah?.therapistId;
  if (!sarah || !mine) return;
  const col = await taskCol();
  const now = Date.now();

  await col.updateMany(
    { title: "Call GP for referral letter" },
    {
      $set: {
        "followUp.contact": {
          name: "Dr Helen Carter · Aspley Family Practice",
          phone: "07 3000 0142",
        },
        "followUp.blocks": "Accepting the Physio + Exercise Phys referral",
        "followUp.update": {
          label: "Referral 0001-2: GP letter",
          after: "Received",
          missing: "NDIS plan dates",
        },
        "followUp.next": {
          title: "Ask the coordinator for NDIS plan dates",
          owner: "admin",
          dueIn: 2,
        },
      },
      $push: {
        comments: {
          by: sarah.name,
          at: new Date(now - DAY),
          text: "Left a message with reception. They'll ask the doctor to email it.",
        },
      },
    },
  );
  await col.updateMany(
    { title: "Get a quote for bathroom changes" },
    {
      $set: {
        title: "Request bathroom changes assessment",
        instructions: "Request bathroom changes assessment",
        "followUp.kind": "Equipment request",
      },
    },
  );

  const extra: (Sample & { suggestion?: boolean })[] = [
    {
      title: "Check in by phone about the new routine",
      patient: "Harper Nguyen",
      category: "Clinical Follow-up",
      status: "Open",
      dueIn: 1,
      meta: { kind: "Check-in call", from: "Session", ref: "Session note" },
    },
    {
      title: "Send progress letter to the GP",
      patient: "Arslan Zafar",
      category: "Documentation",
      status: "Open",
      dueIn: 8,
      meta: { kind: "Letter or report", from: "Plan action", ref: "Plan action" },
    },
    {
      title: "Send case conference summary to the school",
      patient: "Noah Bennett",
      category: "Patient Communication",
      status: "Draft",
      dueIn: 4,
      suggestion: true,
      meta: {
        kind: "Letter or report",
        from: "Session",
        ref: "Case conference",
        refNote: "The note mentions sending a summary to the school",
      },
    },
  ];
  const clients = await db.clients.find({ name: { $in: extra.map((s) => s.patient) } }).toArray();
  for (const s of extra) {
    const c = clients.find((x) => x.name === s.patient);
    const need = c?.needs.find((n) => n.therapistId?.equals(mine));
    if (!c || !need) continue;
    const created = new Date(now - 2 * DAY);
    await col.insertOne({
      _id: new ObjectId(),
      ref: await nextTaskRef(),
      title: s.title,
      category: s.category,
      source: s.suggestion ? "AI Suggestion" : "Manual",
      sourceLink: null,
      clientId: c._id,
      needId: need.id,
      discipline: need.discipline,
      assigneeId: sarah._id,
      assigneeName: sarah.name,
      creatorId: sarah._id,
      collaborators: [],
      priority: "Normal",
      status: s.status,
      dueAt: new Date(now + s.dueIn * DAY),
      reminder: "24h Before",
      visibility: "Care Team",
      instructions: s.title,
      checklist: [],
      fields: blankFields(),
      outcome: "",
      escalation: null,
      cancelReason: "",
      waitReason: "",
      completed: null,
      comments: [],
      history: [{ at: created, by: sarah.name, action: "Created", reason: "" }],
      suggestion: s.suggestion ? "pending" : null,
      aiDraft: null,
      sync: "Synced",
      conflict: null,
      opsTaskId: null,
      createdAt: created,
      seeded: true,
      followUp: s.meta,
    });
  }
  await flags.updateOne({ _id: "taskScreenSeed" }, { $set: { at: new Date() } }, { upsert: true });
}

async function seedOnce() {
  const db = await collections();
  const flags = db.db.collection<{ _id: string; at: Date }>("settings");
  if (await flags.findOne({ _id: "followUpSeed" })) return;
  if (!loadsSamples()) return;
  const sarah = await db.users.findOne({ name: "Sarah Thompson" });
  const mine = sarah?.therapistId;
  if (!sarah || !mine) return;
  const users = await db.users
    .find({ role: { $in: ["therapist", "admin"] } }, { projection: { name: 1 } })
    .toArray();
  const clients = await db.clients.find({ name: { $in: samples.map((s) => s.patient) } }).toArray();
  const now = Date.now();
  const docs: CareTaskDoc[] = [];
  for (const s of samples) {
    const c = clients.find((x) => x.name === s.patient);
    const need = c?.needs.find((n) => n.therapistId?.equals(mine));
    if (!c || !need) continue;
    const owner = (s.owner && users.find((u) => u.name === s.owner)) || sarah;
    const created = new Date(now - 5 * DAY);
    const done = s.status === "Completed";
    docs.push({
      _id: new ObjectId(),
      ref: await nextTaskRef(),
      title: s.title,
      category: s.category,
      source: "Manual",
      sourceLink: null,
      clientId: c._id,
      needId: need.id,
      discipline: need.discipline,
      assigneeId: owner._id,
      assigneeName: owner.name,
      creatorId: sarah._id,
      collaborators: [],
      priority: "Normal",
      status: s.status,
      dueAt: new Date(now + s.dueIn * DAY),
      reminder: "24h Before",
      visibility: "Care Team",
      instructions: s.title,
      checklist: [],
      fields: blankFields(),
      outcome: done ? "Completed as planned." : "",
      escalation: null,
      cancelReason: "",
      waitReason: s.status.startsWith("Waiting") ? "Waiting for a reply" : "",
      completed: done ? { by: sarah.name, at: new Date(now - DAY) } : null,
      comments: [],
      history: [{ at: created, by: sarah.name, action: "Created", reason: "" }],
      suggestion: null,
      aiDraft: null,
      sync: "Synced",
      conflict: null,
      opsTaskId: null,
      createdAt: created,
      seeded: true,
      followUp: s.meta,
    });
  }
  if (docs.length) await (await taskCol()).insertMany(docs, { ordered: false });
  await flags.updateOne({ _id: "followUpSeed" }, { $set: { at: new Date() } }, { upsert: true });
}
