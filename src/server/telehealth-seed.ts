import "server-only";
import { loadsSamples } from "./sample-data";
import { ObjectId } from "mongodb";
import { activityCatalogue } from "@/lib/live/sessions";
import { checkKeys, type CheckKey } from "@/lib/live/telehealth-hub";
import { collections } from "./db";
import type {
  AppointmentDoc,
  CallClip,
  CallHub,
  ClientDoc,
  PlanDoc,
  SessionNote,
  TelehealthDoc,
  UserDoc,
} from "./models";

/*
 * The telehealth screens' sample calls for Sarah, dated from the day they are first created
 * (settings flag "telehealthSeed"). All content is fictional.
 */

const FLAG = "telehealthSeed";
const MIN = 60_000;
const DAY = 86_400_000;
const BRISBANE = 10 * 60 * MIN;
const WAITING_SUB = "moved from 9:00";

/** A Brisbane wall-clock time `days` from today. */
function at(days: number, time: string) {
  const [h = 0, m = 0] = time.split(":").map(Number);
  const midnight = Math.floor((Date.now() + BRISBANE) / DAY) * DAY - BRISBANE;
  return new Date(midnight + days * DAY + (h * 60 + m) * MIN);
}

/** The next quarter hour, so a waiting patient is always about to start. */
const soon = () => new Date(Math.ceil((Date.now() + 2 * MIN) / (15 * MIN)) * 15 * MIN);

type SeedClip = Pick<
  CallClip,
  | "title"
  | "goalId"
  | "goalCode"
  | "goalShort"
  | "goalTitle"
  | "baseline"
  | "result"
  | "target"
  | "durationSec"
  | "markers"
  | "comment"
>;

type Call = {
  patient: string;
  start: Date;
  minutes: number;
  label: string;
  sub?: string;
  companion?: string;
  state: "upcoming" | "waiting" | "ended";
  link?: boolean;
  note?: "draft" | "signed";
  consent?: { given: boolean; how: string; at: Date; by: string };
  checks?: number;
  drop?: boolean;
  clips?: SeedClip[];
  /** Extra timeline lines, as minutes from the start. */
  lines?: [number, string][];
};

const clip = (
  title: string,
  goalCode: string,
  short: string,
  goalTitle: string,
  durationSec: number,
  extra: Partial<SeedClip> = {},
): SeedClip => ({
  title,
  goalId: goalCode,
  goalCode,
  goalShort: `${goalCode} · ${short}`,
  goalTitle,
  baseline: "",
  result: "",
  target: "",
  durationSec,
  markers: [],
  comment: "",
  ...extra,
});

