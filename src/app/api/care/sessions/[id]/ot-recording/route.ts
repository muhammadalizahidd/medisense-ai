import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { handle, parseId, readJson, UserFacingError } from "@/server/http";
import {
  addChunk,
  MAX_CHUNK_BYTES,
  playback,
  recorderAction,
  recorderSchema,
} from "@/server/ot-session-recording";

type Params = { params: Promise<{ id: string }> };

/** Start, pause, resume or stop recording an in-person session. */
export async function POST(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("therapist");
    return recorderAction(
      user,
      parseId((await params).id),
      await readJson(request, recorderSchema),
    );
  });
}

/** One piece of the recording's audio, numbered by the x-seq header. */
export async function PUT(request: Request, { params }: Params) {
  return handle(async () => {
    const user = await requireUser("therapist");
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_CHUNK_BYTES) throw new UserFacingError("That piece is too large.", 400);
    return addChunk(
      user,
      parseId((await params).id),
      Number(request.headers.get("x-seq")),
      request.headers.get("content-type") ?? "",
      await request.arrayBuffer(),
    );
  });
}

/** Playback, streamed piece by piece. No download: the response is marked inline. */
export async function GET(_: Request, { params }: Params) {
  let failure: unknown = null;
  try {
    const user = await requireUser("admin", "therapist");
    const { mime, parts } = await playback(user, parseId((await params).id));
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const p of parts) controller.enqueue(new Uint8Array(p));
        controller.close();
      },
    });
    return new NextResponse(stream, {
      headers: {
        "Content-Type": mime,
        "Content-Disposition": "inline",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    failure = error;
  }
  return handle(async () => {
    throw failure;
  });
}
