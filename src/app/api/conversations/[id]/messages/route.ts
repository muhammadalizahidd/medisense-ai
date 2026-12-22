import { after } from "next/server";
import { requireUser } from "@/server/auth";
import { replyWhileAway } from "@/server/away-reply";
import { listMessages, messageSchema, sendMessage } from "@/server/chat";
import { handle, parseId, readJson } from "@/server/http";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  return handle(async () => {
    const user = await requireUser("therapist", "client", "admin");
    const before = new URL(request.url).searchParams.get("before");
    const date = before ? new Date(before) : undefined;
    return {
      messages: await listMessages(
        user,
        parseId((await params).id),
        date && !Number.isNaN(date.getTime()) ? date : undefined,
      ),
    };
  });
}

export async function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const user = await requireUser("therapist", "client", "admin");
    const { body } = await readJson(request, messageSchema);
    const id = parseId((await params).id);
    const message = await sendMessage(user, id, body);
    after(() => replyWhileAway(user, id, body));
    return { message };
  });
}
