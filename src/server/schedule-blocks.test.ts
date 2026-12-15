import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { atBrisbane } from "@/lib/live/time";
import { isAway, isSlotFree, openSlots } from "./matching";
import type { TherapistDoc } from "./models";
import { addDays, brisbaneDay } from "@/lib/live/time";

const therapist = (over: Partial<TherapistDoc> = {}): TherapistDoc => ({
  _id: new ObjectId(),
  slug: "test-therapist",
  name: "Test Therapist",
  discipline: "Occupational Therapy",
  region: "Brisbane North",
  seniority: "Clinician",
  capacity: 24,
  activeClients: 0,
  caseloadScore: 30,
  sessionMinutes: 60,
  weekly: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: 540, end: 1020 })),
  timeOff: [],
  credentials: {
    registration: "OCC0000000001",
    registrationExpiry: "2099-01-01",
    screeningExpiry: "2099-01-01",
    assessmentScopes: [],
  },
  userId: new ObjectId(),
  ...over,
});

/** The next weekday at least a week ahead, so "an hour from now" never gets in the way. */
function weekday() {
  let d = addDays(brisbaneDay(new Date()), 7);
  while ([0, 6].includes(d.getUTCDay())) d = addDays(d, 1);
  return d;
}
const key = (d: Date) => d.toISOString().slice(0, 10);

describe("blocked time and part-day leave in free-time checks", () => {
  const day = weekday();
  const at = (minutes: number) => atBrisbane(day, minutes);
  /** Half-hour starts a plain clinician is free at (the simulated caseload leaves some gaps). */
  const freeStarts = () =>
    Array.from({ length: 16 }, (_, i) => 9 * 60 + i * 30).filter((m) =>
      isSlotFree(therapist(), at(m), []),
    );

  it("has free times to test against", () => {
    expect(freeStarts().length).toBeGreaterThan(1);
  });

  it("refuses a time inside blocked time", () => {
    const [m] = freeStarts();
    const t = therapist({
      blocks: [
        {
          id: "b1",
          start: at(m!),
          end: at(m! + 120),
          kind: "Notes",
          note: "",
          createdAt: new Date(),
        },
      ],
    });
    expect(isSlotFree(t, at(m!), [])).toBe(false);
  });

  it("ignores blocked time that was removed", () => {
    const [m] = freeStarts();
    const t = therapist({
      blocks: [
        {
          id: "b1",
          start: at(m!),
          end: at(m! + 120),
          kind: "Notes",
          note: "",
          createdAt: new Date(),
          removedAt: new Date(),
        },
      ],
    });
    expect(isSlotFree(t, at(m!), [])).toBe(true);
  });

  it("refuses the hours of part-day leave but not the rest of the day", () => {
    const free = freeStarts();
    const m = free[0]!;
    const other = free.find((f) => f >= m + 150);
    const t = therapist({
      timeOff: [
        {
          id: "l",
          from: key(day),
          to: key(day),
          reason: "Annual leave",
          startMin: m,
          endMin: m + 60,
        },
      ],
    });
    expect(isAway(t, day)).toBe(false);
    expect(isSlotFree(t, at(m), [])).toBe(false);
    if (other !== undefined) expect(isSlotFree(t, at(other), [])).toBe(true);
  });

  it("still treats whole-day leave as the whole day", () => {
    const t = therapist({
      timeOff: [{ id: "l", from: key(day), to: key(day), reason: "Annual leave" }],
    });
    expect(isAway(t, day)).toBe(true);
    for (const m of freeStarts()) expect(isSlotFree(t, at(m), [])).toBe(false);
  });

  it("never offers a blocked day as an open time", () => {
    const t = therapist({
      blocks: [
        {
          id: "b1",
          start: at(9 * 60),
          end: at(17 * 60),
          kind: "Meeting",
          note: "",
          createdAt: new Date(),
        },
      ],
    });
    const offered = openSlots(t, [], { limit: 40, perDay: 8 });
    expect(offered.some((s) => key(brisbaneDay(s)) === key(day))).toBe(false);
  });
});
