import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* An MRN runs in order, so on its own it must never open a record or show a referral. */

const MRN = "MRN-24122026-0001";
const state = vi.hoisted(() => ({
  tries: new Map<string, number>(),
  started: 0,
  referralEmail: "",
}));
const user = {
  _id: new ObjectId(),
  email: "sam@example.test",
  name: "Sam Example",
  role: "client",
  invite: {
    codeHash: createHash("sha256").update(MRN).digest("hex"),
    expiresAt: new Date(Date.now() + 86_400_000),
  },
};

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/server/auth", () => ({
  AuthError: class extends Error {},
  allowAttempt: () => true,
  hashPassword: async () => "hash",
  inviteMatches: (u: typeof user, code: string) =>
    u.invite.codeHash === createHash("sha256").update(code.toUpperCase()).digest("hex"),
  startSession: async () => {
    state.started += 1;
  },
}));
vi.mock("@/server/session-user", () => ({ sessionUser: async (u: { name: string }) => u }));
vi.mock("@/server/referrals", () => ({
  referralByCode: async (email: string, code: string) =>
    email === state.referralEmail && code === MRN ? { reference: "REF-1" } : null,
}));
vi.mock("@/server/db", () => ({
  DatabaseUnavailable: class extends Error {},
  collections: async () => ({
    users: {
      findOne: async (q: { email?: string }) => (q.email === user.email ? user : null),
      updateOne: async () => undefined,
    },
    db: {
      collection: () => ({
        deleteMany: async () => undefined,
        deleteOne: async ({ _id }: { _id: string }) => void state.tries.delete(_id),
        findOneAndUpdate: async ({ _id }: { _id: string }) => {
          const count = (state.tries.get(_id) ?? 0) + 1;
          state.tries.set(_id, count);
          return { count };
        },
      }),
    },
  }),
}));

import { POST } from "./route";

const send = (body: object) =>
  POST(
    new Request("http://localhost/api/auth/activate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  state.tries.clear();
  state.started = 0;
  state.referralEmail = "";
});

describe("signing in with an MRN", () => {
  it("refuses an MRN on its own", async () => {
    expect((await send({ code: MRN })).ok).toBe(false);
    expect(state.started).toBe(0);
  });

  it("refuses an MRN with someone else's email", async () => {
    expect((await send({ email: "other@example.test", code: MRN })).ok).toBe(false);
    expect(state.started).toBe(0);
  });

  it("opens the account when the email and MRN belong together", async () => {
    expect((await send({ email: user.email, code: MRN })).ok).toBe(true);
    expect(state.started).toBe(1);
  });

  it("says nothing about a waiting referral, whoever asks", async () => {
    state.referralEmail = "mum@example.test";
    const res = await send({ email: "mum@example.test", code: MRN });
    expect(res.ok).toBe(false);
    expect(JSON.stringify(await res.json())).not.toMatch(/REF-|pending/);
    expect(state.started).toBe(0);
  });

  it("stops after five wrong tries, even when the next one is right", async () => {
    for (let i = 2; i < 7; i += 1) await send({ email: user.email, code: `MRN-24122026-000${i}` });
    expect((await send({ email: user.email, code: MRN })).ok).toBe(false);
    expect(state.started).toBe(0);
  });
});
