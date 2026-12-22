import { describe, expect, it, vi } from "vitest";

// These rules are written against the day the example data was written for, Thursday 17 December 2026.
vi.hoisted(() => {
  vi.useFakeTimers({ now: new Date("2026-12-17T12:20:00+10:00"), toFake: ["Date"] });
});

import { adminWork } from "@/lib/knowledge/admin-work";
import { applyAction, FlowError, type Actor } from "./actions";
import { closeOffRows, daysLate, referralCounts } from "./derive";
import { leaveNotReady } from "./people";
import { seedFlow } from "./seed";
import { addBusinessDays, businessDaysBetween, isShortNotice, isWorkday } from "./time";

const admin: Actor = { name: "Jo Marsh", role: "admin" };

describe("business days", () => {
  it("skips weekends and the Christmas public holidays", () => {
    // Day 0 is Thursday; day 8 is Christmas Day and day 11 the Boxing Day holiday.
    expect(addBusinessDays(0, 1)).toBe(1);
    expect(addBusinessDays(0, 2)).toBe(4);
    expect(isWorkday(8)).toBe(false);
    expect(isWorkday(11)).toBe(false);
    expect(addBusinessDays(7, 1)).toBe(12);
    expect(businessDaysBetween(7, 12)).toBe(1);
  });

  it("calls a change short notice under 2 business days", () => {
    expect(isShortNotice(0, 12 * 60, 1, 9 * 60)).toBe(true);
    expect(isShortNotice(0, 9 * 60, 5, 10 * 60)).toBe(false);
  });
});

describe("close-off rules", () => {
  it("counts a visit late only after 2 business days", () => {
    expect(daysLate(2)).toBe(0);
    expect(daysLate(3)).toBe(1);
  });

  it("tells the clinical lead at 5 business days late", () => {
    const s = seedFlow();
    for (const row of closeOffRows(s)) {
      if (daysLate(row.oldest) >= 5) expect(row.status).toBe("lead");
    }
  });
});

describe("workflow actions", () => {
  it("won't approve leave until every booked visit has a plan", () => {
    const s = seedFlow();
    const leave = s.leave.find(
      (l) => l.status === "pending" && l.toD > 0 && leaveNotReady(s, l).length > 0,
    );
    expect(leave).toBeDefined();
    expect(() => applyAction(s, { type: "leave.approve", id: leave?.id }, admin)).toThrow(
      FlowError,
    );
  });

  it("only accepts a mobile number for a failed text", () => {
    const s = seedFlow();
    const text = s.texts.find((t) => t.status === "open");
    expect(() =>
      applyAction(s, { type: "text.fix", id: text?.id, number: "07 3000 6612" }, admin),
    ).toThrow(/landline/);
    applyAction(s, { type: "text.fix", id: text?.id, number: "0413 555 221" }, admin);
    expect(s.texts.find((t) => t.id === text?.id)?.status).toBe("fixed");
  });

  it("sends approved health info to the treating therapist only", () => {
    const s = seedFlow();
    const req = s.appRequests.find((r) => r.kind === "health" && r.status === "new");
    applyAction(s, { type: "app.decide", id: req?.id, decision: "approve" }, admin);
    const patient = s.patients.find((p) => p.id === req?.patientId);
    expect(patient?.healthInfo?.some((h) => !h.read)).toBe(true);
    const other: Actor = { name: "Aisha Karim", role: "therapist", therapistId: "aisha-karim" };
    expect(() => applyAction(s, { type: "health.read", patientId: patient?.id }, other)).toThrow(
      FlowError,
    );
  });

  it("turns a confirmed cancellation into a missed-visit case", () => {
    const s = seedFlow();
    const visit = s.visits.find((v) => v.patientId && v.d > 2 && v.status === "booked");
    const before = s.missed.length;
    applyAction(
      s,
      { type: "change.create", visitId: visit?.id, kind: "cancel", words: "We're away that week" },
      admin,
    );
    const change = s.changes[0];
    applyAction(s, { type: "change.book", id: change?.id }, admin);
    expect(s.visits.find((v) => v.id === visit?.id)?.status).toBe("cancelled");
    expect(s.missed.length).toBe(before + 1);
  });
});

describe("counts agree", () => {
  it("the inbox count matches the referrals Ask Medisense lists", () => {
    const s = seedFlow();
    const tool = adminWork(s, "referrals");
    expect(tool.items.length).toBe(referralCounts(s).open);
  });
});
