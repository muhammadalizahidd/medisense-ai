import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAction, type FlowAction } from "./actions";
import { matchFor, serviceToMatch } from "./derive";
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

describe("a first visit never lands on another visit", () => {
  const taken = (s: FlowState, t: string) => {
    const own = s.visits.find((v) => v.id === zelda(s).offer?.visitId) ?? s.visits[0];
    if (!own) throw new Error("no visit to copy");
    s.visits.push({ ...own, id: "taken", therapistId: t, d: 3, start: 930, status: "booked" });
  };

  it("refuses to offer a time that is taken", () => {
    const s = seedFlow();
    run(s, admit());
    const t = therapists(s, zelda(s))[0]?.id ?? "";
    taken(s, t);
    expect(() => run(s, offerTo(s, t))).toThrow(/already has a visit/);
    expect(zelda(s).offer).toBeUndefined();
  });

  it("refuses to accept when the time was taken after the offer went out", () => {
    const s = seedFlow();
    run(s, admit());
    const t = therapists(s, zelda(s))[0]?.id ?? "";
    const them = { name: "T", role: "therapist" as const, therapistId: t };
    run(s, offerTo(s, t));
    taken(s, t);
    expect(() => run(s, { type: "offer.accept", id: zelda(s).id }, them)).toThrow(/another visit/);
    expect(zelda(s).offer?.status).toBe("waiting");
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
    expect(() => run(s, offerTo(s, t))).toThrow(/already has Zelda's/);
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

describe("two services, two therapists", () => {
  const two = () =>
    admit(
      {},
      {
        services: [
          { discipline: "OT", freq: "Weekly" },
          { discipline: "Speech", freq: "Fortnightly" },
        ],
        supports: '{"Occupational Therapy":"Weekly","Speech Therapy":"Fortnightly"}',
      },
    );
  const someone = (s: FlowState, discipline: string) =>
    s.therapists.find(
      (t) => t.discipline === discipline && t.children && t.status === "active" && t.room > 0,
    )?.id;
  const offerFor = (s: FlowState, discipline: "OT" | "Speech", d: number): FlowAction => ({
    type: "referral.offer",
    id: zelda(s).id,
    therapistId: someone(s, discipline),
    discipline,
    times: [{ d, start: 900 }],
    chosen: 0,
    note: "",
  });

  it("comes back for the second service once the first is taken", () => {
    const s = seedFlow();
    run(s, two());
    run(s, offerFor(s, "OT", 3));
    const ot = zelda(s).offer?.therapistId ?? "";
    run(
      s,
      { type: "offer.accept", id: zelda(s).id },
      { name: "T", role: "therapist", therapistId: ot },
    );
    expect(zelda(s).stage).toBe("ready");
    expect(serviceToMatch(zelda(s))?.discipline).toBe("Speech");
    run(s, offerFor(s, "Speech", 4));
    const sp = zelda(s).offer?.therapistId ?? "";
    expect(sp).not.toBe(ot);
    run(
      s,
      { type: "offer.accept", id: zelda(s).id },
      { name: "T", role: "therapist", therapistId: sp },
    );
    expect(zelda(s).stage).toBe("matched");
    expect(zelda(s).services.map((x) => x.therapistId)).toEqual([ot, sp]);
    // The first therapist stays the main one.
    expect(s.patients.find((p) => p.id === zelda(s).patientId)?.therapistId).toBe(ot);
  });

  it("only offers a service to someone who delivers it", () => {
    const s = seedFlow();
    run(s, two());
    const speech = someone(s, "Speech");
    expect(() => run(s, { ...offerFor(s, "OT", 3), therapistId: speech })).toThrow(
      /doesn't deliver/,
    );
  });

  it("keeps each decision and therapist when the details are corrected", () => {
    const s = seedFlow();
    run(s, two());
    run(s, offerFor(s, "OT", 3));
    const ot = zelda(s).offer?.therapistId ?? "";
    run(
      s,
      { type: "offer.accept", id: zelda(s).id },
      { name: "T", role: "therapist", therapistId: ot },
    );
    run(s, { type: "referral.add", editId: zelda(s).id, form: form({ suburb: "Kedron" }) });
    expect(zelda(s)).toMatchObject({ stage: "ready", suburb: "Kedron", acceptedD: 0 });
    expect(zelda(s).services[0]).toMatchObject({ decision: "accept", therapistId: ot });
  });

  it("uses the length and place that were chosen", () => {
    const s = seedFlow();
    run(s, two());
    run(s, { ...offerFor(s, "OT", 3), length: 60, place: "Telehealth", visitType: "Session" });
    expect(s.visits.find((v) => v.id === zelda(s).offer?.visitId)).toMatchObject({
      length: 60,
      place: "Telehealth",
      type: "Session",
    });
    expect(zelda(s).offer?.sentBy).toBe("Jo Bennett");
  });
});

describe("an offer nobody answers", () => {
  it("comes back to admin once, gives the time back and can be offered again", () => {
    const at = (iso: string) => vi.useFakeTimers({ now: new Date(iso), toFake: ["Date"] });
    at("2026-12-21T09:00:00+10:00");
    const s = seedFlow();
    run(s, admit());
    const t = therapists(s, zelda(s))[0]?.id ?? "";
    run(s, offerTo(s, t));
    const held = zelda(s).offer?.visitId;
    at("2026-12-21T16:00:00+10:00");
    expect(zelda(rollForward(s)).offer?.status).toBe("waiting");
    at("2026-12-23T09:00:00+10:00");
    const later = rollForward(rollForward(s));
    expect(zelda(later)).toMatchObject({ stage: "ready", offer: undefined });
    expect(zelda(later).pastOffers).toHaveLength(1);
    expect(zelda(later).pastOffers?.[0]?.outcome).toBe("no-answer");
    expect(later.visits.some((v) => v.id === held)).toBe(false);
    expect(
      later.notices.filter((n) => n.title === "Offer not answered" && n.body.startsWith("Zelda")),
    ).toHaveLength(1);
    run(later, { ...offerTo(later, t), times: [{ d: 27, start: 900 }] });
    expect(zelda(later).stage).toBe("matched");
  });
});

describe("the one intake form", () => {
  it("approves someone from the waitlist later", () => {
    const s = seedFlow();
    run(s, { type: "referral.add", form: form() });
    run(s, {
      type: "referral.decide",
      id: zelda(s).id,
      decisions: [{ discipline: "OT", decision: "waitlist", reason: "No therapist", reviewD: 30 }],
    });
    expect(zelda(s).stage).toBe("waitlisted");
    run(s, admit({ editId: zelda(s).id }));
    expect(zelda(s)).toMatchObject({ stage: "ready", services: [{ decision: "accept" }] });
    expect(s.referrals.filter((r) => r.last === "Quist")).toHaveLength(1);
  });

  it("saves one draft however often Save is pressed", () => {
    const s = seedFlow();
    const save = { type: "referral.add", uid: "try-9", draft: true, form: form() };
    run(s, save);
    run(s, save);
    expect(s.referrals.filter((r) => r.last === "Quist")).toHaveLength(1);
  });

  it("adds a new service to someone already on record without asking who they are", () => {
    const s = seedFlow();
    run(s, admit({ liveClientId: "a".repeat(24) }));
    expect(zelda(s)).toMatchObject({ stage: "ready", liveClientId: "a".repeat(24) });
    expect(s.patients.find((p) => p.id === zelda(s).patientId)?.liveClientId).toBe("a".repeat(24));
  });

  it("starts someone who had finished again on their own record", () => {
    const s = seedFlow();
    run(s, admit({ liveClientId: "b".repeat(24) }));
    const p = s.patients.find((x) => x.id === zelda(s).patientId);
    if (!p) throw new Error("no patient");
    Object.assign(p, { status: "closed", therapistId: "someone" });
    const n = s.patients.length;
    run(s, admit({ requestId: "try-2", liveClientId: "b".repeat(24) }));
    expect(s.patients).toHaveLength(n);
    expect(p).toMatchObject({ status: "needs-therapist", therapistId: null });
  });

  it("keeps the files that were added, and more when edited", () => {
    const s = seedFlow();
    const file = (id: string) => ({ id, name: `${id}.pdf`, size: "12 KB" });
    run(s, { type: "referral.add", fileKey: "form:x", form: form({ files: [file("plan")] }) });
    run(s, {
      type: "referral.add",
      editId: zelda(s).id,
      fileKey: "form:x",
      form: form({ files: [file("letter")] }),
    });
    expect(zelda(s).documents.map((d) => d.name)).toEqual(["plan.pdf", "letter.pdf"]);
    expect(zelda(s).fileKeys).toEqual(["form:x"]);
  });
});
