import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { referralFromCareRequest } from "@/lib/live/care-request";
import { complete } from "@/lib/live/referral-fixture";
import type { FlowState, Patient, Referral } from "@/lib/admin-flow/types";
import type { ClientDoc, PatientAccessDoc, ReferralDoc, UserDoc } from "./models";

/* Accepting makes one real patient: never two, never half of one, never on a guess about whose email it is. */

type Row = { _id: unknown } & Record<string, unknown>;
const store = vi.hoisted(() => ({ tables: new Map<string, Row[]>(), failOn: "" }));

vi.mock("./db", () => {
  const same = (a: unknown, b: unknown) =>
    (a ?? null) === (b ?? null) || (!!a && !!b && String(a) === String(b));
  const hit = (row: Row, q: Record<string, unknown>) =>
    Object.entries(q).every(([k, v]) => same(row[k], v));
  const table = (name: string) => {
    const rows = () => {
      if (!store.tables.has(name)) store.tables.set(name, []);
      return store.tables.get(name) as Row[];
    };
    return {
      findOne: async (q: Record<string, unknown>) =>
        structuredCloneIds(rows().find((r) => hit(r, q))) ?? null,
      insertOne: async (row: Row) => {
        if (store.failOn === name) throw new Error(`${name} failed`);
        if (rows().some((r) => same(r._id, row._id)))
          throw Object.assign(new Error("dup"), { code: 11000 });
        rows().push(row);
      },
      updateMany: async () => undefined,
      updateOne: async (
        q: Record<string, unknown>,
        u: { $set?: object; $push?: Record<string, { $each: unknown[] }> },
      ) => {
        const row = rows().find((r) => hit(r, q));
        if (!row) return { matchedCount: 0 };
        Object.assign(row, u.$set);
        for (const [k, v] of Object.entries(u.$push ?? {}))
          row[k] = [...((row[k] as unknown[]) ?? []), ...v.$each];
        return { matchedCount: 1 };
      },
    };
  };
  const structuredCloneIds = <T>(x: T): T => (x ? { ...x } : x);
  const client = {
    startSession: () => ({
      // Rolls every table back when a step fails, as the database does.
      withTransaction: async (run: () => Promise<void>) => {
        const before = new Map([...store.tables].map(([k, v]) => [k, v.map((r) => ({ ...r }))]));
        try {
          await run();
        } catch (e) {
          store.tables = before;
          throw e;
        }
      },
      endSession: async () => undefined,
    }),
  };
  return {
    collections: async () => ({
      db: { client },
      users: table("users"),
      clients: table("clients"),
      referrals: table("referrals"),
      patientAccess: table("patientAccess"),
      documents: table("documents"),
    }),
  };
});
vi.mock("./auth", () => ({ hashPassword: async (p: string) => `hash:${p}` }));
vi.mock("./live", () => ({
  adminIds: async () => [],
  audit: async () => undefined,
  notify: async () => undefined,
  publish: async () => undefined,
}));
vi.mock("./mrn", () => ({ nextMrn: async () => "MRN-24122026-0009" }));
vi.mock("./people-live", () => ({ LIVE_DISCIPLINE: { OT: "Occupational Therapy" } }));
vi.mock("./photos", () => ({ carryReferralPhoto: async () => undefined }));
vi.mock("./referral-inbox", () => ({ carryIntakeFiles: async () => undefined }));
vi.mock("./held-visits", () => ({ releaseHeldVisits: async () => undefined }));
vi.mock("./permissions", () => ({ can: (u: UserDoc) => u.staffRoles?.includes("Intake Officer") }));

import { acceptPatient, LoginQuestion } from "./acceptance";

const rows = <T>(name: string) => (store.tables.get(name) ?? []) as T[];
const admin = {
  _id: new ObjectId(),
  name: "Jo Marsh",
  role: "admin",
  staffRoles: ["Intake Officer"],
} as UserDoc;

