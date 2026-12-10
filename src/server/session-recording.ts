import "server-only";
import { Binary, type ObjectId } from "mongodb";
import { z } from "zod";
import { recordingControls, recordingTransition } from "@/lib/live/assess";
import { RECORDING_RETENTION_DAYS } from "@/lib/live/telehealth";
import { recordedSeconds, type AssessRecording } from "./assess";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { audit } from "./live";
import type { UserDoc } from "./models";
import {
  canDeleteRecording,
  canPlayRecording,
  extFor,
  load,
  modeOf,
  sessionExts,
  viewOf,
} from "./sessions";

/*
 * The voice recording of a session (audio only). It starts when the clinician checks in, with
 * the recording left on, and ends with the session. Audio arrives in small parts, so a long
 * session survives a dropped connection. Only the treating clinician records; they and a Clinical
 * Lead who manages recordings may play it, and every play is written to its log.
 */

interface ChunkDoc {
  _id: string;
  appointmentId: ObjectId;
  seq: number;
  data: Binary;
  at: Date;
}

export const MAX_CHUNK_BYTES = 1_000_000;
const MAX_CHUNKS = 20_000;

export const recordingControlSchema = z.object({ type: z.enum(recordingControls) });
export const recordingDeleteSchema = z.object({
  reason: z.string().trim().min(5, "Say why the recording is being deleted.").max(400),
});

async function chunks() {
  const { db } = await collections();
  return db.collection<ChunkDoc>("sessionAudio");
}

async function ensureIndex() {
  await (await chunks()).createIndex({ appointmentId: 1, seq: 1 }, { unique: true });
}

/** The one recording move at a time: start, pause, resume or stop. */
export async function sessionRecordingControl(
  u: UserDoc,
  id: ObjectId,
  control: (typeof recordingControls)[number],
) {
  const { a } = await load(id);
  if (viewOf(u, a) !== "edit")
    throw new UserFacingError("Only the treating clinician can record this session.", 409);
  const e = await extFor(a);
  if (modeOf(a) === "Telehealth")
    throw new UserFacingError(
      "This is a telehealth visit: the room records it, so there is no second recording.",
      409,
    );
  const current = e.recording && !e.recording.deleted ? e.recording : null;
  const next = recordingTransition(current?.status ?? null, control, {
    consent: e.recordingConsent ? "Obtained" : "Pending",
    started: Boolean(a.checkIn) && !a.checkOut,
  });
  if ("error" in next) throw new UserFacingError(next.error.replace("assessment", "session"), 409);

  const now = new Date();
  const base: AssessRecording = current ?? {
    status: "recording",
    consentBy: e.recordingConsent?.by ?? "",
    segments: [],
    durationSec: 0,
    chunkCount: 0,
    byteSize: 0,
    mime: "audio/webm",
    retentionUntil: new Date(now.getTime() + RECORDING_RETENTION_DAYS * 86_400_000),
    deleted: null,
    accessLog: [],
  };
  const segments = base.segments.map((s) => ({ ...s }));
  if (control === "start" || control === "resume") segments.push({ start: now, end: null });
  else {
    const open = segments.at(-1);
    if (open && !open.end) open.end = now;
  }
  const updated: AssessRecording = { ...base, status: next.status, segments };
  updated.durationSec = recordedSeconds(updated, now);
  const label = { start: "started", pause: "paused", resume: "resumed", stop: "stopped" }[control];
  if (control === "start") await ensureIndex();
  await (
    await sessionExts()
  ).updateOne(
    { _id: a._id },
    {
      $set: { recording: updated },
      $push: { timeline: { at: now, by: u.name, action: `Voice recording ${label}`, reason: "" } },
    },
  );
  await audit(u, `Session ${e.ref}: voice recording ${label}`, a.clientId);
  return { ok: true, status: next.status };
}

/**
 * Stores one part. Sending the same number twice changes nothing, so a retry is always safe. A part
 * that arrives just after the session ended is still kept: the last ten seconds are not lost.
 */
