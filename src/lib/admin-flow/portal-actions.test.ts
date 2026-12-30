import { describe, expect, it, vi } from "vitest";

// Thursday 17 December 2026, the day the example data was written for.
vi.hoisted(() => {
  vi.useFakeTimers({ now: new Date("2026-12-17T12:20:00+10:00"), toFake: ["Date"] });
});

import { applyAction, type Actor, type FlowAction } from "./actions";
import { patientOf } from "./derive";
import { linkLivePatient, openBookings, requestCallback } from "./portal-actions";
import { seedFlow } from "./seed";

const admin: Actor = { name: "Jo Marsh", role: "admin" };
const family: Actor = { name: "Mum Example", role: "family" };

function setup() {
  const s = seedFlow();
  const visit = s.visits.find((v) => v.patientId && v.status === "booked" && v.d > 3);
  const pt = patientOf(s, visit?.patientId);
  if (!visit || !pt) throw new Error("The starting data has no booked visit");
  s.changes = [];
  s.appRequests = [];
  const run = (a: FlowAction, who = family) => applyAction(s, a, who);
  const ask = (more: object = {}) =>
    run({
      type: "booking.create",
      patientId: pt.id,
      discipline: pt.discipline,
      therapistId: visit.therapistId,
      place: "Home",
      days: ["Tuesday"],
      time: "Morning",
      ...more,
    });
  return { s, visit, pt, run, ask };
}
const only = <T>(list: T[] | undefined) => {
  const [first] = list ?? [];
  if (!first) throw new Error("Nothing was added");
  return first;
};

describe("a visit asked for from the portal", () => {
  it("waits for admin and is not a visit yet", () => {
    const { s, ask, pt } = setup();
    const before = s.visits.length;
    ask();
    expect(s.visits).toHaveLength(before);
    expect(only(openBookings(s))).toMatchObject({ patientId: pt.id, status: "new" });
    expect(() => ask()).toThrow(/already with us/);
  });

  it("is answered with the booked time once admin books it", () => {
    const { s, ask, pt, run, visit } = setup();
    ask();
    const b = only(openBookings(s));
    run(
      {
        type: "visit.book",
        bookingId: b.id,
        patientId: pt.id,
        therapistId: visit.therapistId,
        d: 41,
        start: 600,
        length: 60,
        visitType: "Review",
        place: "Home",
      },
      admin,
    );
    expect(b.status).toBe("booked");
    expect(b.outcome).toMatch(/10:00/);
    expect(s.visits.some((v) => v.id === b.visitId && v.d === 41)).toBe(true);
  });

  it("is declined only with a reason, and only by admin", () => {
    const { s, ask, run } = setup();
    ask();
    const { id } = only(openBookings(s));
    expect(() => run({ type: "booking.decline", id, reason: "No" })).toThrow(/Medisense team/);
    expect(() => run({ type: "booking.decline", id, reason: " " }, admin)).toThrow();
    run({ type: "booking.decline", id, reason: "Fully booked" }, admin);
    expect(only(s.bookingRequests)).toMatchObject({ status: "declined", outcome: "Fully booked" });
  });

  it("can only be withdrawn for the patient it is about", () => {
    const { s, ask, run, pt } = setup();
    ask();
    const { id } = only(openBookings(s));
    expect(() => run({ type: "booking.withdraw", id, patientId: "someone" })).toThrow();
    run({ type: "booking.withdraw", id, patientId: pt.id });
    expect(openBookings(s)).toHaveLength(0);
  });
});

