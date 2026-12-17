import "server-only";
import { randomUUID } from "node:crypto";
import type { ObjectId } from "mongodb";
import { z } from "zod";
import { programOf } from "@/lib/live/program";
import { activityCatalogue } from "@/lib/live/sessions";
import type { CallDetailDto } from "@/lib/live/telehealth-call";
import {
  checkKeys,
  CLIP_MAX_SEC,
  CLIP_MIN_SEC,
  goalScale,
  OTHER_GOAL,
  type CallGoal,
  type ClipDto,
  type ConsentState,
  type NoteState,
  type TeleHubDto,
  type TeleRow,
} from "@/lib/live/telehealth-hub";
import { ageFrom } from "@/lib/live/time";
import { createTask } from "./coord";
import { collections } from "./db";
import { seriesLookup } from "./dto";
import { UserFacingError } from "./http";
import { adminIds, audit, notify } from "./live";
import type {
  AppointmentDoc,
  CallClip,
  CallHub,
  ClientDoc,
  TelehealthDoc,
  UserDoc,
} from "./models";
import { callFor, clinicianVisit, push } from "./telehealth";

const DAY = 86_400_000;
const PAST_DAYS = 90;
const AHEAD_DAYS = 60;

const shortDiscipline: Record<string, string> = {
  "Occupational Therapy": "OT",
  "Speech Pathology": "Speech",
  Physiotherapy: "Physio",
  Psychology: "Psych",
};

const blankHub = (discipline: string): CallHub => ({
  checks: {},
  goals: [],
  activities: [],
  activityOptions: activityCatalogue[discipline] ?? [],
  quickNotes: [],
  followUps: [],
  shared: [],
  chat: [],
  drops: [],
  clips: [],
  clipStartedAt: null,
  consentHow: "",
  companion: "",
  visitLabel: "",
  visitSub: "",
});

/** The latest recording answer the patient gave, on any call. */
function consentOf(docs: TelehealthDoc[]) {
  let latest: TelehealthDoc | null = null;
  for (const d of docs) {
    const at = d.consents.recording?.at;
    if (at && at > (latest?.consents.recording?.at ?? new Date(0))) latest = d;
  }
  const c = latest?.consents.recording;
  const state: ConsentState = !c ? "not-asked" : c.given ? "given" : "refused";
  return {
    state,
    by: c?.by ?? "",
    at: c?.at.toISOString() ?? null,
    how: latest?.hub?.consentHow ?? "",
  };
}

const clipDto = (c: CallClip, visitId: string): ClipDto => ({
  id: c.id,
  visitId,
  title: c.title,
  goalCode: c.goalCode,
  goalShort: c.goalShort,
  goalTitle: c.goalTitle,
  baseline: c.baseline,
  result: c.result,
  target: c.target,
  durationSec: c.durationSec,
  recordedAt: c.recordedAt.toISOString(),
  byName: c.byName,
  markers: c.markers,
  comment: c.comment,
  views: c.views.map((v) => ({ ...v, at: v.at.toISOString() })),
  inNote: c.inNote,
});

const noteState = (v: AppointmentDoc): NoteState =>
  !v.note ? "none" : !v.note.status || /Final|Amended/.test(v.note.status) ? "signed" : "draft";

