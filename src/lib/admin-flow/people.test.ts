import { describe, expect, it, vi } from "vitest";

// The people data is written for Tuesday 22 December 2026.
vi.hoisted(() => {
  vi.useFakeTimers({ now: new Date("2026-12-22T12:20:00+10:00"), toFake: ["Date"] });
});

import { applyAction, type Actor } from "./actions";
import { bookingChecks, matchFor, notOffered } from "./derive";
import {
  blockedVisits,
  checksSummary,
  countLeave,
  hoursRequestVisits,
  hrCounts,
  isFree,
  leaveNotReady,
  leaveVisits,
  notDecidedInTime,
  outsideHours,
  peopleTotals,
  personBlock,
  regionOfSuburb,
  suggestHandover,
} from "./people";
import { seedFlow } from "./seed";
import { dayFromIso, isWorkday } from "./time";
import type { FlowState } from "./types";

const hr: Actor = { name: "Jo Marsh", role: "admin" };
const lead: Actor = { name: "Neil Hensley", role: "admin", canVerify: true };
const sarah: Actor = { name: "Sarah Thompson", role: "therapist", therapistId: "sarah-thompson" };
const day = dayFromIso;
const who = (s: FlowState, id: string) => {
  const t = s.therapists.find((x) => x.id === id);
  if (!t) throw new Error(id);
  return t;
};
const leaveOf = (s: FlowState, id: string) => {
  const l = s.leave.find((x) => x.id === id);
  if (!l) throw new Error(id);
  return l;
};

describe("the example data matches the approved screens", () => {
  const s = seedFlow();
  it("has 26 therapists, 13 items for HR and 5 not decided in time", () => {
    const n = peopleTotals(s);
    expect([n.all, n.north, n.south, n.can, n.places, n.pending, n.expired]).toEqual([
      26, 16, 10, 21, 150, 2, 3,
    ]);
    expect(hrCounts(s)).toEqual({ leave: 7, hours: 1, checks: 5, late: 5, total: 13 });
  });
  it("adds up to 293 patients, by therapist and by program", () => {
    expect(s.therapists.reduce((n, t) => n + t.caseload, 0)).toBe(293);
    for (const t of s.therapists)
      expect(
        t.mix.reduce((n, m) => n + m.n, 0),
        t.name,
      ).toBe(t.caseload);
  });
  it("gives every staff member their own staff ID", () => {
    expect(new Set(s.therapists.map((t) => t.staffId)).size).toBe(26);
  });
  it("shows Sarah's five visits and two regular Friday visits", () => {
    const l = leaveOf(s, "LV-11");
    expect(leaveVisits(s, l).map((v) => v.patient)).toEqual([
      "Ava Lindqvist",
      "Mason Fernando",
      "Liam Carter",
      "Isabella Kowalski",
      "Lachlan O'Brien",
    ]);
    expect(leaveNotReady(s, l)).toHaveLength(2);
    const h = s.hoursRequests[0];
    expect(h && hoursRequestVisits(s, h).map((r) => r.visit.patient)).toEqual([
      "Stella Chen",
      "Chloe Tran",
    ]);
  });
  it("shows 17 visits booked before verification, 3 of them with children", () => {
    const list = blockedVisits(s, who(s, "muhammad-ali-zahid"));
    expect(list).toHaveLength(17);
    expect(list.filter((v) => v.child)).toHaveLength(3);
  });
});