function calls(): Call[] {
  const signedForm = (days: number, by: string) => ({
    given: true,
    how: "signed form",
    at: at(days, "09:00"),
    by,
  });
  const refused = { given: false, how: "signed form", at: at(-8, "09:00"), by: "Linh" };
  const ava = "Ava Lindqvist";
  return [
    {
      patient: ava,
      start: at(-9, "13:30"),
      minutes: 44,
      label: "Session 1 of 6 · OT",
      state: "ended",
      link: true,
      checks: 5,
      consent: { given: true, how: "during the call", at: at(-9, "13:31"), by: "Ava" },
      clips: [
        clip("Kettle task · fill and switch on", "G1", "Tea", "Make a cup of tea on her own", 42, {
          baseline: "3 of 6",
          result: "4 of 6",
          target: "6 of 6",
          markers: [
            { at: 12, label: "filled kettle" },
            { at: 28, label: "switched on" },
          ],
          comment:
            "Filled the kettle and switched it on by herself. Needed one prompt to take the tea bag out. Kettle left on afterwards.",
        }),
      ],
      lines: [
        [-3, "Link opened on a tablet"],
        [0, "Ava let in; visit checked in"],
        [1, "Checks done: 5 of 5"],
        [4, "Erik (son) joined"],
        [22, "Clip recorded: 42 s"],
        [35, "Picture recipe cards shared"],
        [44, "Visit ended"],
      ],
    },
    {
      patient: ava,
      start: soon(),
      minutes: 45,
      label: "Session 2 of 6 · OT",
      sub: WAITING_SUB,
      state: "waiting",
      link: true,
    },
    {
      patient: ava,
      start: at(7, "09:00"),
      minutes: 45,
      label: "Session 3 of 6 · OT",
      state: "upcoming",
    },
    {
      patient: ava,
      start: at(14, "09:00"),
      minutes: 45,
      label: "Session 4 of 6 · OT",
      state: "upcoming",
    },
    {
      patient: ava,
      start: at(21, "09:00"),
      minutes: 45,
      label: "Session 5 of 6 · OT",
      state: "upcoming",
    },
    {
      patient: ava,
      start: at(28, "09:00"),
      minutes: 45,
      label: "Session 6 of 6 · OT",
      state: "upcoming",
    },
    {
      patient: "Harper Nguyen",
      start: at(1, "16:00"),
      minutes: 60,
      label: "Session 9 of 12 · OT",
      sub: "changed from home visit",
      companion: "Linh",
      state: "upcoming",
      link: true,
      consent: refused,
    },
    {
      patient: "Harper Nguyen",
      start: at(-30, "17:34"),
      minutes: 42,
      label: "Session 2 of 12 · OT",
      sub: "note signed",
      companion: "Linh",
      state: "ended",
      link: true,
      note: "signed",
      checks: 5,
      consent: refused,
    },
    {
      patient: "Chloe Tran",
      start: at(-9, "09:00"),
      minutes: 88,
      label: "Initial assessment · OT",
      companion: "Lan (mum)",
      state: "ended",
      link: true,
      note: "draft",
      checks: 4,
      drop: true,
    },
    {
      patient: "Stella Chen",
      start: at(-20, "10:00"),
      minutes: 50,
      label: "Session 2 of 4 · OT",
      state: "ended",
      link: true,
      note: "signed",
      checks: 5,
      consent: signedForm(-34, "Stella"),
      clips: [
        clip("Bus timetable app · plan a trip", "G2", "Bus", "Plan a bus trip with the app", 51),
      ],
    },
    {
      patient: "Noah Bennett",
      start: at(-22, "15:30"),
      minutes: 45,
      label: "Session 3 of 10 · parent coaching",
      companion: "Emma (mum)",
      state: "ended",
      link: true,
      note: "signed",
      checks: 5,
      consent: signedForm(-29, "Emma (mum)"),
      clips: [
        clip("Doing up school shirt buttons", "G1", "Buttons", "Dress for school on his own", 35),
        clip("Opening his lunchbox", "G3", "Lunchbox", "Manage lunch items at school", 28),
      ],
    },
  ];
}

const checkValue: Record<CheckKey, string> = {
  identity: "confirmed",
  location: "home",
  room: "patient and support person",
  consent: "said yes",
  emergency: "agreed · 000",
};

function hubFor(c: Call, discipline: string, byName: string): CallHub {
  const checks: CallHub["checks"] = {};
  for (const k of checkKeys.slice(0, c.checks ?? 0))
    checks[k] = { at: new Date(c.start.getTime() + MIN), value: checkValue[k] };
  const isAva = c.patient === "Ava Lindqvist";
  const avaHeld = isAva && c.state === "ended";
  return {
    checks,
    goals: avaHeld
      ? [
          { id: "ava-tea", value: "4" },
          { id: "ava-sandwich", value: "2" },
        ]
      : [],
    activities: [],
    activityOptions: isAva
      ? ["Kettle task practice", "Picture recipe card", "Kitchen safety check"]
      : (activityCatalogue[discipline] ?? []),
    quickNotes: avaHeld
      ? [
          {
            id: "seed-note",
            text: "Ava filled the kettle and turned it on by herself. Needed one prompt to take the bag out.",
            seconds: 72,
            at: new Date(c.start.getTime() + 20 * MIN),
          },
        ]
      : [],
    followUps: avaHeld ? [{ title: "Send picture recipe cards", at: c.start, done: true }] : [],
    shared: [],
    chat: [],
    drops: c.drop ? [{ at: new Date(c.start.getTime() + 30 * MIN), rejoinedSec: 40 }] : [],
    clips: (c.clips ?? []).map((x, i) => ({
      ...x,
      id: new ObjectId().toHexString(),
      recordedAt: new Date(c.start.getTime() + (22 + i * 10) * MIN),
      byName,
      views: [],
      inNote: false,
      deleted: null,
    })),
    clipStartedAt: null,
    consentHow: c.consent?.how ?? "",
    companion: c.companion ?? "",
    visitLabel: c.label,
    visitSub: c.sub ?? "",
  };
}

