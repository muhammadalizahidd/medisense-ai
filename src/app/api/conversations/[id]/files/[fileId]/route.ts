import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { handle, parseId } from "@/server/http";
import { readFile } from "@/server/therapist-messages";

type Context = { params: Promise<{ id: string; fileId: string }> };

/** A file sent in a chat, only for the people in that chat. */
export async function GET(_: Request, { params }: Context) {
  let found: Awaited<ReturnType<typeof readFile>> | null = null;
  const failed = await handle(async () => {
    const user = await requireUser("therapist", "client", "admin");
    const { id, fileId } = await params;
    found = await readFile(user, parseId(id), parseId(fileId));
    return null;
  });
  const file = found as Awaited<ReturnType<typeof readFile>> | null;
  if (!file) return failed;
  return new NextResponse(new Uint8Array(file.data.buffer), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `inline; filename="${encodeURIComponent(file.name)}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
