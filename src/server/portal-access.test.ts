import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserDoc } from "./models";

/* A new password ends the old one everywhere, and no two people ever share an email. */

type Row = { _id: ObjectId } & Record<string, unknown>;
const db = vi.hoisted(() => ({
  users: [] as Row[],
  clients: [] as Row[],
  signedOut: [] as string[],
}));

vi.mock("./db", () => {
  const same = (a: unknown, b: unknown) => {
    if (b && typeof b === "object" && "$ne" in b) return String(a) !== String(b.$ne);
    if (b && typeof b === "object" && "$in" in b)
      return (b.$in as unknown[]).map(String).includes(String(a));
    return String(a ?? null) === String(b ?? null);
  };
  const table = (rows: () => Row[]) => {
    const hits = (q: object) =>
      rows().filter((r) => Object.entries(q).every(([k, v]) => same(r[k], v)));
    const cursor = (q: object) => ({
      sort: () => cursor(q),
      toArray: async () => hits(q),
    });
    return {
      findOne: async (q: object) => hits(q)[0] ?? null,
      find: cursor,
      updateOne: async (q: object, u: { $set: Record<string, unknown> }) => {
        const row = hits(q)[0];
        for (const [k, v] of Object.entries(u.$set)) {
          const [head = "", tail] = k.split(".");
          if (row) row[head] = tail ? { ...(row[head] as object), [tail]: v } : v;
        }
      },
    };
  };
  return {
    collections: async () => ({
      users: table(() => db.users),
      clients: table(() => db.clients),
      sessions: {
        deleteMany: async (q: { userId: ObjectId }) => void db.signedOut.push(String(q.userId)),
      },
    }),
  };
});
vi.mock("./auth", () => ({ hashPassword: async (p: string) => `hash:${p}` }));
vi.mock("./live", () => ({ audit: async () => undefined, publish: async () => undefined }));

import { changePortalAccess, portalAccess } from "./portal-access";

const admin = { _id: new ObjectId(), name: "Jo Marsh" } as UserDoc;
const person = (name: string, user: object = {}, client: object = {}) => {
  const userId = new ObjectId();
  const _id = new ObjectId();
  db.users.push({ _id: userId, role: "client", name, email: `${name}@example.test`, ...user });
  db.clients.push({ _id, userId, name, email: `${name}@example.test`, ...client });
  return { _id, userId };
};
const userOf = (id: ObjectId) => db.users.find((u) => u._id.equals(id));

beforeEach(() => {
  db.users = [];
  db.clients = [];
  db.signedOut = [];
});

describe("issuing a password", () => {
  it("replaces the old one, signs them out and ends sign-in by record number", async () => {
    const p = person("ana", { passwordHash: "old", invite: { codeHash: "x" } });
    const done = await changePortalAccess(admin, p._id, { type: "issue", email: "" });
    const password = done.login?.temporaryPassword ?? "";
    expect(userOf(p.userId)).toMatchObject({
      passwordHash: `hash:${password}`,
      mustChangePassword: true,
      invite: null,
    });
    expect(db.signedOut).toEqual([String(p.userId)]);
    expect(done.access).toMatchObject({
      status: "issued",
      issued: { byName: "Jo Marsh", passedOn: null },
    });
    expect(JSON.stringify(done.access)).not.toContain(password);
  });

  it("refuses an email someone else signs in with", async () => {
    person("ben");
    const p = person("ana");
    await expect(
      changePortalAccess(admin, p._id, { type: "issue", email: "Ben@example.test" }),
    ).rejects.toThrow(/Another account/);
  });

  it("needs a real email, and gives a managed member their own sign-in", async () => {
    const main = person("ana");
    const child = person(
      "milo",
      { login: "managed", email: "pending-1@intake.medisense.invalid" },
      { familyOf: main.userId, email: "" },
    );
    await expect(
      changePortalAccess(admin, child._id, { type: "issue", email: "" }),
    ).rejects.toThrow(/own email/);
    await changePortalAccess(admin, child._id, { type: "issue", email: "milo@example.test" });
    expect(userOf(child.userId)?.login).toBe("own");
    expect((await portalAccess(main._id)).members).toEqual([
      { clientId: String(child._id), name: "milo", ownLogin: true },
    ]);
  });

  it("records who passed it on", async () => {
    const p = person("ana");
    await expect(
      changePortalAccess(admin, p._id, { type: "passedOn", how: "Phone call" }),
    ).rejects.toThrow();
    await changePortalAccess(admin, p._id, { type: "issue", email: "" });
    const { access } = await changePortalAccess(admin, p._id, {
      type: "passedOn",
      how: "Phone call",
    });
    expect(access.issued?.passedOn).toMatchObject({ how: "Phone call", byName: "Jo Marsh" });
  });
});