export async function putSessionChunk(
  u: UserDoc,
  id: ObjectId,
  seq: number,
  bytes: Buffer,
  mime: string,
) {
  if (!Number.isInteger(seq) || seq < 0 || seq >= MAX_CHUNKS)
    throw new UserFacingError("That audio part is out of range.");
  if (!bytes.length) throw new UserFacingError("That audio part was empty.");
  if (bytes.length > MAX_CHUNK_BYTES)
    throw new UserFacingError("That audio part is too large.", 400);
  if (!/^audio\/(webm|mp4|ogg)/.test(mime)) throw new UserFacingError("Only audio is accepted.");
  const { a } = await load(id);
  if (viewOf(u, a) !== "edit")
    throw new UserFacingError("Only the treating clinician can record this session.", 409);
  const e = await extFor(a);
  if (!e.recording || e.recording.deleted)
    throw new UserFacingError("There is no recording to add this to.", 409);

  const res = await (
    await chunks()
  ).updateOne(
    { _id: `${id.toHexString()}:${seq}` },
    { $setOnInsert: { appointmentId: id, seq, data: new Binary(bytes), at: new Date() } },
    { upsert: true },
  );
  const added = res.upsertedCount > 0;
  if (added)
    await (
      await sessionExts()
    ).updateOne(
      { _id: a._id },
      {
        $inc: { "recording.chunkCount": 1, "recording.byteSize": bytes.length },
        $set: { "recording.mime": mime.split(";")[0]! },
      },
    );
  return { ok: true, stored: added };
}

/** The joined audio for playback, and a line in the access log for whoever asked. */
export async function readSessionAudio(u: UserDoc, id: ObjectId, purpose: string) {
  const { a } = await load(id);
  if (!canPlayRecording(u, viewOf(u, a)))
    throw new UserFacingError("You can't play this recording.", 409);
  const e = await extFor(a);
  if (!e.recording || e.recording.deleted) throw new UserFacingError("There is no recording.", 404);
  if (e.recording.status !== "stopped")
    throw new UserFacingError("Play it once the recording has ended.", 409);
  const parts = await (await chunks()).find({ appointmentId: id }).sort({ seq: 1 }).toArray();
  if (!parts.length) throw new UserFacingError("No audio was saved.", 404);
  const now = new Date();
  await (
    await sessionExts()
  ).updateOne(
    { _id: a._id },
    { $push: { "recording.accessLog": { byName: u.name, purpose, action: "Played", at: now } } },
  );
  await audit(u, `Session ${e.ref}: played the voice recording`, a.clientId);
  return {
    bytes: Buffer.concat(parts.map((p) => Buffer.from(p.data.buffer))),
    mime: e.recording.mime,
  };
}

/** Removes the audio but keeps the fact, who removed it and why. Clinical Lead only. */
export async function deleteSessionRecording(u: UserDoc, id: ObjectId, reason: string) {
  if (!canDeleteRecording(u))
    throw new UserFacingError("Only a Clinical Lead can delete a recording.", 409);
  const { a } = await load(id);
  const e = await extFor(a);
  if (!e.recording || e.recording.deleted)
    throw new UserFacingError("There is no recording to delete.", 404);
  if (e.recording.status !== "stopped")
    throw new UserFacingError("Wait until the recording has ended.", 409);
  const now = new Date();
  await (await chunks()).deleteMany({ appointmentId: id });
  await (
    await sessionExts()
  ).updateOne(
    { _id: a._id },
    {
      $set: {
        "recording.deleted": { reason, byName: u.name, at: now },
        "recording.chunkCount": 0,
        "recording.byteSize": 0,
      },
      $push: {
        "recording.accessLog": { byName: u.name, purpose: reason, action: "Deleted", at: now },
        timeline: { at: now, by: u.name, action: "Voice recording deleted", reason },
      },
    },
  );
  await audit(u, `Session ${e.ref}: voice recording deleted (${reason})`, a.clientId);
  return { ok: true };
}