function callDoc(c: Call, a: AppointmentDoc, client: ClientDoc, byName: string): TelehealthDoc {
  const first = client.name.split(" ")[0] ?? client.name;
  const ended = c.state === "ended";
  const waiting = c.state === "waiting";
  const joined = ended || waiting;
  const dayBefore = new Date(c.start.getTime() - DAY);
  const drop = {
    at: new Date(c.start.getTime() + 30 * MIN),
    text: "Connection dropped; reconnecting",
  };
  return {
    _id: new ObjectId(),
    appointmentId: a._id,
    clientId: client._id,
    therapistId: a.therapistId,
    tokenHash: null,
    linkSentAt: c.link ? dayBefore : null,
    suitability: c.link ? { ok: true, notes: "", byName, at: dayBefore } : null,
    guest: joined
      ? { name: client.name, relationship: "Participant", verified: true, at: c.start }
      : null,
    consents: {
      video: joined ? { given: true, by: first, at: dayBefore } : null,
      recording: c.consent ? { given: c.consent.given, by: c.consent.by, at: c.consent.at } : null,
      transcription: null,
      sharing: null,
    },
    device: joined ? { camera: true, microphone: true, network: "good" } : null,
    state: ended ? "Ended" : waiting ? "Waiting" : "Not started",
    waitingSince: waiting ? new Date(Date.now() - 2 * MIN) : null,
    admittedAt: ended ? c.start : null,
    endedAt: ended ? a.end : null,
    participants: ended ? [{ name: client.name, role: "Participant", joinedAt: c.start }] : [],
    screenShare: false,
    recordingAllowed: false,
    recording: {
      status: "Off",
      segments: [],
      availableAt: null,
      durationSec: 0,
      retentionUntil: null,
      deleted: null,
      restricted: false,
    },
    transcript: [],
    accessLog: [],
    events: [
      ...(c.lines ?? []).map(([m, text]) => ({ at: new Date(c.start.getTime() + m * MIN), text })),
      ...(c.drop ? [drop] : []),
    ],
    hub: hubFor(c, a.discipline, byName),
  };
}

function seedNote(status: "draft" | "signed", byName: string, when: Date): SessionNote {
  const signed = status === "signed";
  return {
    subjective: "Reports practising the home program this week.",
    objective: "Worked through the agreed activities by video.",
    assessment: signed ? "Progressing toward the agreed goals." : "",
    plan: "Continue the current plan.",
    text: "Telehealth session.",
    forPatient: "Thanks for today. Keep practising what we worked on.",
    status: signed ? "Final" : "Draft",
    aiDrafted: false,
    signedAt: signed ? when : null,
    amendments: [],
    byName,
    at: when,
  };
}

/** A plan with the two counted goals Ava's call records results against. */
async function addPlan(client: ClientDoc, therapistId: ObjectId, therapistName: string) {
  const { plans } = await collections();
  const need = client.needs.find((n) => n.therapistId?.equals(therapistId));
  if (!need || (await plans.findOne({ clientId: client._id }))) return;
  const like = await plans.findOne({ status: "Active" });
  if (!like) return;
  const goal = (
    id: string,
    description: string,
    baseline: string,
    target: string,
  ): PlanDoc["goals"][number] => ({
    id,
    description,
    domain: "Self-care",
    measure: "Numeric (steps)",
    baseline,
    target,
    current: baseline,
    status: "Active",
    rationale: "",
    history: [],
  });
  const now = new Date();
  await plans.insertOne({
    ...like,
    demo: false,
    _id: new ObjectId(),
    clientId: client._id,
    needId: need.id,
    therapistId,
    therapistName,
    status: "Active",
    version: 1,
    indication: "Kitchen safety and meal preparation at home.",
    goals: [
      goal("ava-tea", "Make a cup of tea on her own", "3 of 6", "6 of 6"),
      goal("ava-sandwich", "Make a sandwich from a picture recipe", "1 of 5", "5 of 5"),
    ],
    interventions: "Kettle task practice, picture recipe cards, kitchen safety check.",
    precautions: "",
    reviews: [],
    progressSummary: null,
    createdAt: now,
    updatedAt: now,
  });
}

