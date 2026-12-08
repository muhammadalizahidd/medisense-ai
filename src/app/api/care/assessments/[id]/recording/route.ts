import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import {
  deleteRecording,
  MAX_CHUNK_BYTES,
  recordingControl,
  putChunk,
  readAudio,
  recordingControlSchema,
  recordingDeleteSchema,
} from "@/server/assess-recording";
import { handle, parseId, readJson, UserFacingError } from "@/server/http";

type Params = { params: Promise<{ id: string }> };

/** Start, pause, resume or stop the voice recording of an assessment. */
export async function POST(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const { type } = await readJson(request, recordingControlSchema);
    return recordingControl(user, parseId((await params).id), type);
  });
}

/** One chunk of audio; the number makes a retry harmless. */
export async function PUT(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const seq = Number(request.headers.get("x-chunk-seq"));
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length > MAX_CHUNK_BYTES)
      throw new UserFacingError("That audio part is too large.", 400);
    return putChunk(
      user,
      parseId((await params).id),
      seq,
      bytes,
      request.headers.get("content-type") ?? "",
    );
  });
}

/** The recording for playback. The reason is written to the access log. */
export async function GET(request: Request, { params }: Params) {
  try {
    const user = await requireUser("admin", "therapist");
    const purpose = new URL(request.url).searchParams.get("purpose")?.slice(0, 200) || "Review";
    const { bytes, mime } = await readAudio(user, parseId((await params).id), purpose);
    return new NextResponse(new Uint8Array(bytes), {
      headers: { "content-type": mime, "cache-control": "private, no-store" },
    });
  } catch (error) {
    // The shared wrapper builds JSON errors, which is right for a failed fetch here too.
    return handle(async () => {
      throw error;
    });
  }
}

export async function DELETE(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("admin");
    const { reason } = await readJson(request, recordingDeleteSchema);
    return deleteRecording(user, parseId((await params).id), reason);
  });
}