function setup(more: Partial<Referral> = {}) {
  const r = {
    id: "REF-0200",
    first: "Tess",
    last: "Sample",
    dob: "02/03/2018",
    age: 8,
    suburb: "Chermside",
    address: "1 Test St",
    postcode: "4032",
    program: "Private",
    services: [
      {
        discipline: "OT",
        freq: "Fortnightly",
        places: "Home",
        urgency: "Routine",
        decision: "accept",
      },
    ],
    bookingContact: {
      name: "Pat Sample",
      relation: "parent",
      phone: "0400 000 000",
      method: "text",
      email: "pat@example.test",
    },
    pills: [],
    patientId: "tess-sample",
    entered: true,
    behaviours: null,
    risk: null,
    present: null,
    ...more,
  } as unknown as Referral;
  const state = { patients: [{ id: "tess-sample" } as Patient] } as FlowState;
  return { r, state };
}
const account = (more: Partial<UserDoc> = {}) => ({
  _id: new ObjectId(),
  name: "Pat Sample",
  email: "pat@example.test",
  role: "client",
  clientId: new ObjectId(),
  ...more,
});
const seed = (name: string, ...docs: object[]) => store.tables.set(name, docs as Row[]);

beforeEach(() => {
  store.tables = new Map();
  store.failOn = "";
});

