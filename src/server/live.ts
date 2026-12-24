import "server-only";
import { ObjectId } from "mongodb";
import { clearCache } from "./cache";
import { collections } from "./db";
import type { LiveEventType, UserDoc } from "./models";

export async function publish(
  userIds: ObjectId[],
  type: LiveEventType,
  payload: Record<string, unknown> = {},
) {
  // Something changed: lists read from the cache are loaded fresh next time.
  clearCache();
  if (!userIds.length) return;
  const { events } = await collections();
  // Typing is sent every few seconds and nobody needs it relayed.
  const family = type === "typing" ? [] : await managersOf(userIds);
  const everyone = [...userIds, ...family.map((f) => f.managerId)].filter(
    (id, i, all) => all.findIndex((x) => x.equals(id)) === i,
  );
  await events.insertOne({
    _id: new ObjectId(),
    userIds: everyone,
    type,
    payload,
    createdAt: new Date(),
  });
}

/**
 * The accounts that manage any of these people. Looked up here, inside publish and notify, so
 * everything sent to a family member also reaches the person looking after them.
 */
async function managersOf(userIds: ObjectId[]) {
  const { clients } = await collections();
  const members = await clients
    .find(
      { userId: { $in: userIds }, familyOf: { $type: "objectId" } },
      { projection: { name: 1, familyOf: 1 } },
    )
    .toArray();
  return members.flatMap((c) => (c.familyOf ? [{ managerId: c.familyOf, name: c.name }] : []));
}

/** Stores a notification and pushes it to the person straight away. */
export async function notify(
  userIds: ObjectId[],
  note: { title: string; body: string; href: string },
  /** Whoever caused it, who doesn't need telling. */
  except?: ObjectId,
) {
  if (!userIds.length) return;
  const { notifications } = await collections();
  const createdAt = new Date();
  await notifications.insertMany(
    userIds.map((userId) => ({ _id: new ObjectId(), userId, ...note, read: false, createdAt })),
  );
  await publish(userIds, "notification", { title: note.title });
  const family = (await managersOf(userIds)).filter((f) => !except?.equals(f.managerId));
  if (!family.length) return;
  await notifications.insertMany(
    family.map((f) => ({
      _id: new ObjectId(),
      userId: f.managerId,
      ...note,
      title: `For ${f.name.split(" ")[0]}: ${note.title}`,
      read: false,
      createdAt,
    })),
  );
}

export async function audit(actor: UserDoc, action: string, clientId: ObjectId | null) {
  const { audit } = await collections();
  await audit.insertOne({
    _id: new ObjectId(),
    actorId: actor._id,
    actorName: actor.name,
    action,
    clientId,
    at: new Date(),
  });
}

/** Everyone who can be signed in, for changes that affect the whole organisation. */
export async function allUserIds() {
  const { users } = await collections();
  const all = await users.find({ disabled: { $ne: true } }, { projection: { _id: 1 } }).toArray();
  return all.map((u) => u._id);
}

export async function adminIds() {
  const { users } = await collections();
  const admins = await users.find({ role: "admin" }, { projection: { _id: 1 } }).toArray();
  return admins.map((a) => a._id);
}