describe("a change to a booked visit", () => {
  const offered = () => {
    const x = setup();
    x.run({
      type: "change.create",
      patientId: x.pt.id,
      visitId: x.visit.id,
      kind: "time",
      words: "Afternoons please",
    });
    const c = only(x.s.changes);
    x.run({ type: "change.offer", id: c.id, options: [0, 1] }, admin);
    return { ...x, c };
  };

  it("takes one request at a time", () => {
    const { run, pt, visit } = offered();
    expect(() =>
      run({ type: "change.create", patientId: pt.id, visitId: visit.id, kind: "time", words: "x" }),
    ).toThrow(/already a request/);
  });

  it("moves the visit when they pick, and frees the other held time", () => {
    const { s, run, c, visit } = offered();
    const held = () => s.visits.filter((v) => v.status === "held" && v.forChange === c.id).length;
    expect(held()).toBe(2);
    expect(() => run({ type: "change.pick", id: c.id, option: 2 })).toThrow(/times we offered/);
    run({ type: "change.pick", id: c.id, option: 1 });
    expect(held()).toBe(0);
    expect(c.status).toBe("done");
    const moved = s.visits.find((v) => v.id === visit.id);
    expect([moved?.d, moved?.start]).toEqual([c.options[1]?.d, c.options[1]?.start]);
  });

  it("goes back to admin when none suit", () => {
    const { s, run, c } = offered();
    run({ type: "change.none", id: c.id, words: "Only Fridays" });
    expect(c.status).toBe("new");
    expect(c.words).toMatch(/Only Fridays/);
    expect(s.visits.some((v) => v.status === "held" && v.forChange === c.id)).toBe(false);
  });
});

describe("a change to someone's details", () => {
  it("reaches the record only once approved, with a question answered on the way", () => {
    const { s, run, pt } = setup();
    run({
      type: "app.create",
      patientId: pt.id,
      kind: "contact",
      field: "email",
      words: "new@example.test",
    });
    const r = only(s.appRequests);
    expect(pt.contact.email).not.toBe("new@example.test");
    run({ type: "app.decide", id: r.id, decision: "ask", reason: "Is this yours?" }, admin);
    expect(r).toMatchObject({ status: "asked", question: "Is this yours?" });
    expect(() => run({ type: "app.reply", id: r.id, patientId: "other", text: "Yes" })).toThrow();
    run({ type: "app.reply", id: r.id, patientId: pt.id, text: "Yes" });
    expect(r).toMatchObject({ status: "new", reply: "Yes" });
    run({ type: "app.decide", id: r.id, decision: "approve" }, admin);
    expect(patientOf(s, pt.id)?.contact.email).toBe("new@example.test");
    expect(() => run({ type: "app.decide", id: r.id, decision: "approve" }, admin)).toThrow();
  });
});

describe("joining a live patient to the workflow", () => {
  const person = {
    name: "Harper Nguyen",
    age: 8,
    suburb: "Chermside",
    address: "",
    postcode: "4032",
    program: "NDIS" as const,
    discipline: "OT" as const,
    therapistId: null,
    contact: { name: "A", relation: "parent", phone: "", method: "call" as const },
    status: "active" as const,
    consentSigned: true,
    agreementSigned: true,
    liveClientId: "f".repeat(24),
  };

  it("never matches by name, and adds a person once", () => {
    const { s } = setup();
    const made = linkLivePatient(s, person, []);
    expect(made.id).toBe(`pt-${person.liveClientId}`);
    expect(linkLivePatient(s, person, []).id).toBe(made.id);
    expect(s.patients.filter((p) => p.liveClientId === person.liveClientId)).toHaveLength(1);
  });

  it("uses the workflow patient who already has the same visit", () => {
    const { s, visit, pt } = setup();
    visit.liveId = "a".repeat(24);
    expect(linkLivePatient(s, person, [visit.liveId]).id).toBe(pt.id);
  });
});

describe("a call asked for by a guest", () => {
  it("becomes one task with no owner", () => {
    const { s } = setup();
    const ask = { name: "Pat", phone: "0400 000 000", topic: "A visit", time: "Morning" };
    requestCallback(s, ask);
    requestCallback(s, ask);
    const made = s.tasks.filter((t) => t.source === "Guest page");
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ owner: null, done: false, dueD: 1 });
  });
});