function rowOf(
  visit: AppointmentDoc,
  client: ClientDoc,
  doc: TelehealthDoc | undefined,
  consent: ReturnType<typeof consentOf>,
  series: { index: number; total: number } | null,
): TeleRow {
  const hub = doc?.hub;
  const visitId = visit._id.toHexString();
  const short = shortDiscipline[visit.discipline] ?? visit.discipline;
  const hour = Number(
    new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Brisbane",
      hour: "numeric",
      hourCycle: "h23",
    }).format(visit.start),
  );
  const dictations = hub?.quickNotes.filter((n) => n.seconds > 0) ?? [];
  return {
    visitId,
    clientId: client._id.toHexString(),
    patient: client.name,
    age: ageFrom(client.dateOfBirth ?? null),
    suburb: client.suburb,
    companion: hub?.companion ?? "",
    program: programOf(client.funding, client.dateOfBirth),
    discipline: visit.discipline,
    start: visit.start.toISOString(),
    end: visit.end.toISOString(),
    visitLabel:
      hub?.visitLabel ||
      (series
        ? `Session ${series.index} of ${series.total} · ${short}`
        : `${visit.purpose ?? "Session"} · ${short}`),
    visitSub: hub?.visitSub ?? "",
    status:
      visit.status === "booked" ? "booked" : visit.status === "completed" ? "completed" : "other",
    callState: doc?.state ?? "Not started",
    linkSentAt: doc?.linkSentAt?.toISOString() ?? null,
    waitingSince: doc?.waitingSince?.toISOString() ?? null,
    device: doc?.device ? (doc.device.network === "good" ? "good connection" : "weak") : "",
    admittedAt: doc?.admittedAt?.toISOString() ?? null,
    endedAt: doc?.endedAt?.toISOString() ?? null,
    drops: doc?.events.filter((e) => /connection dropped/i.test(e.text)).length ?? 0,
    rejoinedSec: hub?.drops.at(-1)?.rejoinedSec ?? null,
    outsideHours: hour >= 17 || hour < 8,
    checks: hub
      ? checkKeys.map((key) => ({
          key,
          at: hub.checks[key]?.at.toISOString() ?? null,
          value: hub.checks[key]?.value ?? "",
        }))
      : [],
    consent: consent.state,
    consentBy: consent.by,
    consentAt: consent.at,
    consentHow: consent.how,
    clips:
      consent.state === "given"
        ? (hub?.clips ?? []).filter((c) => !c.deleted).map((c) => clipDto(c, visitId))
        : [],
    note: noteState(visit),
    timeline: (doc?.events ?? []).map((e) => ({ at: e.at.toISOString(), text: e.text })),
    dictations: dictations.length,
    dictationSec: dictations.reduce((n, d) => n + d.seconds, 0),
    followUps: (hub?.followUps ?? []).map((f) => ({ title: f.title, done: f.done })),
  };
}

function therapistOf(user: UserDoc) {
  if (user.role !== "therapist" || !user.therapistId)
    throw new UserFacingError("Telehealth is for therapists.", 404);
  return user.therapistId;
}

export async function teleHub(user: UserDoc): Promise<TeleHubDto> {
  const therapistId = therapistOf(user);
  const db = await collections();
  const now = Date.now();
  const visits = await db.appointments
    .find({
      therapistId,
      modality: "Telehealth",
      status: { $in: ["booked", "completed", "no-show"] },
      start: { $gte: new Date(now - PAST_DAYS * DAY), $lte: new Date(now + AHEAD_DAYS * DAY) },
    })
    .sort({ start: 1 })
    .toArray();
  const clientIds = visits.map((v) => v.clientId);
  const seriesIds = visits.map((v) => v.seriesId).filter((x): x is ObjectId => Boolean(x));
  const [clients, docs, series] = await Promise.all([
    db.clients.find({ _id: { $in: clientIds } }).toArray(),
    db.telehealth.find({ clientId: { $in: clientIds } }).toArray(),
    seriesIds.length
      ? db.appointments.find({ seriesId: { $in: seriesIds } }).toArray()
      : Promise.resolve([]),
  ]);
  const lookup = seriesLookup(series);
  const byClient = new Map(clients.map((c) => [c._id.toHexString(), c]));
  const byVisit = new Map(docs.map((d) => [d.appointmentId.toHexString(), d]));
  const rows = visits.flatMap((v) => {
    const client = byClient.get(v.clientId.toHexString());
    if (!client) return [];
    const id = v._id.toHexString();
    const theirs = docs.filter((d) => d.clientId.equals(v.clientId));
    return [rowOf(v, client, byVisit.get(id), consentOf(theirs), lookup.get(id) ?? null)];
  });
  return { rows, therapist: user.name };
}

async function callGoals(visit: AppointmentDoc, doc: TelehealthDoc): Promise<CallGoal[]> {
  const { telehealth, plans } = await collections();
  const [plan, earlier] = await Promise.all([
    plans.findOne(
      { clientId: visit.clientId, status: { $in: ["Active", "Under Review"] } },
      { sort: { createdAt: -1 } },
    ),
    telehealth
      .find({ clientId: visit.clientId, _id: { $ne: doc._id }, state: "Ended" })
      .sort({ endedAt: -1 })
      .toArray(),
  ]);
  return (plan?.goals ?? [])
    .filter((g) => g.status === "Active")
    .slice(0, 4)
    .map((g, i) => ({
      id: g.id,
      code: `G${i + 1}`,
      title: g.description,
      ...goalScale(g.baseline, g.target),
      baseline: g.baseline,
      last: earlier.flatMap((d) => d.hub?.goals ?? []).find((x) => x.id === g.id)?.value ?? "",
      target: g.target,
      value: doc.hub?.goals.find((x) => x.id === g.id)?.value ?? "",
    }));
}

