import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAction, type Actor } from "./actions";
import { rollForward } from "./roll";
import { seedFlow } from "./seed";
import { addBusinessDays, dayShort, dayFromIso, flowDay, isoOfDay } from "./time";

const at = (iso: string) => vi.useFakeTimers({ now: new Date(`${iso}+10:00`), toFake: ["Date"] });
const admin: Actor = { name: "Jo Marsh", role: "admin" };

afterEach(() => vi.useRealTimers());

describe("the saved workflow on later days", () => {
  it("keeps every booking and decision on its calendar date", () => {
    at("2026-12-22T09:00:00");
    const s = seedFlow();
    const visit = s.visits.find((v) => v.d > 3 && v.status === "booked");
    if (!visit) throw new Error("no visit");
    const date = dayShort(visit.d);
    const task = applyAction(s, { type: "task.create", title: "Call the plan manager" }, admin);
    expect(task).toContain("Call the plan manager");
    const leave = s.leave.map((l) => dayShort(l.fromD));

    at("2026-12-24T09:00:00");
    const next = rollForward(s);
    expect(next.seededFor).toBe("2026-12-24");
    expect(dayShort(next.visits.find((v) => v.id === visit.id)?.d ?? 0)).toBe(date);
    expect(next.tasks[0]?.title).toBe("Call the plan manager");
    expect(next.leave.map((l) => dayShort(l.fromD))).toEqual(leave);
    expect(next.visits).toHaveLength(s.visits.length);
    expect(next.doneToday).toBe(0);
  });

  it("is the same whether the days pass one at a time or together", () => {
    at("2026-12-21T09:00:00");
    const s = seedFlow();
    at("2026-12-22T09:00:00");
    const step = rollForward(s);
    at("2027-01-06T09:00:00");
    expect(rollForward(step).visits).toEqual(rollForward(s).visits);
    expect(
      rollForward(step)
        .closeOff.map((c) => c.bdAgo)
        .slice(0, 5),
    ).toEqual(
      rollForward(s)
        .closeOff.map((c) => c.bdAgo)
        .slice(0, 5),
    );
  });

  it("puts a real visit nobody closed off in the close-off queue, once", () => {
    at("2026-12-22T09:00:00");
    const s = seedFlow();
    // Tomorrow may be a public holiday on the day the tests run, so take the next booked day.
    const visit = s.visits
      .filter((v) => v.d > 0 && v.status === "booked")
      .sort((a, b) => a.d - b.d)[0];
    if (!visit) throw new Error("no visit");
    visit.example = undefined;
    at(`${isoOfDay(visit.d + 1)}T09:00:00`);
    const next = rollForward(rollForward(s));
    const mine = () => next.closeOff.filter((c) => c.id === `CO-${visit.id}`);
    expect(mine()).toHaveLength(1);
    const therapist: Actor = {
      name: "Therapist",
      role: "therapist",
      therapistId: visit.therapistId,
    };
    applyAction(next, { type: "closeoff.done", id: `CO-${visit.id}` }, therapist);
    expect(mine()).toHaveLength(0);
    expect(next.visits.find((v) => v.id === visit.id)?.closedOff).toBe(true);
  });

  it("follows the clock during the day and changes nothing when nothing is due", () => {
    at("2026-12-22T08:00:00");
    const s = seedFlow();
    expect(rollForward(s)).toBe(s);
    at("2026-12-22T16:59:00");
    const later = rollForward(s);
    const ended = later.visits.filter((v) => v.example && v.d === 0 && v.start + v.length <= 1019);
    expect(ended.length).toBeGreaterThan(0);
    expect(ended.every((v) => v.status !== "booked")).toBe(true);
  });

  it("reads today from the real clock, past midnight too", () => {
    at("2026-12-22T23:59:00");
    expect(flowDay()).toBe("2026-12-22");
    at("2026-12-23T00:01:00");
    expect(flowDay()).toBe("2026-12-23");
    expect(dayFromIso("2026-12-24")).toBe(1);
    expect(addBusinessDays(0, 1)).toBe(1);
  });
});
