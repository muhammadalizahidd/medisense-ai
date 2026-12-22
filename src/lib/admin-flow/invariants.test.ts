import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * The workflow's example data is moved to whatever day it is. These checks run the seed on several
 * days (ordinary weeks, the Christmas holidays, a weekend) and hold it to the rules every screen and
 * portal relies on.
 */

const DAYS = [
  "2026-12-17", // the day it was written for
  "2026-11-03", // a Tuesday
  "2026-12-21", // the week of Christmas
  "2026-12-24", // the day before a public holiday
  "2027-03-06", // a Saturday
  "2027-04-23", // the Friday before Anzac Day holiday
];

async function load(day: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_DEMO_DATE", day);
  const time = await import("./time");
  const seed = await import("./seed");
  const derive = await import("./derive");
  return { time, state: seed.seedFlow(), derive };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

const TYPED_DATE =
  /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g;

describe.each(DAYS)("workflow seeded on %s", (day) => {
  it("starts on a workday that is today or the next one", async () => {
    const { time, state } = await load(day);
    expect(state.seededFor).toBe(time.FLOW_DAY);
    expect(time.FLOW_DAY >= day).toBe(true);
    expect(time.isWorkday(0)).toBe(true);
  });

  it("books nobody twice at the same time", async () => {
    const { state } = await load(day);
    const live = state.visits.filter((v) => v.status !== "cancelled" && v.status !== "dna");
    for (const a of live)
      for (const b of live)
        if (a.id < b.id && a.therapistId === b.therapistId && a.d === b.d)
          expect(
            a.start + a.length <= b.start || b.start + b.length <= a.start,
            `${a.therapistId} day ${a.d}: ${a.patient} and ${b.patient}`,
          ).toBe(true);
  });

  it("puts no visit on a weekend or public holiday", async () => {
    const { time, state } = await load(day);
    for (const v of state.visits)
      expect(time.isWorkday(v.d), `${v.patient} on ${time.dayShort(v.d)}`).toBe(true);
  });

  it("writes every date in text as a real date of the workflow's calendar", async () => {
    const { time, state } = await load(day);
    const text = JSON.stringify(state);
    const shown = new Set<string>();
    for (let d = -400; d <= 400; d += 1) shown.add(time.dayShort(d));
    for (const m of text.matchAll(TYPED_DATE)) expect(shown.has(m[0]), m[0]).toBe(true);
  });

  it("moves typed dates by the same business days as the records they describe", async () => {
    const { time, state } = await load(day);
    // Aisha's leave plan was written as "Move to" the first workday after her leave.
    const leave = state.leave.find((l) => l.id === "LV-1");
    expect(leave).toBeDefined();
    if (!leave) return;
    const label = JSON.stringify(leave.clashes[0]);
    expect(label).toContain(time.dayShort(time.addBusinessDays(leave.toD, 1)));
  });

  it("shows the same counts on every card, badge and queue", async () => {
    const { state, derive } = await load(day);
    const q = derive.queueCounts(state);
    expect(q.changes.new).toBe(state.changes.filter((c) => c.status === "new").length);
    expect(derive.referralCounts(state).open).toBeGreaterThan(0);
  });
});
