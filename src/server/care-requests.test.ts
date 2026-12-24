import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { blankIntakeForm } from "@/lib/live/intake-form";
import type { ClientDoc, ReferralDoc, UserDoc } from "./models";

/* An account reads and changes only the requests it sent, and can't send the same one twice. */

const state = vi.hoisted(() => ({
  referrals: [] as unknown[],
  clients: [] as unknown[],
  held: false,
  sent: [] as unknown[][],
  withdrawn: 0,
}));
const rows = () => state.referrals as ReferralDoc[];

vi.mock("./db", () => ({
  collections: async () => ({
    referrals: {
      find: (q: { "requestedBy.userId": ObjectId }) => {
        const mine = rows().filter((r) => r.requestedBy?.userId.equals(q["requestedBy.userId"]));
        const cursor = { sort: () => cursor, limit: () => cursor, toArray: async () => mine };
        return cursor;
      },
      findOne: async (q: { _id: ObjectId; "requestedBy.userId": ObjectId }) =>
        rows().find(
          (r) => r._id.equals(q._id) && r.requestedBy?.userId.equals(q["requestedBy.userId"]),
        ) ?? null,
    },
    clients: {
      findOne: async (q: { _id: ObjectId }) =>
        (state.clients as ClientDoc[]).find((c) => c._id.equals(q._id)) ?? null,
    },
    users: {
      updateOne: async (_q: unknown, u: { $set?: object }) => {
        if (!u.$set) return { matchedCount: Number(!(state.held = false)) };
        if (state.held) return { matchedCount: 0 };
        state.held = true;
        return { matchedCount: 1 };
      },
    },
  }),
}));
vi.mock("./live", () => ({ publish: async () => undefined }));
vi.mock("./referrals", () => ({
  submitReferral: async (...args: unknown[]) => {
    state.sent.push(args);
    return { id: "new", reference: "REF-1" };
  },
  answerInfo: async () => undefined,
  withdrawReferral: async () => void (state.withdrawn += 1),
}));

import { careRequests, changeCareRequest, requestStart, submitCareRequest } from "./care-requests";

const person = (more: Partial<UserDoc> = {}) =>
  ({
    _id: new ObjectId(),
    name: "Pat Sample",
    email: "pat@example.test",
    phone: "0412 345 678",
    role: "client",
    clientId: null,
    dateOfBirth: "1980-01-01",
    ...more,
  }) as UserDoc;

const body = (kind: "self" | "family", more: object = {}, form: object = {}) => ({
  for: kind,
  relationship: "Parent or guardian",
  request: {
    referrer: { role: "Participant", name: "", phone: "", email: "", organisation: "" },
    ndis: { number: "", planType: "", planEndDate: "" },
    form: {
      ...blankIntakeForm(),
      firstName: kind === "self" ? "Pat" : "Tess",
      lastName: "Sample",
      dateOfBirth: kind === "self" ? "1980-01-01" : "2018-03-02",
      mobile: "0412 345 678",
      funding: "Private",
      emergencyName: "Alex Sample",
      emergencyMobile: "0412 345 678",
      discipline: "Occupational Therapy",
      setting: "home",
      urgency: "routine",
      reasonCode: "initial-assessment",
      street: "1 Test Street",
      suburb: "Chermside",
      postcode: "4032",
      consentCare: true,
      consentShare: true,
      ...form,
    },
  },
  ...more,
});

const row = (by: UserDoc, more: object = {}) => {
  const doc = {
    _id: new ObjectId(),
    reference: "REF-0",
    status: "Under Admin Review",
    origin: "self",
    requestedBy: { userId: by._id, name: by.name, email: by.email },
    createdAt: new Date(),
    infoRequests: [],
    data: {
      participant: { firstName: "Tess", lastName: "Sample", dateOfBirth: "2018-03-02" },
      supports: [{ support: "Occupational Therapy" }],
    },
    ...more,
  } as unknown as ReferralDoc;
  state.referrals.push(doc);
  return doc;
};

beforeEach(() => {
  Object.assign(state, { referrals: [], clients: [], held: false, sent: [], withdrawn: 0 });
});

describe("requests from an account", () => {
  it("shows and changes only this account's own", async () => {
    const [me, other] = [person(), person()];
    const theirs = row(other);
    expect((await careRequests(me)).requests).toHaveLength(0);
    const id = theirs._id.toHexString();
    await expect(changeCareRequest(me, id, { type: "withdraw" })).rejects.toThrow(/not found/);
    await expect(requestStart(me, "self", id)).rejects.toThrow(/not found/);
    await expect(submitCareRequest(me, body("self", { previousId: id }))).rejects.toThrow(
      /not found/,
    );
    expect(state.withdrawn).toBe(0);
    expect(state.sent).toHaveLength(0);
  });

  it("saves who asked and what for, then lets the next request through", async () => {
    const me = person();
    await submitCareRequest(me, body("family"));
    expect(state.sent[0]?.[5]).toMatchObject({
      origin: "family",
      relationship: "Parent or guardian",
      requestedBy: { userId: me._id },
    });
    expect(state.held).toBe(false);
  });

  it("allows one request for yourself at a time, and never the same family member twice", async () => {
    const me = person();
    row(me);
    await expect(submitCareRequest(me, body("self"))).rejects.toThrow(/still being reviewed/);
    row(me, { origin: "family" });
    await expect(submitCareRequest(me, body("family"))).rejects.toThrow(/already sent/);
  });

  it("refuses a second tap while the first is still being sent", async () => {
    state.held = true;
    await expect(submitCareRequest(person(), body("self"))).rejects.toThrow(/still being sent/);
  });

  it("won't add yourself as your own family", async () => {
    const f = { firstName: "Pat", dateOfBirth: "1980-01-01" };
    await expect(submitCareRequest(person(), body("family", {}, f))).rejects.toThrow(/That's you/);
  });

  it("won't let someone's family member add family", async () => {
    const own = { _id: new ObjectId(), name: "Pat Sample", familyOf: new ObjectId() };
    state.clients.push(own);
    const member = person({ clientId: own._id });
    await expect(submitCareRequest(member, body("family"))).rejects.toThrow(/family account/);
    expect((await careRequests(member)).canAddFamily).toBe(false);
  });

  it("shows a decline's reason and lets it be sent again once", async () => {
    const me = person();
    const no = row(me, { status: "Declined", outcome: { reason: "Outside our area" } });
    expect((await careRequests(me)).requests[0]).toMatchObject({
      status: "Declined",
      message: "Outside our area",
      canRepeat: true,
    });
    const again = body("self", { previousId: no._id.toHexString() });
    await submitCareRequest(me, again);
    expect(state.sent[0]?.[5]).toMatchObject({ previousId: no._id });
    row(me, { previousId: no._id, status: "Accepted" });
    await expect(submitCareRequest(me, again)).rejects.toThrow(/can't be sent again/);
  });

  it("takes a patient's name and birthday from their record, not the form", async () => {
    const own = { _id: new ObjectId(), name: "Pat Sample", dateOfBirth: "1980-01-01" };
    state.clients.push(own);
    const typed = { firstName: "Someone", lastName: "Else", dateOfBirth: "1999-09-09" };
    await submitCareRequest(person({ clientId: own._id }), body("self", {}, typed));
    expect(state.sent[0]?.[0]).toMatchObject({
      participant: { firstName: "Pat", lastName: "Sample", dateOfBirth: "1980-01-01" },
    });
  });
});
