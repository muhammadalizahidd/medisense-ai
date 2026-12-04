import "server-only";
import { ObjectId } from "mongodb";
import type { Answer } from "@/lib/knowledge/state";
import { collections } from "./db";
import { UserFacingError } from "./http";
import type { UserDoc } from "./models";

/*
 * Ask Medisense conversations, kept per person so a chat can be reopened later. Only the
 * finished question-and-answer pairs are stored; each person sees only their own chats.
 */

export type StoredExchange = {
  question: string;
  answer: Answer;
  engine: string;
  toolCalls: string[];
  notice: string | null;
};

type ChatDoc = {
  _id: ObjectId;
  userId: ObjectId;
  title: string;
  exchanges: StoredExchange[];
  createdAt: Date;
  updatedAt: Date;
};

export type AssistantChatSummary = { id: string; title: string; count: number; updatedAt: string };
export type AssistantChat = AssistantChatSummary & { exchanges: StoredExchange[] };

const MAX_EXCHANGES = 60;
const MAX_CHATS = 30;
const MAX_BYTES = 600_000;

async function chats() {
  const { db } = await collections();
  return db.collection<ChatDoc>("assistantChats");
}

function summary(c: ChatDoc): AssistantChatSummary {
  return {
    id: c._id.toHexString(),
    title: c.title,
    count: c.exchanges.length,
    updatedAt: c.updatedAt.toISOString(),
  };
}

function idOf(id: string) {
  if (!ObjectId.isValid(id)) throw new UserFacingError("That chat wasn't found.", 404);
  return new ObjectId(id);
}

/** The person's most recent chats, newest first. */
export async function listChats(u: UserDoc): Promise<AssistantChatSummary[]> {
  const list = await (
    await chats()
  )
    .aggregate<{ _id: ObjectId; title: string; count: number; updatedAt: Date }>([
      { $match: { userId: u._id } },
      { $sort: { updatedAt: -1 } },
      { $limit: MAX_CHATS },
      { $project: { title: 1, updatedAt: 1, count: { $size: "$exchanges" } } },
    ])
    .toArray();
  return list.map((c) => ({
    id: c._id.toHexString(),
    title: c.title,
    count: c.count,
    updatedAt: c.updatedAt.toISOString(),
  }));
}

export async function getChat(u: UserDoc, id: string): Promise<AssistantChat> {
  const c = await (await chats()).findOne({ _id: idOf(id), userId: u._id });
  if (!c) throw new UserFacingError("That chat wasn't found.", 404);
  return { ...summary(c), exchanges: c.exchanges };
}

function clean(list: unknown): StoredExchange[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (x): x is StoredExchange =>
        typeof x === "object" &&
        x !== null &&
        typeof (x as StoredExchange).question === "string" &&
        typeof (x as StoredExchange).answer === "object" &&
        (x as StoredExchange).answer !== null,
    )
    .slice(-MAX_EXCHANGES)
    .map((x) => ({
      question: x.question.slice(0, 500),
      answer: x.answer,
      engine: String(x.engine ?? "").slice(0, 120),
      toolCalls: Array.isArray(x.toolCalls) ? x.toolCalls.map(String).slice(0, 20) : [],
      notice: typeof x.notice === "string" ? x.notice.slice(0, 300) : null,
    }));
}

/** Creates or updates a chat with its finished exchanges; the first question becomes its title. */
export async function saveChat(
  u: UserDoc,
  input: { id?: string | null; exchanges: unknown },
): Promise<AssistantChatSummary> {
  const exchanges = clean(input.exchanges);
  if (!exchanges.length) throw new UserFacingError("There's nothing to save yet.", 400);
  if (JSON.stringify(exchanges).length > MAX_BYTES) exchanges.splice(0, exchanges.length / 2);
  const col = await chats();
  const now = new Date();
  const title = (exchanges[0]?.question ?? "Chat").slice(0, 90);
  if (input.id) {
    const updated = await col.findOneAndUpdate(
      { _id: idOf(input.id), userId: u._id },
      { $set: { exchanges, title, updatedAt: now } },
      { returnDocument: "after" },
    );
    if (updated) return summary(updated);
  }
  const doc: ChatDoc = {
    _id: new ObjectId(),
    userId: u._id,
    title,
    exchanges,
    createdAt: now,
    updatedAt: now,
  };
  await col.insertOne(doc);
  // Keep only the newest chats per person.
  const old = await col
    .find({ userId: u._id }, { projection: { _id: 1 } })
    .sort({ updatedAt: -1 })
    .skip(MAX_CHATS)
    .toArray();
  if (old.length) await col.deleteMany({ _id: { $in: old.map((o) => o._id) } });
  return summary(doc);
}

export async function deleteChat(u: UserDoc, id: string) {
  await (await chats()).deleteOne({ _id: idOf(id), userId: u._id });
}
