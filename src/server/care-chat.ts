import "server-only";
import { ObjectId } from "mongodb";
import { collections } from "./db";
import type { ClientDoc } from "./models";

/** The chat between a patient and the therapist looking after them, opened once they are matched. */
export async function openCareChat(
  client: Pick<ClientDoc, "_id" | "userId">,
  therapistId: ObjectId,
) {
  const { conversations, therapists } = await collections();
  const t = await therapists.findOne({ _id: therapistId }, { projection: { userId: 1 } });
  if (!t) return null;
  const chat = await conversations.findOneAndUpdate(
    { clientId: client._id, therapistId },
    {
      $setOnInsert: {
        _id: new ObjectId(),
        memberIds: [client.userId, t.userId],
        lastMessage: null,
        createdAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  return chat?._id ?? null;
}
