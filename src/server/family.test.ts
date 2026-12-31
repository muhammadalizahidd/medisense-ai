import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import type { HistoryDto, PortalDto } from "@/lib/live/portal";
import { mustScopeAction, scopeAllows, scopeHistory, scopePortal } from "./family";
import type { UserDoc } from "./models";

const user = (scope: string[] | null): UserDoc => ({
  _id: new ObjectId(),
  email: "parent@example.test",
  name: "Parent",
  role: "client",
  passwordHash: null,
  invite: null,
  therapistId: null,
  clientId: new ObjectId(),
  homeClientId: scope ? new ObjectId() : null,
  accessScope: scope,
  createdAt: new Date(),
});

const appt = (mode: string) => ({
  id: mode,
  ref: "APT-1",
  start: "2026-12-10T00:00:00Z",
  end: "2026-12-10T01:00:00Z",
  service: "Occupational Therapy",
  clinician: "Sarah Thompson",
  mode,
  status: "Upcoming" as const,
  detail: "",
  confirmed: false,
  telehealthJoinOpen: true,
  prep: [],
  changeRequest: null,
  events: [],
});

const portal = {
  appointments: [appt("Home"), appt("Telehealth")],
  bookingRequests: [
    { id: "b", service: "OT", mode: "Home", window: "", purpose: "", status: "Booked", at: "" },
  ],
  plans: [{ id: "p" }],
  questionnaires: [{ id: "q" }],
  documents: [{ id: "d" }],
  uploads: [{ name: "u" }],
  bookable: [{ needId: "n" }],
  offers: [{ id: "o" }],
  questions: [{ visitId: "v" }],
  updates: [{ id: "up" }],
  funding: { program: "NDIS" },
  representatives: [{ name: "Linh" }],
  requests: [{ id: "r" }],
  actions: [
    { kind: "Times", title: "Pick a time", detail: "", tab: "visits" },
    { kind: "Update", title: "A question", detail: "", tab: "me" },
    { kind: "Plan", title: "Read plan", detail: "", tab: "care" },
  ],
} as unknown as PortalDto;

describe("family access scope", () => {
  it("lets a patient do everything on their own record", () => {
    const me = user(null);
    expect(scopeAllows(me, "Payments")).toBe(true);
    expect(scopePortal(me, portal)).toBe(portal);
    expect(() => mustScopeAction(me, "profile")).not.toThrow();
  });

  it("shows a linked person only the modules staff approved", () => {
    const parent = user(["Appointments", "Documents"]);
    const d = scopePortal(parent, portal);
    expect(d.appointments).toHaveLength(2);
    expect(d.appointments.every((a) => !a.telehealthJoinOpen)).toBe(true);
    expect(d.documents).toHaveLength(1);
    expect(d.plans).toHaveLength(0);
    expect(d.funding).toBeNull();
    expect(d.representatives).toHaveLength(0);
    expect(d.actions.map((a) => a.title)).toEqual(["Pick a time"]);
  });

  it("with Telehealth only, keeps just the video visits and their join", () => {
    const d = scopePortal(user(["Telehealth"]), portal);
    expect(d.appointments.map((a) => a.mode)).toEqual(["Telehealth"]);
    expect(d.appointments[0]?.telehealthJoinOpen).toBe(true);
    expect(d.bookingRequests).toHaveLength(0);
  });

  it("refuses actions outside the scope, and anything only the patient may change", () => {
    const parent = user(["Appointments"]);
    expect(() => mustScopeAction(parent, "confirm")).not.toThrow();
    for (const type of ["booking", "change", "cancel", "pick", "pick-none", "cover"])
      expect(() => mustScopeAction(parent, type)).not.toThrow();
    for (const type of ["booking", "change", "cancel", "pick"])
      expect(() => mustScopeAction(user(["Documents"]), type)).toThrow(/Appointments/);
    expect(() => mustScopeAction(parent, "identity")).toThrow(/Only the patient/);
  });
});

describe("a linked person's view of the history", () => {
  const therapy = {
    id: "n",
    about: "Falls at home",
    discharge: { at: "", reason: "Goals met", advice: "Keep walking" },
    goals: [{ id: "g" }],
    plans: [{ id: "p" }],
    visits: [appt("Home"), appt("Telehealth")],
    documents: [{ id: "d" }],
  };
  const history = {
    therapies: [therapy],
    other: { visits: [appt("Home")], documents: [{ id: "o" }] },
    sent: [{ name: "u" }],
  } as unknown as HistoryDto;

  it("is whole on the patient's own account", () => {
    expect(scopeHistory(user(null), history)).toBe(history);
  });

  it("holds back every part that wasn't shared", () => {
    const seen = scopeHistory(user(["Appointments"]), history);
    expect(seen.therapies[0]).toMatchObject({
      about: "",
      discharge: null,
      goals: [],
      plans: [],
      documents: [],
    });
    expect(seen.therapies[0]?.visits).toHaveLength(2);
    expect(seen.other.documents).toEqual([]);
    expect(seen.sent).toEqual([]);
    expect(scopeHistory(user(["Telehealth"]), history).therapies[0]?.visits).toHaveLength(1);
  });

  it("drops a therapy with nothing left to show", () => {
    expect(scopeHistory(user(["Messages"]), history).therapies).toEqual([]);
  });
});
