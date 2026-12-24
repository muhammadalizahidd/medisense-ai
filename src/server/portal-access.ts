import "server-only";
import type { ObjectId } from "mongodb";
import { z } from "zod";
import type { PortalAccessDto } from "@/lib/live/types";
import { hashPassword } from "./auth";
import { clearCache } from "./cache";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { audit, publish } from "./live";
import type { UserDoc } from "./models";
import { temporaryPassword } from "./temp-password";

/*
 * A patient's sign-in and family, as the office manages them from the patient's record. Passwords
 * are given out by a person: each is shown once, and the record keeps only who issued it and when.
 */

export const portalAccessSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("issue"), email: z.string().trim().max(200).default("") }),
  z.object({
    type: z.literal("passedOn"),
    how: z.enum(["Phone call", "Text", "Email", "In person"]),
  }),
]);

/** Accounts made without an email hold an address that can't receive mail. */
const realEmail = (email: string) => (/@intake\.medisense\.invalid$/.test(email) ? "" : email);

async function load(clientId: ObjectId) {
  const { clients, users } = await collections();
  const client = await clients.findOne({ _id: clientId });
  if (!client) throw new UserFacingError("Patient not found.", 404);
  const account = await users.findOne({ _id: client.userId, role: "client" });
  return { client, account };
}

export async function portalAccess(clientId: ObjectId): Promise<PortalAccessDto> {
  const { clients, users } = await collections();
  const { client, account } = await load(clientId);
  const [manager, managerRecord, members] = await Promise.all([
    client.familyOf ? users.findOne({ _id: client.familyOf }) : null,
    client.familyOf ? clients.findOne({ userId: client.familyOf, familyOf: null }) : null,
    clients.find({ familyOf: client.userId }).sort({ name: 1 }).toArray(),
  ]);
  const accounts = await users
    .find({ _id: { $in: members.map((m) => m.userId) } }, { projection: { login: 1 } })
    .toArray();
  const issued = account?.credentials;
  const email = realEmail(account?.email ?? "");
  return {
    status:
      account?.login === "managed"
        ? "managed"
        : !account?.passwordHash
          ? "none"
          : account.mustChangePassword
            ? "issued"
            : "active",
    closed: !!account?.disabled,
    email,
    issued: issued
      ? {
          at: issued.issuedAt.toISOString(),
          byName: issued.issuedBy.name,
          passedOn: issued.passedOn && {
            at: issued.passedOn.at.toISOString(),
            how: issued.passedOn.how,
            byName: issued.passedOn.byName,
          },
        }
      : null,
    lastSignIn: account?.lastSignInAt?.toISOString() ?? null,
    managedBy: manager && {
      name: manager.name,
      clientId: managerRecord?._id.toHexString() ?? null,
    },
    members: members.map((m) => ({
      clientId: m._id.toHexString(),
      name: m.name,
      ownLogin: accounts.some((a) => a._id.equals(m.userId) && a.login !== "managed"),
    })),
  };
}

export async function changePortalAccess(
  admin: UserDoc,
  clientId: ObjectId,
  input: z.infer<typeof portalAccessSchema>,
) {
  const { clients, users, sessions } = await collections();
  const { client, account } = await load(clientId);
  if (!account) throw new UserFacingError("This patient has no account to sign in with.", 409);

  if (input.type === "passedOn") {
    if (!account.credentials)
      throw new UserFacingError("There is no password waiting to be passed on.", 409);
    await users.updateOne(
      { _id: account._id },
      {
        $set: {
          "credentials.passedOn": { at: new Date(), how: input.how, byName: admin.name },
        },
      },
    );
    await audit(admin, `Passed on the portal sign-in details: ${input.how}`, clientId);
    return { access: await portalAccess(clientId) };
  }

  if (account.disabled)
    throw new UserFacingError("This account is closed. Reopen it before issuing a password.", 409);
  const email = (input.email || realEmail(account.email)).toLowerCase();
  if (!z.email().safeParse(email).success)
    throw new UserFacingError("Add this patient's own email first.");
  if (email !== account.email) {
    const taken = await users.findOne({ email, _id: { $ne: account._id } });
    if (taken) throw new UserFacingError("Another account already signs in with that email.", 409);
  }
  const password = temporaryPassword();
  try {
    await users.updateOne(
      { _id: account._id },
      {
        $set: {
          email,
          login: "own",
          passwordHash: await hashPassword(password),
          mustChangePassword: true,
          // Signing in with the record number stops once there is a password.
          invite: null,
          credentials: {
            issuedAt: new Date(),
            issuedBy: { id: admin._id, name: admin.name },
            passedOn: null,
          },
        },
      },
    );
  } catch (e) {
    if ((e as { code?: number }).code === 11000)
      throw new UserFacingError("Another account already signs in with that email.", 409);
    throw e;
  }
  await sessions.deleteMany({ userId: account._id });
  if (!realEmail(client.email)) await clients.updateOne({ _id: clientId }, { $set: { email } });
  clearCache();
  await audit(
    admin,
    account.login === "managed"
      ? "Gave this family member their own portal sign-in"
      : "Issued a new portal password",
    clientId,
  );
  await publish([admin._id], "care", { clientId: clientId.toHexString() });
  return {
    access: await portalAccess(clientId),
    login: { kind: "own" as const, name: client.name, email, temporaryPassword: password },
  };
}
