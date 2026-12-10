import "server-only";
import { Binary, ObjectId } from "mongodb";
import { z } from "zod";
import { RECORDING_RETENTION_DAYS } from "@/lib/live/telehealth";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { audit } from "./live";
import type { UserDoc } from "./models";
import { can } from "./permissions";
import { sessionExts } from "./sessions";
import { callFor } from "./telehealth";

/**
 * Recording an in-person session (docs/unified-ot-assessment-plan.md, WP7). Assessments are never
 * recorded; sessions are, only after everyone present has agreed. Audio arrives in small pieces
 * while the session runs, so nothing is lost if the connection drops, and is kept with the same
 * retention, access log and Clinical Lead controls as video visit recordings. Download stays off.
 */

type Chunk = { _id: ObjectId; appointmentId: ObjectId; seq: number; data: Binary; mime: string };

async function chunks() {
  const { db } = await collections();
  return db.collection<Chunk>("recordingChunks");
}

/** 3 MB a piece keeps each upload well under the hosting platform's request limit. */
export const MAX_CHUNK_BYTES = 3 * 1024 * 1024;

export const recorderSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("resume") }),
  z.object({
    action: z.literal("stop"),
    durationSec: z
      .number()
      .int()
      .min(0)
      .max(6 * 3600),
  }),
]);

const isLead = (u: UserDoc) => u.role === "admin" && can(u, "recordings.manage");

async function own(u: UserDoc, id: ObjectId) {
  const db = await collections();
  const visit = await db.appointments.findOne({ _id: id });
  if (!visit) throw new UserFacingError("Session not found.", 404);
  const mine = u.role === "therapist" && u.therapistId?.equals(visit.therapistId);
  return { db, visit, mine };
}

export async function recorderAction(
  u: UserDoc,
  id: ObjectId,
  input: z.infer<typeof recorderSchema>,
) {
  const { db, visit, mine } = await own(u, id);
  if (!mine) throw new UserFacingError("Only the session's therapist records it.", 409);
  if (visit.modality === "Telehealth")
    throw new UserFacingError("Record a video session from the video room.", 409);
  const call = await callFor(visit);
  const now = new Date();
  const status = call.recording.status;
  if (input.action === "start") {
    if (visit.status !== "booked" || !visit.checkIn)
      throw new UserFacingError("Check in before recording.", 409);
    if (["Recording", "Paused", "Available", "Processing"].includes(status))
      throw new UserFacingError("This session already has a recording.", 409);
    const e = await (await sessionExts()).findOne({ _id: id });
    const present = (e?.attendees ?? []).filter((a) => a.present);
    if (!present.length || present.some((a) => a.recordingConsent !== "Given"))
      throw new UserFacingError(
        "Everyone present must agree to recording first. Record each person's consent.",
        409,
      );
    await db.telehealth.updateOne(
      { _id: call._id },
      {
        $set: {
          recordingAllowed: true,
          "consents.recording": { given: true, by: u.name, at: now },
          "recording.status": "Recording",
          "recording.segments": [{ start: now, end: now }],
        },
        $push: { events: { at: now, text: `Recording started by ${u.name} (in person)` } },
      },
    );
    await audit(u, "Started recording an in-person session", visit.clientId);
    return { ok: true, status: "Recording" };
  }
  if (input.action === "pause" || input.action === "resume") {
    const from = input.action === "pause" ? "Recording" : "Paused";
    if (status !== from)
      throw new UserFacingError(`The recording isn't ${from.toLowerCase()}.`, 409);
    if (input.action === "resume") {
      const e = await (await sessionExts()).findOne({ _id: id });
      if ((e?.attendees ?? []).some((a) => a.present && a.recordingConsent !== "Given"))
        throw new UserFacingError("Someone present hasn't agreed to recording.", 409);
    }
    await db.telehealth.updateOne(
      { _id: call._id },
      {
        $set: { "recording.status": input.action === "pause" ? "Paused" : "Recording" },
        $push: { events: { at: now, text: `Recording ${input.action}d by ${u.name}` } },
      },
    );
    return { ok: true, status: input.action === "pause" ? "Paused" : "Recording" };
  }
  if (status !== "Recording" && status !== "Paused")
    throw new UserFacingError("Nothing is being recorded.", 409);
  const pieces = await (await chunks()).countDocuments({ appointmentId: id });
  await db.telehealth.updateOne(
    { _id: call._id },
    {
      $set: {
        "recording.status": "Available",
        "recording.availableAt": now,
        "recording.durationSec": input.durationSec,
        "recording.retentionUntil": new Date(now.getTime() + RECORDING_RETENTION_DAYS * 86_400_000),
        "recording.segments": [{ start: call.recording.segments[0]?.start ?? now, end: now }],
        "recording.media": {
          video: null,
          audio: pieces ? `/api/care/sessions/${id.toHexString()}/recording` : null,
        },
      },
      $push: { events: { at: now, text: `Recording stopped by ${u.name}` } },
    },
  );
  await audit(u, `Stopped recording an in-person session (${input.durationSec} s)`, visit.clientId);
  return { ok: true, status: "Available" };
}

/** One piece of audio, in order, while the session is being recorded. */
export async function addChunk(
  u: UserDoc,
  id: ObjectId,
  seq: number,
  mime: string,
  body: ArrayBuffer,
) {
  const { db, visit, mine } = await own(u, id);
  if (!mine) throw new UserFacingError("Only the session's therapist records it.", 409);
  if (!Number.isInteger(seq) || seq < 0 || seq > 2000)
    throw new UserFacingError("Bad piece number.");
  if (!body.byteLength) return { ok: true };
  if (body.byteLength > MAX_CHUNK_BYTES) throw new UserFacingError("That piece is too large.", 400);
  if (!/^audio\/(webm|ogg|mp4)/.test(mime)) throw new UserFacingError("Audio only.", 400);
  const call = await db.telehealth.findOne({ appointmentId: visit._id });
  if (!call || !["Recording", "Paused"].includes(call.recording.status))
    throw new UserFacingError("Recording isn't running.", 409);
  await (
    await chunks()
  ).updateOne(
    { appointmentId: id, seq },
    {
      $setOnInsert: {
        _id: new ObjectId(),
        appointmentId: id,
        seq,
        data: new Binary(new Uint8Array(body)),
        mime: mime.split(";")[0] ?? "audio/webm",
      },
    },
    { upsert: true },
  );
  return { ok: true };
}

/** The recording's audio for playback: the treating therapist or a Clinical Lead, logged each time. */
export async function playback(u: UserDoc, id: ObjectId) {
  const { db, visit, mine } = await own(u, id);
  const lead = isLead(u);
  if (!mine && !lead) throw new UserFacingError("Recording not found.", 404);
  const call = await db.telehealth.findOne({ appointmentId: visit._id });
  if (!call || call.recording.deleted || call.recording.status !== "Available")
    throw new UserFacingError("The recording isn't available.", 404);
  if (call.recording.restricted && !lead)
    throw new UserFacingError("Access to this recording is restricted.", 409);
  await db.telehealth.updateOne(
    { _id: call._id },
    {
      $push: {
        accessLog: { byName: u.name, purpose: "Playback", action: "Played", at: new Date() },
      },
    },
  );
  const list = await (await chunks()).find({ appointmentId: id }, { sort: { seq: 1 } }).toArray();
  if (!list.length) throw new UserFacingError("The recording has no audio.", 404);
  return { mime: list[0]?.mime ?? "audio/webm", parts: list.map((c) => c.data.buffer) };
}