describe("when someone can be booked", () => {
  const s = seedFlow();
  it("blocks Christmas Day, the early close, leave and held days", () => {
    const emma = who(s, "emma-clarke");
    const t = who(s, "sarah-thompson");
    expect(outsideHours(s, emma, day("2026-12-25"), 600, 60)).toMatch(/Christmas Day/);
    expect(outsideHours(s, t, day("2026-12-24"), 780, 60)).toMatch(/early close/);
    expect(outsideHours(s, t, day("2026-12-24"), 600, 60)).toBeNull();
    expect(outsideHours(s, t, day("2026-12-29"), 600, 60)).toMatch(/on leave/);
    expect(outsideHours(s, t, day("2027-01-12"), 600, 60)).toMatch(/held/);
    expect(outsideHours(s, t, day("2027-01-15"), 15 * 60, 60)).toMatch(/Outside/);
  });
  it("blocks people who aren't verified or whose check has expired", () => {
    const need = { program: "NDIS" as const, child: false, place: "Home" as const, d: 5 };
    expect(personBlock(who(s, "muhammad-ali-zahid"), need)).toBe("pending verification");
    expect(personBlock(who(s, "ben-holloway"), need)).toBe("registration expired");
    // Fine today, but not after the car insurance runs out; telehealth doesn't need it.
    const t = who(s, "sarah-thompson");
    expect(personBlock(t, need)).toBeNull();
    expect(personBlock(t, { ...need, d: day("2027-02-20") })).toMatch(/car insurance runs out/);
    expect(personBlock(t, { ...need, place: "Telehealth", d: day("2027-02-20") })).toBeNull();
  });
  it("seeds no booking that breaks the rules, except the ones the screens flag", () => {
    const flagged = new Set([
      "muhammad-ali-zahid",
      "arslan-zafar",
      "aisha-karim",
      "jessica-nguyen",
    ]);
    for (const v of s.visits) {
      if (v.status !== "booked" || v.d < 0 || v.id.startsWith("PV-") || flagged.has(v.therapistId))
        continue;
      const t = who(s, v.therapistId);
      expect(isWorkday(v.d)).toBe(true);
      expect(outsideHours(s, t, v.d, v.start, v.length), `${t.name} ${v.patient}`).toBeNull();
      if (v.suburb) expect(regionOfSuburb(v.suburb), `${t.name} ${v.suburb}`).toBe(t.area);
    }
  });
  it("says why others aren't offered, and warns about another region", () => {
    const list = notOffered(s, {
      patientId: "isla-douglas",
      therapistId: "sarah-thompson",
      d: day("2027-01-05"),
      start: 780,
      length: 60,
      place: "Home",
    });
    const reason = (id: string) => list.find((x) => x.t.id === id);
    expect(reason("muhammad-ali-zahid")?.reason).toBe("pending verification");
    expect(reason("ben-holloway")?.reason).toBe("registration expired");
    expect(reason("daniel-okafor")?.warn).toBe(true);
    const checks = bookingChecks(s, {
      patientId: "isla-douglas",
      therapistId: "daniel-okafor",
      d: day("2027-01-05"),
      start: 780,
      length: 60,
      place: "Home",
    });
    expect(checks.find((c) => c.id === "region")?.warn).toBe(true);
  });
  it("only matches a North referral with North therapists", () => {
    const r = s.referrals.find((x) => x.id === "REF-0142");
    if (!r) throw new Error("referral");
    const m = matchFor(s, r, "OT");
    expect(m.shown.length).toBeGreaterThan(0);
    expect(m.shown.every((x) => x.therapist.area === "North")).toBe(true);
  });
});

