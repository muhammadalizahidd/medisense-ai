import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAction, type FlowAction } from "./actions";
import { matchFor } from "./derive";
import { rollForward } from "./roll";
import { seedFlow } from "./seed";
import type { FlowState, Referral } from "./types";

/* Accepting from one form, asking therapists again, and telling people about a decline. */

const JO = { name: "Jo Bennett", role: "admin" as const };
const run = (s: FlowState, a: FlowAction, actor: Parameters<typeof applyAction>[2] = JO) =>
  applyAction(s, a, actor);
const form = (more: object = {}) => ({
  first: "Zelda",
  last: "Quist",
  dob: "14/03/2019",
  age: 7,
  street: "12 Fern Street",
  suburb: "Chermside",
  postcode: "4032",
  program: "NDIS",
  channel: "From our team",
  referrerName: "Jo Bennett",
  planNumber: "430 111 222",
  bookName: "Ana Quist",
  bookPhone: "0499 555 010",
  bookEmail: "ana@example.test",
  places: "Home",
  services: [{ discipline: "OT", freq: "Weekly" }],
  supports: '{"Occupational Therapy":"Weekly"}',
  checks: [],
  missing: [],
  ...more,
});
const admit = (more: object = {}, answers: object = {}): FlowAction => ({
  type: "referral.admit",
  requestId: "try-1",
  form: form(answers),
  ...more,
});
const zelda = (s: FlowState): Referral => {
  const r = s.referrals.find((x) => x.first === "Zelda");
  if (!r) throw new Error("not saved");
  return r;
};
const therapists = (s: FlowState, r: Referral) =>
  matchFor(s, r, "OT").shown.map((m) => m.therapist);
const offerTo = (s: FlowState, therapistId: string): FlowAction => ({
  type: "referral.offer",
  id: zelda(s).id,
  therapistId,
  times: [{ d: 3, start: 900 }],
  chosen: 0,
  note: "",
});

afterEach(() => vi.useRealTimers());

describe("accepting from the form", () => {
  it("adds, accepts and keeps every answer", () => {
    const s = seedFlow();
    run(s, admit());
    const r = zelda(s);
    expect(r.stage).toBe("ready");
    expect(r.uid).toBe("try-1");
    expect(r.form?.planNumber).toBe("430 111 222");
    expect(s.patients.some((p) => p.id === r.patientId)).toBe(true);
  });

  it("adds one person however often it is pressed", () => {
    const s = seedFlow();
    run(s, admit());
    const patients = s.patients.length;
    expect(run(s, admit())).toContain("already a patient");
    expect(s.referrals.filter((x) => x.first === "Zelda")).toHaveLength(1);
    expect(s.patients).toHaveLength(patients);
  });

  it("keeps a reported risk as a referral until it is checked", () => {
    const s = seedFlow();
    expect(run(s, admit({}, { risk: "Dog at home" }))).toContain("clinical lead");
    const r = zelda(s);
    expect(r.stage).toBe("needs-review");
    expect(r.patientId).toBeUndefined();
    run(
      s,
      { type: "referral.clinicalCheck", id: r.id, note: "Dog outside" },
      { ...JO, canTriage: true },
    );
    run(s, admit({ editId: r.id }, { risk: "Dog at home" }));
    expect(zelda(s).stage).toBe("ready");
  });

  it("refuses a form with no service we deliver", () => {
    expect(() => run(seedFlow(), admit({}, { services: [] }))).toThrow(/service/);
  });

  it("sends the offer in the same step", () => {
    const s = seedFlow();
    run(s, admit());
    const [t] = therapists(s, zelda(s));
    const fresh = seedFlow();
    run(
      fresh,
      admit({ offer: { therapistId: t?.id, times: [{ d: 3, start: 900 }], chosen: 0, note: "" } }),
    );
    expect(zelda(fresh).offer).toMatchObject({ therapistId: t?.id, status: "waiting" });
    expect(zelda(fresh).stage).toBe("matched");
  });
});

describe("matching again", () => {
  it("keeps who said no and why, and lets them be asked again", () => {
    const s = seedFlow();
    run(s, admit());
    const t = therapists(s, zelda(s))[0]?.id ?? "";
    const them = { name: "T", role: "therapist" as const, therapistId: t };
    run(s, offerTo(s, t));
    run(s, { type: "offer.decline", id: zelda(s).id, reason: "Too far" }, them);
    expect(zelda(s)).toMatchObject({
      stage: "ready",
      pastOffers: [{ therapistId: t, outcome: "declined", reply: "Too far", endedD: 0 }],
    });
    expect(() => run(s, { type: "offer.accept", id: zelda(s).id }, them)).toThrow(/already/);
    run(s, offerTo(s, t));
    run(s, { type: "offer.accept", id: zelda(s).id }, them);
    expect(s.patients.find((p) => p.id === zelda(s).patientId)?.therapistId).toBe(t);
    expect(() => run(s, offerTo(s, t))).toThrow(/already has a therapist/);
  });

  it("takes back an open offer and its held time before asking someone else", () => {
    const s = seedFlow();
    run(s, admit());
    const t = therapists(s, zelda(s))[0]?.id ?? "";
    run(s, offerTo(s, t));
    const held = zelda(s).offer?.visitId;
    run(s, offerTo(s, t));
    expect(s.visits.some((v) => v.id === held)).toBe(false);
    expect(zelda(s).pastOffers?.[0]?.outcome).toBe("withdrawn");
    expect(s.visits.filter((v) => v.patientId === zelda(s).patientId)).toHaveLength(1);
  });

  it("ages the history with the days", () => {
    const at = (iso: string) =>
      vi.useFakeTimers({ now: new Date(`${iso}T09:00:00+10:00`), toFake: ["Date"] });
    at("2026-12-22");
    const s = seedFlow();
    run(s, admit());
    zelda(s).pastOffers = [{ therapistId: "x", outcome: "declined", sentD: 0, endedD: 0 }];
    at("2026-12-24");
    expect(zelda(rollForward(s)).pastOffers?.[0]?.endedD).toBe(-2);
  });
});

describe("declining", () => {
  it("keeps the reason and the words the person reads", () => {
    const s = seedFlow();
    run(s, { type: "referral.add", form: form() });
    const id = zelda(s).id;
    expect(() => run(s, { type: "referral.decline", id, reason: "" })).toThrow();
    run(s, { type: "referral.decline", id, reason: "Outside our service area", message: "Sorry" });
    expect(zelda(s)).toMatchObject({
      declineReason: "Outside our service area",
      declineMessage: "Sorry",
    });
  });

  it("is ticked off once, by name", () => {
    const s = seedFlow();
    run(s, { type: "referral.add", form: form() });
    const r = zelda(s);
    r.told = { state: "waiting" };
    run(s, { type: "referral.told", id: r.id, how: "Called" });
    expect(zelda(s).told).toMatchObject({ state: "done", by: "Jo Bennett", how: "Called" });
    expect(() => run(s, { type: "referral.told", id: r.id, how: "Called" })).toThrow();
  });
});