describe("accepting a referral", () => {
  it("never reaches another person's record through a reused REF number", async () => {
    const one = setup({ uid: "first" });
    const two = setup({
      uid: "second",
      first: "Ned",
      bookingContact: { ...one.r.bookingContact, email: "ned@example.test" },
    });
    await acceptPatient(admin, one.state, one.r, { type: "referral.decide" });
    await acceptPatient(admin, two.state, two.r, { type: "referral.decide" });
    expect(rows<ClientDoc>("clients").map((c) => c.name)).toEqual(["Tess Sample", "Ned Sample"]);
  });

  it("uses the supports and plan typed into the staff form", async () => {
    const { r, state } = setup({
      program: "NDIS",
      form: {
        supports: '{"Home Mod Assessment":"Assessment","Occupational Therapy":"Weekly"}',
        planNumber: "430111222",
        planType: "Plan managed",
        pmCompany: "Plan Co",
        planEnd: "01/02/2027",
        street: "5 New Street",
      },
    });
    await acceptPatient(admin, state, r, { type: "referral.decide" });
    const client = rows<ClientDoc>("clients")[0];
    expect(client?.needs.map((n) => n.support)).toEqual([
      "Home Mod Assessment",
      "Occupational Therapy",
    ]);
    expect(client?.fundingDetails).toMatchObject({
      payer: "Plan Co",
      planType: "Plan Managed",
      planEndDate: "2027-02-01",
    });
    expect(client?.profile?.address?.street).toBe("5 New Street");
  });

  it("makes the patient, their service and a sign-in with a temporary password", async () => {
    const { r, state } = setup();
    const { clientId, login } = await acceptPatient(admin, state, r, { type: "referral.decide" });
    const [client] = rows<ClientDoc>("clients");
    const [user] = rows<UserDoc>("users");
    expect(client?._id.toHexString()).toBe(clientId);
    expect(client).toMatchObject({ name: "Tess Sample", dateOfBirth: "2018-03-02" });
    expect(client?.needs).toMatchObject([
      { discipline: "Occupational Therapy", status: "needs-therapist" },
    ]);
    expect(user).toMatchObject({ login: "own", mustChangePassword: true, invite: null });
    if (login.kind !== "own") throw new Error("expected a sign-in");
    expect(user?.passwordHash).toBe(`hash:${login.temporaryPassword}`);
    expect(JSON.stringify([client, user?.credentials])).not.toContain(login.temporaryPassword);
  });

  it("finds the same patient when it is repeated, with a password someone can use", async () => {
    const { r, state } = setup();
    const one = await acceptPatient(admin, state, r, { type: "referral.decide" });
    const two = await acceptPatient(admin, state, r, { type: "referral.decide" });
    expect(two.clientId).toBe(one.clientId);
    expect(rows("clients")).toHaveLength(1);
    expect(rows<ClientDoc>("clients")[0]?.needs).toHaveLength(1);
    if (two.login.kind !== "own") throw new Error("expected a sign-in");
    expect(rows<UserDoc>("users")[0]?.passwordHash).toBe(`hash:${two.login.temporaryPassword}`);
  });

  it("never replaces the password of someone who has signed in", async () => {
    const { r, state } = setup();
    await acceptPatient(admin, state, r, { type: "referral.decide" });
    Object.assign(rows<UserDoc>("users")[0] ?? {}, {
      lastSignInAt: new Date(),
      passwordHash: "own",
    });
    const again = await acceptPatient(admin, state, r, { type: "referral.decide" });
    expect(again.login.kind).toBe("existing");
    expect(rows<UserDoc>("users")[0]?.passwordHash).toBe("own");
  });

  it("saves nothing when any part fails", async () => {
    const { r, state } = setup();
    store.failOn = "clients";
    await expect(acceptPatient(admin, state, r, { type: "referral.decide" })).rejects.toThrow();
    expect(rows("users")).toHaveLength(0);
  });

  it("asks whose email it is, and saves nothing until told", async () => {
    const { r, state } = setup();
    seed("users", account());
    await expect(
      acceptPatient(admin, state, r, { type: "referral.decide" }),
    ).rejects.toBeInstanceOf(LoginQuestion);
    expect(rows("clients")).toHaveLength(0);
  });

  it("adds a family member with no sign-in, linked to the account that manages them", async () => {
    const { r, state } = setup();
    const parent = account();
    seed("users", parent);
    seed("clients", { _id: parent.clientId });
    const { login } = await acceptPatient(admin, state, r, {
      type: "referral.decide",
      account: "family",
      accountEmail: parent.email,
      relationship: "Parent or guardian",
    });
    expect(login).toEqual({ kind: "managed", name: "Tess Sample", by: "Pat Sample" });
    expect(rows<ClientDoc>("clients")[1]?.familyOf?.equals(parent._id)).toBe(true);
    expect(rows<UserDoc>("users")[1]).toMatchObject({
      login: "managed",
      passwordHash: null,
      invite: null,
    });
    expect(rows<PatientAccessDoc>("patientAccess")).toMatchObject([
      { method: "Family", status: "Approved", relationship: "Parent or guardian" },
    ]);
  });

  it("won't add family to someone who is a family member themselves", async () => {
    const { r, state } = setup();
    const member = account();
    seed("users", member);
    seed("clients", { _id: member.clientId, familyOf: new ObjectId() });
    await expect(
      acceptPatient(admin, state, r, {
        type: "referral.decide",
        account: "family",
        accountEmail: member.email,
        relationship: "Family member",
      }),
    ).rejects.toThrow(/family member on someone else's account/);
    expect(rows("clients")).toHaveLength(1);
  });

  it("adds services to a matched patient and leaves their sign-in alone", async () => {
    const known = { _id: new ObjectId(), name: "Tess Sample", needs: [], userId: new ObjectId() };
    const { r, state } = setup({ liveClientId: known._id.toHexString() });
    seed("clients", known);
    const { login } = await acceptPatient(admin, state, r, { type: "referral.decide" });
    expect(login.kind).toBe("existing");
    expect(rows<ClientDoc>("clients")[0]?.needs).toHaveLength(1);
    expect(rows("users")).toHaveLength(0);
  });

  it("keeps the last discharge when a patient comes back", async () => {
    const left = { at: new Date(), reason: "Goals met", byName: "Sam", advice: "Keep walking" };
    const needs = [{ id: "old", discipline: "Occupational Therapy", status: "completed" }];
    const known = {
      _id: new ObjectId(),
      name: "Tess Sample",
      needs,
      userId: new ObjectId(),
      discharged: left,
    };
    const { r, state } = setup({ liveClientId: known._id.toHexString() });
    seed("clients", known);
    await acceptPatient(admin, state, r, { type: "referral.decide" });
    const back = rows<ClientDoc>("clients")[0];
    expect(back?.discharged).toBeNull();
    expect(back?.pastDischarges).toEqual([left]);
    expect(back?.needs).toHaveLength(2);
  });

  it("stops for a possible duplicate, a withdrawn referral and the wrong role", async () => {
    const dup = setup({ pills: [{ label: "Possible duplicate", tone: "over" }] });
    const decide = { type: "referral.decide" };
    await expect(acceptPatient(admin, dup.state, dup.r, decide)).rejects.toThrow(
      /already be known/,
    );
    const doc = { _id: new ObjectId(), status: "Withdrawn" } as ReferralDoc;
    seed("referrals", doc);
    const gone = setup({ liveId: doc._id.toHexString() });
    await expect(acceptPatient(admin, gone.state, gone.r, decide)).rejects.toThrow(/withdrawn/);
    const { r, state } = setup();
    await expect(acceptPatient({ ...admin, staffRoles: [] }, state, r, decide)).rejects.toThrow(
      /role/,
    );
    expect(rows("clients")).toHaveLength(0);
  });

  describe("asked for from an account", () => {
    const asked = (origin: "self" | "family", by: UserDoc) => {
      const r = complete();
      const referral = {
        ...r,
        participant: {
          ...r.participant,
          firstName: "Tess",
          lastName: "Sample",
          dateOfBirth: "2018-03-02",
          email: "",
        },
      };
      const account = { name: by.name, email: by.email, phone: "" };
      const doc = {
        _id: new ObjectId(),
        status: "Under Admin Review",
        origin,
        relationship: "Parent or guardian",
        requestedBy: { userId: by._id, name: by.name, email: by.email },
        infoRequests: [],
        history: [],
        data: referralFromCareRequest(
          { for: origin, previousId: null, relationship: "Parent or guardian", referral },
          account,
        ),
      };
      seed("referrals", doc);
      return doc;
    };

    it("connects the record to the account that asked, and makes no second sign-in", async () => {
      const me = account({ clientId: null }) as UserDoc;
      seed("users", me);
      const doc = asked("self", me);
      const { r, state } = setup({ liveId: doc._id.toHexString() });
      const { login, clientId } = await acceptPatient(admin, state, r, { type: "referral.decide" });
      expect(login.kind).toBe("connected");
      expect(rows("users")).toHaveLength(1);
      expect(rows<UserDoc>("users")[0]?.clientId?.toHexString()).toBe(clientId);
      expect(rows<ReferralDoc>("referrals")[0]?.status).toBe("Accepted");
    });

    it("links family to the account that asked without asking whose email it is", async () => {
      const me = account({ clientId: null }) as UserDoc;
      seed("users", me);
      const doc = asked("family", me);
      const { r, state } = setup({ liveId: doc._id.toHexString() });
      const { login } = await acceptPatient(admin, state, r, { type: "referral.decide" });
      expect(login.kind).toBe("managed");
      expect(rows<ClientDoc>("clients")[0]?.familyOf?.equals(me._id)).toBe(true);
      expect(rows<PatientAccessDoc>("patientAccess")).toMatchObject([
        { relationship: "Parent or guardian", status: "Approved" },
      ]);
    });

    it("gives family with an email their own sign-in, still managed by the account", async () => {
      const me = account({ clientId: null }) as UserDoc;
      seed("users", me);
      const doc = asked("family", me);
      const { r, state } = setup({ liveId: doc._id.toHexString() });
      const { login } = await acceptPatient(admin, state, r, {
        type: "referral.decide",
        email: "tess@example.test",
      });
      expect(login).toMatchObject({ kind: "own", email: "tess@example.test", by: "Pat Sample" });
      expect(rows<ClientDoc>("clients")[0]?.familyOf?.equals(me._id)).toBe(true);
    });
  });
});