export async function callDetail(user: UserDoc, visitId: ObjectId): Promise<CallDetailDto> {
  const visit = await clinicianVisit(user, visitId);
  const doc = await callFor(visit);
  const db = await collections();
  const [client, docs, series] = await Promise.all([
    db.clients.findOne({ _id: visit.clientId }),
    db.telehealth.find({ clientId: visit.clientId }).toArray(),
    visit.seriesId
      ? db.appointments.find({ seriesId: visit.seriesId }).toArray()
      : Promise.resolve([]),
  ]);
  if (!client) throw new UserFacingError("Visit not found.", 404);
  const hub = doc.hub ?? blankHub(visit.discipline);
  const at = seriesLookup(series).get(visitId.toHexString()) ?? null;
  return {
    row: rowOf(visit, client, doc, consentOf(docs), at),
    goals: await callGoals(visit, doc),
    activities: hub.activities,
    activityOptions: hub.activityOptions,
    quickNotes: hub.quickNotes.map((n) => ({ ...n, at: n.at.toISOString() })),
    shared: hub.shared,
    chat: hub.chat.map((m) => ({ ...m, at: m.at.toISOString() })),
    clipStartedAt: hub.clipStartedAt?.toISOString() ?? null,
    contact: client.emergencyContact ?? null,
    phone: client.phone ?? "",
    therapist: user.name,
  };
}

const id = z.string().min(1).max(80);
const text = z.string().trim().min(1).max(1000);
export const hubSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("check"),
    key: z.enum(checkKeys),
    done: z.boolean(),
    value: z.string().trim().max(120),
  }),
  z.object({ action: z.literal("goal"), goalId: id, value: z.string().max(60) }),
  z.object({
    action: z.literal("activity"),
    name: z.string().trim().min(2).max(80),
    on: z.boolean(),
  }),
  z.object({ action: z.literal("quick-note"), text, seconds: z.number().int().min(0).max(600) }),
  z.object({ action: z.literal("follow-up"), title: z.string().trim().min(3).max(160) }),
  z.object({ action: z.literal("share"), name: z.string().trim().min(2).max(120) }),
  z.object({ action: z.literal("chat"), text }),
  z.object({
    action: z.literal("consent"),
    given: z.boolean(),
    how: z.enum(["during the call", "signed form"]),
  }),
  z.object({
    action: z.literal("withdrawn"),
    what: z.enum(["clip", "video", "call"]),
    said: z.string().trim().max(400),
    tellAdmin: z.boolean(),
    homeVisits: z.boolean(),
  }),
  z.object({ action: z.literal("clip-start") }),
  z.object({ action: z.literal("clip-discard") }),
  z.object({
    action: z.literal("clip-save"),
    goalId: id,
    title: z.string().trim().min(3, "Give the clip a title").max(120),
  }),
  z.object({ action: z.literal("clip-view"), clipId: id }),
  z.object({ action: z.literal("clip-comment"), clipId: id, text: z.string().trim().max(1000) }),
  z.object({ action: z.literal("clip-delete"), clipId: id }),
  z.object({ action: z.literal("clip-note"), clipId: id }),
]);

