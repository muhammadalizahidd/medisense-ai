import "server-only";
import { Binary, type ObjectId } from "mongodb";
import { z } from "zod";
import { recordingControls, recordingTransition } from "@/lib/live/assess";
import { RECORDING_RETENTION_DAYS } from "@/lib/live/telehealth";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { audit } from "./live";
import { can } from "./permissions";
import type { UserDoc } from "./models";
import { extFor, exts, load, recordedSeconds, viewOf, type AssessRecording } from "./assess";

/*
 * The voice recording of an assessment (audio only). Audio arrives in small chunks, so a long
 * assessment survives a dropped connection and no document nears the database's size limit. Only
 * the assessing therapist records; the therapist and a Clinical Lead (the permission that already
 * manages telehealth recordings) may play or delete it, and every play is written to its log.
 */

interface ChunkDoc {
  _id: string;
  assessmentId: ObjectId;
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
  return db.collection<ChunkDoc>("assessAudio");
}

async function ensureIndex() {
  await (await chunks()).createIndex({ assessmentId: 1, seq: 1 }, { unique: true });
}

const canPlayOf = (u: UserDoc, edit: boolean) => edit || can(u, "recordings.manage");

/** The one recording move at a time: start, pause, resume or stop. */
export async function recordingControl(
  u: UserDoc,
  id: ObjectId,
  control: (typeof recordingControls)[number],
) {
  const { a } = await load(id);
  const access = viewOf(u, a);
  if (!access.edit)
    throw new UserFacingError("Only the assessing therapist can record this assessment.", 409);
  const e = await extFor(a);
  if (control === "start" && e.mode === "Telehealth")
    throw new UserFacingError(
      "This is a telehealth visit: the room records it, so there is no second recording.",
      409,
    );
  const current = e.recording && !e.recording.deleted ? e.recording : null;
  const next = recordingTransition(current?.status ?? null, control, {
    consent: e.recordingConsent ?? "Pending",
    started: Boolean(e.startedAt),
  });
  if ("error" in next) throw new UserFacingError(next.error, 409);

  const now = new Date();
  const base: AssessRecording = current ?? {
    status: "recording",
    consentBy: e.consentLog?.recording?.by ?? "",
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
    await exts()
  ).updateOne(
    { _id: a._id },
    {
      $set: { recording: updated },
      $push: { history: { at: now, by: u.name, action: `Voice recording ${label}`, reason: "" } },
    },
  );
  await audit(u, `Assessment ${e.ref}: voice recording ${label}`, a.clientId);
  return { ok: true, status: next.status };
}

/** Stores one chunk. Sending the same number twice changes nothing, so a retry is always safe. */
export async function putChunk(u: UserDoc, id: ObjectId, seq: number, bytes: Buffer, mime: string) {
  if (!Number.isInteger(seq) || seq < 0 || seq >= MAX_CHUNKS)
    throw new UserFacingError("That audio part is out of range.");
  if (!bytes.length) throw new UserFacingError("That audio part was empty.");
  if (bytes.length > MAX_CHUNK_BYTES)
    throw new UserFacingError("That audio part is too large.", 400);
  if (!/^audio\/(webm|mp4|ogg)/.test(mime)) throw new UserFacingError("Only audio is accepted.");
  const { a } = await load(id);
  if (!viewOf(u, a).edit)
    throw new UserFacingError("Only the assessing therapist can record this assessment.", 409);
  const e = await extFor(a);
  if (!e.recording || e.recording.deleted)
    throw new UserFacingError("There is no recording to add this to.", 409);

  const col = await chunks();
  const res = await col.updateOne(
    { _id: `${id.toHexString()}:${seq}` },
    {
      $setOnInsert: {
        assessmentId: id,
        seq,
        data: new Binary(bytes),
        at: new Date(),
      },
    },
    { upsert: true },
  );
  const added = res.upsertedCount > 0;
  if (added)
    await (
      await exts()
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
export async function readAudio(u: UserDoc, id: ObjectId, purpose: string) {
  const { a } = await load(id);
  const access = viewOf(u, a);
  if (access.view !== "clinical" || !canPlayOf(u, access.edit))
    throw new UserFacingError("You can't play this recording.", 409);
  const e = await extFor(a);
  if (!e.recording || e.recording.deleted) throw new UserFacingError("There is no recording.", 404);
  if (e.recording.status !== "stopped")
    throw new UserFacingError("Play it once the recording has ended.", 409);
  const parts = await (await chunks()).find({ assessmentId: id }).sort({ seq: 1 }).toArray();
  if (!parts.length) throw new UserFacingError("No audio was saved.", 404);
  const now = new Date();
  await (
    await exts()
  ).updateOne(
    { _id: a._id },
    { $push: { "recording.accessLog": { byName: u.name, purpose, action: "Played", at: now } } },
  );
  await audit(u, `Assessment ${e.ref}: played the voice recording`, a.clientId);
  return {
    bytes: Buffer.concat(parts.map((p) => Buffer.from(p.data.buffer))),
    mime: e.recording.mime,
  };
}

/** Removes the audio but keeps the fact, who removed it and why. Clinical Lead only. */
export async function deleteRecording(u: UserDoc, id: ObjectId, reason: string) {
  if (!can(u, "recordings.manage"))
    throw new UserFacingError("Only a Clinical Lead can delete a recording.", 409);
  const { a } = await load(id);
  const e = await extFor(a);
  if (!e.recording || e.recording.deleted)
    throw new UserFacingError("There is no recording to delete.", 404);
  if (e.recording.status !== "stopped")
    throw new UserFacingError("Wait until the recording has ended.", 409);
  const now = new Date();
  await (await chunks()).deleteMany({ assessmentId: id });
  await (
    await exts()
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
        history: { at: now, by: u.name, action: "Voice recording deleted", reason },
      },
    },
  );
  await audit(u, `Assessment ${e.ref}: voice recording deleted (${reason})`, a.clientId);
  return { ok: true };
}
