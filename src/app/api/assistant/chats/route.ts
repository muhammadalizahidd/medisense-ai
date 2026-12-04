import { requireUser } from "@/server/auth";
import { deleteChat, getChat, listChats, saveChat } from "@/server/assistant-chats";
import { handle } from "@/server/http";

/** The signed-in person's saved Ask Medisense chats, or one chat with ?id=. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const id = new URL(request.url).searchParams.get("id");
    return id ? getChat(user, id) : { chats: await listChats(user) };
  });
}

type Body =
  { action: "save"; id?: string | null; exchanges: unknown } | { action: "delete"; id: string };

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = (await request.json().catch(() => null)) as Body | null;
    if (body?.action === "delete") {
      await deleteChat(user, String(body.id));
      return { ok: true };
    }
    return saveChat(user, { id: body?.id ?? null, exchanges: body?.exchanges });
  });
}