describe("leave", () => {
  it("never counts a public holiday or a closure", () => {
    const s = seedFlow();
    const t = who(s, "sarah-thompson");
    const n = countLeave(s, t, { fromD: day("2026-12-28"), toD: day("2026-12-31"), part: "day" });
    expect(n.days).toBe(3);
    expect(n.skipped.map((x) => x.name)).toEqual(["Boxing Day holiday"]);
    expect(
      countLeave(s, who(s, "aisha-karim"), {
        fromD: day("2027-01-11"),
        toD: day("2027-01-13"),
        part: "day",
      }).days,
    ).toBe(2);
  });

  it("is approved only when every visit is ready, then changes them and the balance", () => {
    const s = seedFlow();
    const run = (a: { type: string } & Record<string, unknown>) => applyAction(s, a, hr);
    expect(() => run({ type: "leave.approve", id: "LV-11" })).toThrow(/2 visits aren't ready/);
    run({ type: "leave.ask", id: "LV-11", visitId: "PV-4" });
    expect(() => run({ type: "leave.approve", id: "LV-11" })).toThrow(/ready/);
    run({ type: "leave.answer", visitId: "PV-4", agreed: true });
    run({
      type: "leave.plan",
      id: "LV-11",
      visitId: "PV-5",
      plan: { kind: "move", d: day("2027-01-15"), start: 13 * 60 + 30 },
    });
    run({ type: "leave.approve", id: "LV-11" });
    const v = (id: string) => s.visits.find((x) => x.id === id);
    expect(v("PV-1")?.therapistId).toBe("emma-clarke");
    expect(v("PV-2")?.d).toBe(day("2027-01-14"));
    expect(v("PV-4")?.therapistId).toBe("jessica-nguyen");
    expect(who(s, "sarah-thompson").leave.annual.left).toBe(9);
    expect(leaveVisits(s, leaveOf(s, "LV-11"))).toHaveLength(0);
  });

  it("holds the days as soon as it is sent, and frees them when declined", () => {
    const s = seedFlow();
    const emma = who(s, "emma-clarke");
    const d = day("2027-02-02");
    applyAction(
      s,
      { type: "leave.create", leaveType: "Annual leave", fromD: d, toD: d, part: "day" },
      { name: emma.name, role: "therapist", therapistId: emma.id },
    );
    expect(isFree(s, emma, d, 600, 60)).toBe(false);
    const id = s.leave[0]?.id;
    expect(() => applyAction(s, { type: "leave.decline", id, reason: "" }, hr)).toThrow(/reason/);
    applyAction(s, { type: "leave.decline", id, reason: "Too many away" }, hr);
    expect(isFree(s, emma, d, 600, 60)).toBe(true);
  });

  it("won't approve dates that have passed; HR records what was taken", () => {
    const s = seedFlow();
    expect(notDecidedInTime(leaveOf(s, "LV-2"))).toBe(true);
    expect(() => applyAction(s, { type: "leave.approve", id: "LV-2" }, hr)).toThrow(/passed/);
    applyAction(s, { type: "leave.record", id: "LV-2", days: 4 }, hr);
    expect(leaveOf(s, "LV-2").status).toBe("taken");
  });

  it("lets nobody but HR decide", () => {
    const s = seedFlow();
    expect(() => applyAction(s, { type: "leave.approve", id: "LV-11" }, sarah)).toThrow(/admin/);
  });
});

describe("unwell today", () => {
  it("records personal leave and sends the visits to Change requests as urgent", () => {
    const s = seedFlow();
    const before = s.changes.length;
    applyAction(s, { type: "unwell.tell", length: "today", note: "" }, sarah);
    expect(who(s, "sarah-thompson").leave.personal.left).toBe(7);
    const made = s.changes.slice(0, s.changes.length - before);
    expect(made.length).toBeGreaterThan(0);
    expect(made.every((c) => c.urgent && c.cause === "unwell")).toBe(true);
    expect(() => applyAction(s, { type: "unwell.tell", length: "today" }, sarah)).toThrow(
      /already/,
    );
  });
});

describe("change of hours", () => {
  it("keeps the old hours until approved, then sends the two visits to Change requests", () => {
    const s = seedFlow();
    const t = who(s, "sarah-thompson");
    const friday = day("2027-01-22");
    expect(outsideHours(s, t, friday, 14 * 60, 60)).toBeNull();
    applyAction(s, { type: "hours.approve", id: "HR-3" }, hr);
    expect(outsideHours(s, t, friday, 14 * 60, 60)).toMatch(/Outside/);
    expect(outsideHours(s, t, day("2027-01-15"), 14 * 60, 60)).toBeNull();
    expect(s.changes.filter((c) => c.cause === "hours")).toHaveLength(2);
  });
});

describe("registration and checks", () => {
  it("only the clinical lead verifies; children stay blocked until the Blue Card", () => {
    const s = seedFlow();
    const act = {
      type: "check.verify",
      therapistId: "muhammad-ali-zahid",
      kinds: ["ahpra", "insurance"],
    };
    expect(() => applyAction(s, act, hr)).toThrow(/clinical lead/);
    applyAction(s, act, lead);
    const t = who(s, "muhammad-ali-zahid");
    expect(t.status).toBe("active");
    expect(blockedVisits(s, t)).toHaveLength(3);
    expect(s.changes.filter((c) => c.cause === "check")).toHaveLength(3);
  });
  it("keeps the current copy until the renewal is verified", () => {
    const s = seedFlow();
    const t = who(s, "sarah-thompson");
    applyAction(
      s,
      {
        type: "check.send",
        kind: "car",
        detail: "RACQ · MOT-1",
        expiryD: day("2028-02-14"),
        file: { name: "car.pdf", size: "1 KB" },
      },
      sarah,
    );
    expect(checksSummary(t).current).toBe(6);
    expect(checksSummary(t).review).toBe(1);
    applyAction(s, { type: "check.verify", therapistId: t.id, kinds: ["car"] }, lead);
    expect(t.checks.find((c) => c.kind === "car")?.expiryD).toBe(day("2028-02-14"));
  });
});

describe("closures", () => {
  it("block bookings and send the visits on that day to Change requests", () => {
    const s = seedFlow();
    const d = day("2027-01-06");
    const booked = s.visits.filter((v) => v.d === d && v.status === "booked").length;
    expect(booked).toBeGreaterThan(5);
    applyAction(
      s,
      {
        type: "closure.save",
        name: "Team training day",
        fromD: d,
        message: "We're closed.",
        scope: { kind: "everyone" },
      },
      hr,
    );
    expect(s.changes.filter((c) => c.cause === "closure")).toHaveLength(booked);
    expect(outsideHours(s, who(s, "emma-clarke"), d, 600, 60)).toMatch(/Team training day/);
  });
});

describe("joining and leaving", () => {
  it("invites someone who can't be booked yet", () => {
    const s = seedFlow();
    applyAction(
      s,
      {
        type: "therapist.invite",
        name: "Ella Morgan",
        email: "ella.morgan@medisense.com.au",
        discipline: "OT",
        area: "North",
        level: "Graduate",
        startD: day("2027-02-01"),
        limit: 18,
        week: [1, 2, 3, 4, 5].map((wd) => ({ wd, start: 540, end: 1020 })),
        programs: ["NDIS", "Early Childhood", "Private"],
        places: ["Home", "School", "Community", "Telehealth"],
        services: [],
      },
      hr,
    );
    const t = who(s, "ella-morgan");
    expect(t.checks).toHaveLength(6);
    expect(personBlock(t, { child: false, place: "Telehealth", d: 60 })).toMatch(/invited/);
  });
  it("won't confirm leaving until every patient has someone", () => {
    const s = seedFlow();
    const t = who(s, "marcus-bell");
    const handover = suggestHandover(s, t);
    expect(handover).toHaveLength(6);
    expect(handover.filter((h) => !h.therapistId).map((h) => h.patient)).toEqual(["Isla Chen"]);
    const lastD = day("2027-01-29");
    const go = {
      type: "therapist.leaving",
      therapistId: t.id,
      lastD,
      reason: "Resigned",
      confirm: true,
    };
    expect(() => applyAction(s, { ...go, handover }, hr)).toThrow(/Isla Chen/);
    const all = handover.map((h) => ({ ...h, therapistId: h.therapistId ?? "aisha-karim" }));
    applyAction(s, { ...go, handover: all }, hr);
    const left = s.visits.filter(
      (v) => v.therapistId === t.id && v.d > lastD && v.status === "booked" && !v.changeRequested,
    );
    expect(left).toHaveLength(0);
  });
});