async function seed(user: UserDoc, therapistId: ObjectId) {
  const db = await collections();
  const list = calls();
  const clients = await db.clients
    .find({ name: { $in: list.map((c) => c.patient) }, "needs.therapistId": therapistId })
    .toArray();
  const ava = clients.find((c) => c.name === "Ava Lindqvist");
  if (ava) await addPlan(ava, therapistId, user.name);
  if (ava && !ava.emergencyContact) {
    const emergencyContact = { name: "Erik", relationship: "Son", phone: "0400 555 731" };
    await db.clients.updateOne({ _id: ava._id }, { $set: { emergencyContact } });
  }
  const series = new ObjectId();
  for (const [i, c] of list.entries()) {
    const client = clients.find((x) => x.name === c.patient);
    const need = client?.needs.find((n) => n.therapistId?.equals(therapistId));
    if (!client || !need) continue;
    const end = new Date(c.start.getTime() + c.minutes * MIN);
    const ended = c.state === "ended";
    const a: AppointmentDoc = {
      _id: new ObjectId(),
      therapistId,
      clientId: client._id,
      discipline: need.discipline,
      start: c.start,
      end,
      status: ended ? "completed" : "booked",
      holdsSlot: true,
      createdAt: new Date(),
      needId: need.id,
      modality: "Telehealth",
      ref: `APT-98${String(i).padStart(4, "0")}`,
      seriesId: c.patient === "Ava Lindqvist" ? series : null,
      note: c.note ? seedNote(c.note, user.name, end) : null,
      checkOut: ended ? { at: end, minutes: c.minutes, byName: user.name } : null,
    };
    // A slot already taken at that minute: move a minute on rather than lose the call.
    for (let tries = 0; tries < 5; tries++) {
      try {
        await db.appointments.insertOne(a);
        await db.telehealth.insertOne(callDoc(c, a, client, user.name));
        break;
      } catch (e) {
        if (tries === 4 || !String(e).includes("E11000")) throw e;
        a.start = new Date(a.start.getTime() + MIN);
        a.end = new Date(a.end.getTime() + MIN);
      }
    }
  }
}

/** The waiting patient stays on today: a sample call that has passed unanswered moves forward. */
async function keepWaitingToday(therapistId: ObjectId) {
  const db = await collections();
  const doc = await db.telehealth.findOne({
    therapistId,
    state: "Waiting",
    "hub.visitSub": WAITING_SUB,
  });
  if (!doc) return;
  const visit = await db.appointments.findOne({ _id: doc.appointmentId });
  if (!visit || visit.status !== "booked" || visit.end.getTime() > Date.now()) return;
  const start = soon();
  await db.appointments.updateOne(
    { _id: visit._id },
    { $set: { start, end: new Date(start.getTime() + 45 * MIN) } },
  );
  await db.telehealth.updateOne(
    { _id: doc._id },
    { $set: { waitingSince: new Date(Date.now() - 2 * MIN) } },
  );
}

let inFlight: Promise<void> | null = null;

export function ensureTelehealthSeed(user: UserDoc) {
  const therapistId = user.therapistId;
  if (user.email !== "sarah.thompson@medisense.test" || !therapistId) return Promise.resolve();
  inFlight ??= (async () => {
    const { db } = await collections();
    const flags = db.collection<{ _id: string; at: Date }>("settings");
    if (await flags.findOne({ _id: FLAG })) return keepWaitingToday(therapistId);
    if (!loadsSamples()) return;
    await seed(user, therapistId);
    await flags.updateOne({ _id: FLAG }, { $set: { at: new Date() } }, { upsert: true });
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