export async function hubAction(
  user: UserDoc,
  visitId: ObjectId,
  input: z.infer<typeof hubSchema>,
) {
  const visit = await clinicianVisit(user, visitId);
  const db = await collections();
  const loaded = await callFor(visit);
  const hub = loaded.hub ?? blankHub(visit.discipline);
  if (!loaded.hub) await db.telehealth.updateOne({ _id: loaded._id }, { $set: { hub } });
  const client = await db.clients.findOne({ _id: visit.clientId });
  if (!client) throw new UserFacingError("Visit not found.", 404);
  const now = new Date();
  const save = (fields: Record<string, unknown>, event?: string) =>
    db.telehealth.updateOne(
      { _id: loaded._id },
      { $set: fields, ...(event ? { $push: { events: { at: now, text: event } } } : {}) },
    );
  const clip = (clipId: string) => {
    const found = hub.clips.find((c) => c.id === clipId && !c.deleted);
    if (!found) throw new UserFacingError("Clip not found.", 404);
    return found;
  };
  const saveClips = (event?: string) => save({ "hub.clips": hub.clips }, event);
  const consented = async () =>
    consentOf(await db.telehealth.find({ clientId: visit.clientId }).toArray()).state === "given";
  const needConsent = async () => {
    if (!(await consented()))
      throw new UserFacingError("Recording is blocked: no recording consent.", 409);
  };

  switch (input.action) {
    case "check": {
      const checks = { ...hub.checks };
      if (input.done) checks[input.key] = { at: now, value: input.value };
      else delete checks[input.key];
      await save({ "hub.checks": checks });
      break;
    }
    case "goal": {
      const goals = hub.goals.filter((g) => g.id !== input.goalId);
      if (input.value) goals.push({ id: input.goalId, value: input.value });
      await save({ "hub.goals": goals });
      break;
    }
    case "activity": {
      const activities = hub.activities.filter((a) => a !== input.name);
      if (input.on) activities.push(input.name);
      const options = hub.activityOptions.includes(input.name)
        ? hub.activityOptions
        : [...hub.activityOptions, input.name];
      await save({ "hub.activities": activities, "hub.activityOptions": options });
      break;
    }
    case "quick-note": {
      const note = { id: randomUUID(), text: input.text, seconds: input.seconds, at: now };
      await save({ "hub.quickNotes": [...hub.quickNotes, note] });
      break;
    }
    case "follow-up": {
      const need = client.needs.find((n) => n.id === visit.needId) ?? client.needs[0];
      await createTask(user, {
        title: input.title,
        category: "Clinical Follow-up",
        clientId: client._id.toHexString(),
        needId: need?.id ?? "",
        assigneeId: user._id.toHexString(),
        priority: "Normal",
        dueAt: new Date(now.getTime() + 3 * DAY).toISOString(),
        noDue: false,
        reminder: "24h Before",
        visibility: "Care Team",
        instructions: input.title,
        checklist: [],
        open: true,
        urgentDetail: "",
      });
      await save(
        { "hub.followUps": [...hub.followUps, { title: input.title, at: now, done: false }] },
        `Task added: ${input.title}`,
      );
      break;
    }
    case "share":
      await save(
        { "hub.shared": [...new Set([...hub.shared, input.name])] },
        `${input.name} shared`,
      );
      await audit(user, `Shared "${input.name}" in a telehealth visit`, client._id);
      break;
    case "chat":
      await save({ "hub.chat": [...hub.chat, { by: user.name, text: input.text, at: now }] });
      break;
    case "consent": {
      const by = hub.companion || (client.name.split(" ")[0] ?? client.name);
      const hadClips = await db.telehealth.countDocuments({
        clientId: client._id,
        "hub.clips.0": { $exists: true },
      });
      await save(
        {
          "consents.recording": { given: input.given, by, at: now },
          "hub.consentHow": input.how,
          ...(input.given ? {} : { "hub.clipStartedAt": null }),
        },
        input.given ? `${by} agreed to short clips` : `${by} did not agree to recording`,
      );
      await audit(
        user,
        `Recording consent ${input.given ? "given" : "refused or withdrawn"} by ${by}`,
        client._id,
      );
      if (!input.given && hadClips)
        await notify(await adminIds(), {
          title: "Recording consent withdrawn",
          body: `${client.name}: their short clips are now hidden.`,
          href: `/care/${client._id.toHexString()}`,
        });
      break;
    }
    case "withdrawn": {
      const by = hub.companion || (client.name.split(" ")[0] ?? client.name);
      const what = {
        clip: "recording a clip",
        video: "being on video",
        call: "telehealth at all",
      }[input.what];
      const said = input.said ? ` Said: "${input.said}"` : "";
      // A clip in progress stops and is deleted; the patient is then recorded as not agreeing.
      if (input.what === "clip")
        await save(
          { "consents.recording": { given: false, by, at: now }, "hub.clipStartedAt": null },
          `Consent withdrawn by ${by}: ${what}. Any clip being recorded was deleted.`,
        );
      else await save({}, `Consent withdrawn by ${by}: ${what}.${said}`);
      if (input.what === "call") {
        await db.appointments.updateOne(
          { _id: visit._id, status: "booked" },
          {
            $set: {
              status: "aborted",
              holdsSlot: false,
              aborted: {
                reason: "Consent withdrawn: telehealth",
                remaining: "Whole session",
                byName: user.name,
                at: now,
              },
            },
          },
        );
        await db.telehealth.updateOne(
          { _id: loaded._id },
          { $set: { state: "Ended", endedAt: now } },
        );
      }
      await audit(user, `Consent withdrawn by ${by}: ${what}`, client._id);
      if (input.tellAdmin)
        await notify(await adminIds(), {
          title: `Consent withdrawn: ${client.name}`,
          body: `${by} no longer agrees to ${what}. Confirm it with them and update their consent.${said}`,
          href: `/care/${client._id.toHexString()}`,
        });
      if (input.homeVisits)
        await notify(await adminIds(), {
          title: `Book home visits: ${client.name}`,
          body: "Telehealth is no longer suitable. Please book home visits from now on.",
          href: `/care/${client._id.toHexString()}`,
        });
      break;
    }
    case "clip-start":
      if (loaded.state !== "In call")
        throw new UserFacingError("Clips are recorded during the call.", 409);
      await needConsent();
      await save({ "hub.clipStartedAt": now }, "Clip recording started (visible to everyone)");
      break;
    case "clip-discard":
      await save({ "hub.clipStartedAt": null }, "Clip discarded");
      break;
    case "clip-save": {
      const started = hub.clipStartedAt;
      if (!started) throw new UserFacingError("No clip is being recorded.", 409);
      await needConsent();
      const durationSec = Math.min(
        CLIP_MAX_SEC,
        Math.round((now.getTime() - started.getTime()) / 1000),
      );
      if (durationSec < CLIP_MIN_SEC)
        throw new UserFacingError(`A clip needs at least ${CLIP_MIN_SEC} seconds.`, 409);
      const goal = (await callGoals(visit, loaded)).find((g) => g.id === input.goalId);
      if (!goal && input.goalId !== OTHER_GOAL)
        throw new UserFacingError("Choose the goal this clip shows.");
      const result = goal?.value && goal.max ? `${goal.value} of ${goal.max}` : (goal?.value ?? "");
      hub.clips.push({
        id: randomUUID(),
        title: input.title,
        goalId: goal?.id ?? OTHER_GOAL,
        goalCode: goal?.code ?? "Other",
        goalShort: goal?.code ?? "Other",
        goalTitle: goal?.title ?? "Not linked to a goal",
        baseline: goal?.baseline ?? "",
        result,
        target: goal?.target ?? "",
        durationSec,
        recordedAt: started,
        byName: user.name,
        markers: [],
        comment: "",
        views: [],
        inNote: false,
        deleted: null,
      });
      await save({ "hub.clips": hub.clips, "hub.clipStartedAt": null }, "Clip recorded");
      await audit(user, `Recorded a ${durationSec} s clip: ${input.title}`, client._id);
      break;
    }
    case "clip-view": {
      const c = clip(input.clipId);
      if (!(await consented()))
        throw new UserFacingError("Consent was withdrawn. This clip is hidden.", 409);
      c.views.push({ byName: user.name, role: shortDiscipline[visit.discipline] ?? "", at: now });
      await saveClips();
      await audit(user, `Viewed the clip "${c.title}"`, client._id);
      break;
    }
    case "clip-comment":
      clip(input.clipId).comment = input.text;
      await saveClips();
      break;
    case "clip-delete": {
      const c = clip(input.clipId);
      c.deleted = { byName: user.name, at: now };
      await saveClips("Clip deleted");
      await audit(user, `Deleted the clip "${c.title}"`, client._id);
      break;
    }
    case "clip-note": {
      const c = clip(input.clipId);
      if (noteState(visit) === "signed")
        throw new UserFacingError("The note is signed. Add an amendment instead.", 409);
      const already = c.inNote;
      c.inNote = true;
      await saveClips();
      // Before the visit ends there is no note yet: the draft is written from the call then.
      if (visit.status !== "completed" || already) break;
      const line = `Clip: ${c.title}.`;
      const note = visit.note;
      const objective = [note?.objective, line].filter(Boolean).join(" ");
      await db.appointments.updateOne(
        { _id: visit._id },
        {
          $set: {
            note: note
              ? { ...note, objective, text: `${note.text}\n${line}`, at: now }
              : {
                  subjective: "",
                  objective,
                  assessment: "",
                  plan: "",
                  text: `O: ${objective}`,
                  forPatient: "",
                  status: "Draft" as const,
                  aiDrafted: false,
                  signedAt: null,
                  amendments: [],
                  byName: user.name,
                  at: now,
                },
          },
        },
      );
      break;
    }
  }
  await push(loaded, [client.userId]);
}
