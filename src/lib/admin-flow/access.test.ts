import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_DEMO_DATE = "2026-12-17";
});

import type { PageAccess } from "@/lib/permissions/pages";
import { applyAction, FlowError, type Actor } from "./actions";
import { canAct } from "./permissions";
import { seedFlow } from "./seed";

const apps = {
  admin: true,
  therapist: false,
  mobile: { family: false, patient: false, staff: false, therapist: false },
};
const access = (...permissions: string[]): PageAccess => ({ permissions, superAdmin: false, apps });

describe("who may run an admin action", () => {
  it("lets a scheduler approve leave and book visits, but not decide referrals", () => {
    const scheduler = access("schedule.manage");
    expect(canAct("leave.approve", scheduler)).toBe(true);
    expect(canAct("visit.book", scheduler)).toBe(true);
    expect(canAct("referral.decide", scheduler)).toBe(false);
  });

  it("keeps a finance-only person out of the care queues", () => {
    const finance = access("billing.manage");
    for (const type of ["referral.decide", "visit.book", "leave.approve", "missed.outcome"]) {
      expect(canAct(type, finance)).toBe(false);
    }
  });

  it("lets the Super Admin do everything", () => {
    expect(canAct("referral.decide", { permissions: [], superAdmin: true, apps })).toBe(true);
  });
});

describe("therapists act only on their own work", () => {
  it("refuses to close off another therapist's visit", () => {
    const s = seedFlow();
    const visit = s.visits.find((v) => v.d < 0 && v.therapistId);
    expect(visit).toBeDefined();
    if (!visit) return;
    const other = s.therapists.find((t) => t.id !== visit.therapistId);
    const actor: Actor = { name: "Someone else", role: "therapist", therapistId: other?.id };
    expect(() => applyAction(s, { type: "visit.closeOff", id: visit.id }, actor)).toThrow(
      FlowError,
    );
  });
});

describe("website referrals", () => {
  const admin: Actor = { name: "Website form", role: "admin" };

  it("lands in the inbox with its link, moves on when answered and closes when withdrawn", () => {
    const s = seedFlow();
    applyAction(
      s,
      {
        type: "referral.add",
        liveId: "live-1",
        form: {
          first: "Test",
          last: "Person",
          program: "NDIS",
          channel: "Website form",
          owner: "",
          services: [{ discipline: "Occupational therapy", place: "Home" }],
        },
      },
      admin,
    );
    const r = s.referrals.find((x) => x.liveId === "live-1");
    expect(r).toBeDefined();
    if (!r) return;
    expect(r.owner).toBeNull();
    expect(r.id).toMatch(/^REF-\d{4}$/);
    expect(new Set(s.referrals.map((x) => x.id)).size).toBe(s.referrals.length);

    r.stage = "needs-info";
    applyAction(s, { type: "system.liveReferral", liveId: "live-1", event: "answered" }, admin);
    expect(r.stage).toBe("needs-review");

    applyAction(s, { type: "system.liveReferral", liveId: "live-1", event: "withdrawn" }, admin);
    expect(r.stage).toBe("declined");
  });
});
