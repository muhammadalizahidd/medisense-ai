import { ObjectId } from "mongodb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, brisbaneDay, brisbaneMinutes, isoWeekday } from "@/lib/live/time";
import {
  allOpenSlots,
  availabilitySummary,
  isAway,
  isVerified,
  openSlots,
  rankTherapists,
  slotsFrom,
} from "./matching";
import type { TherapistDoc } from "./models";

const key = (d: Date) => brisbaneDay(d).toISOString().slice(0, 10);
const tomorrow = addDays(brisbaneDay(new Date()), 1);

const therapist = (over: Partial<TherapistDoc> = {}): TherapistDoc => ({
  _id: new ObjectId(),
  slug: "test-therapist",
  name: "Test Therapist",
  discipline: "Occupational Therapy",
  region: "Brisbane North",
  seniority: "Clinician",
  capacity: 24,
  activeClients: 12,
  caseloadScore: 30,
  sessionMinutes: 60,
  weekly: [1, 3, 4].map((weekday) => ({ weekday, start: 540, end: 900 })),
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

describe("availability in matching", () => {
  it("only offers times on working days and inside the therapist's hours", () => {
    const slots = openSlots(therapist(), [], { limit: 12, perDay: 3 });
    expect(slots.length).toBeGreaterThan(0);
    for (const s of slots) {
      expect([1, 3, 4]).toContain(isoWeekday(brisbaneDay(s)));
      expect(brisbaneMinutes(s)).toBeGreaterThanOrEqual(540);
      expect(brisbaneMinutes(s) + 60).toBeLessThanOrEqual(900);
    }
  });

  it("offers nothing during time off", () => {
    const off = { id: "a", from: key(tomorrow), to: key(addDays(tomorrow, 6)), reason: "Leave" };
    const t = therapist({ timeOff: [off] });
    expect(isAway(t, addDays(tomorrow, 2))).toBe(true);
    for (const s of openSlots(t, [], { limit: 12, perDay: 3 })) {
      // A slot before the leave starts (later today) is fine; none may fall inside it.
      expect(key(s) >= off.from && key(s) <= off.to).toBe(false);
    }
  });

  it("describes the working pattern and upcoming leave in words", () => {
    const off = {
      id: "a",
      from: key(addDays(tomorrow, 2)),
      to: key(addDays(tomorrow, 3)),
      reason: "Leave",
    };
    const summary = availabilitySummary(therapist({ timeOff: [off] }));
    expect(summary.pattern).toBe("Mon, Wed, Thu · 9 am–3 pm");
    expect(summary.away).toHaveLength(1);
  });

  it("ranks without throwing and returns availability with every match", () => {
    const ranked = rankTherapists(
      [therapist(), therapist({ slug: "b", caseloadScore: 85 })],
      new Map(),
      "Brisbane North",
    );
    expect(ranked).toHaveLength(2);
    expect(ranked[0]?.status).toBe("Healthy");
    expect(ranked.every((m) => m.availability.pattern.length > 0)).toBe(true);
  });
});

describe("verified clinicians only", () => {
  const expired = {
    registration: "OCC0000000002",
    registrationExpiry: "2020-01-01",
    screeningExpiry: "2099-01-01",
    assessmentScopes: [],
  };

  it("treats a clinician with in-date registration and screening as verified", () => {
    expect(isVerified(therapist())).toBe(true);
  });

  it("does not treat missing or expired credentials as verified", () => {
    expect(isVerified(therapist({ credentials: undefined }))).toBe(false);
    expect(isVerified(therapist({ credentials: expired }))).toBe(false);
  });

  it("leaves unverified clinicians out of the matches instead of listing them", () => {
    const ranked = rankTherapists(
      [therapist({ name: "Verified" }), therapist({ name: "Unverified", credentials: expired })],
      new Map(),
      "Brisbane North",
    );
    expect(ranked.map((m) => m.name)).toEqual(["Verified"]);
  });
});

describe("slotsFrom: free times from a Calendar click", () => {
  // Every weekday rostered, so the day a week from tomorrow is always a working day.
  const t = therapist({
    weekly: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, start: 540, end: 900 })),
  });
  // The caseload's busy times come from a hash of the date, so a fixed day could be fully booked
  // on some calendar dates: use the first day in the next three weeks with a free afternoon.
  const afternoon = (d: Date) => new Date(d.getTime() + (13 * 60 + 10) * 60_000 - 10 * 3_600_000);
  const day =
    Array.from({ length: 21 }, (_, i) => addDays(tomorrow, 7 + i)).find(
      (d) => slotsFrom(t, [], afternoon(d)).length > 0,
    ) ?? addDays(tomorrow, 7);

  it("offers that day's free times from the moment clicked, on the half hour", () => {
    const at = afternoon(day);
    const slots = slotsFrom(t, [], at);
    expect(slots.length).toBeGreaterThan(0);
    for (const s of slots) {
      expect(key(s)).toBe(key(day));
      expect(brisbaneMinutes(s)).toBeGreaterThanOrEqual(13 * 60 + 30);
      expect(brisbaneMinutes(s) % 30).toBe(0);
      expect(brisbaneMinutes(s) + 60).toBeLessThanOrEqual(900);
    }
  });

  it("offers nothing after the clinician's hours end", () => {
    const at = new Date(day.getTime() + 15 * 60 * 60_000 - 10 * 3_600_000);
    expect(slotsFrom(t, [], at)).toEqual([]);
  });
});

describe("today's availability", () => {
  afterEach(() => vi.useRealTimers());

  // Monday 7 Dec 2026, 8:00 am in Brisbane (UTC+10).
  const monday8am = new Date("2026-12-06T22:00:00Z");
  const everyDay = therapist({
    weekly: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, start: 540, end: 1020 })),
  });

  it("offers what is left of today, an hour or more ahead", () => {
    vi.useFakeTimers({ now: monday8am });
    const slots = allOpenSlots(everyDay, [], { days: 1, from: monday8am });
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => key(s) === "2026-12-07")).toBe(true);
    expect(Math.min(...slots.map((s) => s.getTime()))).toBeGreaterThanOrEqual(
      monday8am.getTime() + 60 * 60_000,
    );
  });

  it("can still start from tomorrow", () => {
    vi.useFakeTimers({ now: monday8am });
    const slots = allOpenSlots(everyDay, [], { days: 1, from: monday8am, includeToday: false });
    expect(slots.every((s) => key(s) === "2026-12-08")).toBe(true);
  });
});
