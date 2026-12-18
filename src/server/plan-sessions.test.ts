import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { todayInput } from "@/lib/live/time";
import type { AppointmentDoc, PlanDoc, UserDoc } from "./models";

/* Booking a plan's sessions, above all after the plan was edited: nothing is booked twice. */

type Row = Record<string, unknown>;

const same = (a: unknown, b: unknown) =>
  a instanceof ObjectId && b instanceof ObjectId ? a.equals(b) : a === b;

/** Just the query operators these functions use. */
function matches(row: Row, filter: Row): boolean {
  return Object.entries(filter).every(([key, want]) => {
    if (key === "$or") return (want as Row[]).some((f) => matches(row, f));
    const have = row[key] ?? null;
    if (want === null || typeof want !== "object" || want instanceof ObjectId)
      return same(have, want);
    const q = want as { $in?: unknown[]; $nin?: unknown[]; $gte?: Date; $ne?: unknown };
    return (
      (!q.$in || q.$in.some((x) => same(x, have))) &&
      (!q.$nin || !q.$nin.some((x) => same(x, have))) &&
      (!q.$gte || (have instanceof Date && have >= q.$gte)) &&
      (q.$ne === undefined || !same(have, q.$ne))
    );
  });
}
const table = (rows: Row[]) => ({
  findOne: async (f: Row) => rows.find((r) => matches(r, f)) ?? null,
  find: (f: Row) => ({ toArray: async () => rows.filter((r) => matches(r, f)) }),
  insertOne: async (r: Row) => void rows.push(r),
});

const visits: Row[] = [];
const plans: Row[] = [];
const exts: Row[] = [];
const therapistId = new ObjectId();
const clientId = new ObjectId();

vi.mock("./db", () => ({
  collections: async () => ({
    appointments: table(visits),
    plans: table(plans),
    therapists: table([
      { _id: therapistId, sessionMinutes: 60, discipline: "Occupational Therapy" },
    ]),
    users: table([]),
    db: { collection: () => table(exts) },
  }),
}));
vi.mock("./apt-ref", () => ({ nextAptRef: async () => "APT-1" }));
vi.mock("./live", () => ({ publish: async () => undefined }));
vi.mock("./sessions", () => ({}));
const heldAt = (wanted: Date, held: { start: Date }[]) =>
  held.some((h) => h.start.getTime() === wanted.getTime());
vi.mock("./visits", () => ({
  // Free unless something is already held at that moment.
  nextFreeNear: (_: unknown, wanted: Date, held: { start: Date }[]) =>
    heldAt(wanted, held) ? null : wanted,
  nearestFreeOnDay: () => null,
}));
vi.mock("./matching", () => ({
  busyReason: (_: unknown, wanted: Date, held: { start: Date }[]) =>
    heldAt(wanted, held) ? "Clashes with a booked visit" : null,
  worksOn: () => true,
  workWeekdays: () => [1, 2, 3, 4, 5],
}));

const { bookPlanSessions } = await import("./plan-sessions");

const user = { role: "therapist", therapistId } as UserDoc;
const at = (day: string) => new Date(`${day}T10:00:00+10:00`);
const plan = (version: number, created: string, supersedes: ObjectId | null) => {
  const p = {
    _id: new ObjectId(),
    version,
    clientId,
    needId: "n1",
    therapistId,
    createdAt: new Date(`${created}T00:00:00+10:00`),
  } as PlanDoc;
  plans.push(p as unknown as Row);
  exts.push({ _id: p._id, supersedes });
  return p;
};
const visit = (p: PlanDoc, day: string, status: AppointmentDoc["status"] = "booked") =>
  visits.push({
    _id: new ObjectId(),
    planId: p._id,
    clientId,
    therapistId,
    start: at(day),
    status,
    holdsSlot: status === "booked",
  });
const book = (p: PlanDoc, sessions: number, over: Row = {}) =>
  bookPlanSessions(user, p, {
    start: "2026-12-01",
    time: "10:00",
    sessions,
    everyDays: 7,
    days: [2],
    minutes: 60,
    telehealth: false,
    ownDates: true,
    ...over,
  });
const days = (list: Date[]) => list.map((d) => todayInput(d));

beforeEach(() => {
  vi.useFakeTimers({ now: at("2026-12-13") });
  visits.length = plans.length = exts.length = 0;
});
afterEach(() => vi.useRealTimers());

describe("booking an edited plan", () => {
  it("books nothing when the earlier version's sessions already cover it", async () => {
    const v1 = plan(1, "2026-11-20", null);
    visit(v1, "2026-12-01", "completed");
    visit(v1, "2026-12-08", "completed");
    visit(v1, "2026-12-15");
    visit(v1, "2026-12-22");
    const v2 = plan(2, "2026-12-12", v1._id);
    expect(await book(v2, 4)).toMatchObject({ booked: [], skipped: [], moved: 0 });
    expect(visits).toHaveLength(4);
  });

  it("books only the extra sessions, after the ones already there", async () => {
    const v1 = plan(1, "2026-11-20", null);
    visit(v1, "2026-12-01", "completed");
    visit(v1, "2026-12-08", "completed");
    visit(v1, "2026-12-15");
    visit(v1, "2026-12-22");
    const v2 = plan(2, "2026-12-12", v1._id);
    expect(days((await book(v2, 6)).booked)).toEqual(["2026-12-29", "2027-01-05"]);
    // Signing a third version counts all of them.
    const v3 = plan(3, "2026-12-13", v2._id);
    expect((await book(v3, 6)).booked).toEqual([]);
  });

  it("books a cancelled session again, and leaves another service's plan alone", async () => {
    const other = { ...plan(1, "2026-11-01", null), needId: "n2" } as PlanDoc;
    visit(other, "2026-12-15");
    const v1 = plan(1, "2026-11-20", null);
    visit(v1, "2026-12-15", "cancelled");
    visit(v1, "2026-12-22");
    const v2 = plan(2, "2026-12-12", v1._id);
    // The other service holds the usual time that day, so that date is reported, not dropped.
    const r = await book(v2, 2, { start: "2026-12-15" });
    expect(days([...r.booked, ...r.skipped.map((x) => x.at)])).toEqual(["2026-12-15"]);
    expect(r.skipped[0]?.reason).toBe("Clashes with a booked visit");
  });
});

describe("booking a new plan", () => {
  it("books every session from the first date", async () => {
    const v1 = plan(1, "2026-12-12", null);
    const r = await book(v1, 3, { start: "2026-12-15" });
    expect(days(r.booked)).toEqual(["2026-12-15", "2026-12-22", "2026-12-29"]);
  });

  it("carries a first date that has passed on from today, in the same rhythm", async () => {
    const v1 = plan(1, "2026-12-12", null);
    const r = await book(v1, 3, { ownDates: false });
    expect(days(r.booked)).toEqual(["2026-12-15", "2026-12-22", "2026-12-29"]);
  });

  it("says why a date couldn't be placed instead of dropping it", async () => {
    const other = { ...plan(1, "2026-11-01", null), needId: "n2" } as PlanDoc;
    visit(other, "2026-12-22");
    const v1 = plan(1, "2026-12-12", null);
    const r = await book(v1, 3, { start: "2026-12-15", ownDates: false });
    expect(days(r.booked)).toEqual(["2026-12-15", "2026-12-29"]);
    expect(r.skipped.map((x) => [todayInput(x.at), x.reason])).toEqual([
      ["2026-12-22", "Clashes with a booked visit"],
    ]);
  });
});
