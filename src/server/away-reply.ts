import "server-only";
import type { ObjectId } from "mongodb";
import { loadFlow } from "./admin-flow";
import { sendMessage } from "./chat";
import { collections } from "./db";
import { serverLog } from "./log";
import { notify } from "./live";
import type { UserDoc } from "./models";

const URGENT = /\b(urgent|emergency|asap|right away|straight away|fell|fall|hospital|hurt)\b/i;

/**
 * A family wrote to a therapist who is on approved leave: their saved away message goes back
 * once per leave, and a message that sounds urgent is passed to admin.
 */
export async function replyWhileAway(family: UserDoc, conversationId: ObjectId, body: string) {
  if (family.role !== "client") return;
  try {
    const { conversations, messages, users } = await collections();
    const care = await conversations.findOne({ _id: conversationId });
    if (!care) return;
    const therapist = await users.findOne({
      _id: { $in: care.memberIds },
      role: "therapist",
    });
    if (!therapist) return;
    const name = therapist.name.toLowerCase();
    const away = (await loadFlow()).therapists.find((t) => t.name.toLowerCase() === name)?.away;
    if (!away || away.fromD > 0 || away.toD < 0) return;
    const text = away.text.replace(/^["“]|["”]$/g, "");
    const sent = await messages.findOne({ conversationId, senderId: therapist._id, body: text });
    if (!sent) await sendMessage(therapist, conversationId, text);
    if (URGENT.test(body)) {
      const admins = await users
        .find({ role: "admin", disabled: { $ne: true } }, { projection: { _id: 1 } })
        .toArray();
      await notify(
        admins.map((a) => a._id),
        {
          title: "Urgent message while a therapist is away",
          body: `${family.name} wrote to ${therapist.name}, who is on leave.`,
          href: "/care/messages",
        },
      );
    }
  } catch (error) {
    serverLog(`[away-reply] ${String(error)}`);
  }
}
