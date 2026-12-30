import { describe, expect, it, vi } from "vitest";
import { liveKey, pullLive, toPush, visitKey, workflowOnly, type LiveVisit } from "./live-visits";
import { newVisit } from "./action-kit";
import { seedFlow } from "./seed";
import { isoOfDay } from "./time";

vi.hoisted(() =>
  vi.useFakeTimers({ now: new Date("2026-11-03T12:20:00+10:00"), toFake: ["Date"] }),
);

const DAY = 6;
const live = (over: Partial<LiveVisit> = {}): LiveVisit => ({
  id: "a1",
  clientId: "c1",
  patient: "Robin Vale",
  program: "NDIS",
  suburb: "Aspley",
  child: false,
  therapistId: "sarah-thompson",
  day: isoOfDay(DAY),
  start: 600,
  length: 60,
  type: "Session",
  place: "Home",
  state: "open",
  flowKey: null,
  flowVisitId: null,
  ...over,
});
const agreedOn = (l: LiveVisit) => ({ ...l, flowKey: liveKey(l) });

describe("visits booked in the live schedules", () => {
  it("appear in the Calendar once, and push the starting data aside", () => {
    const s = seedFlow();
    const example = newVisit(s, {
      patient: "Made Up",
      therapistId: "sarah-thompson",
      d: DAY,
      start: 630,
      length: 60,
      type: "Session",
      place: "Home",
      status: "booked",
      closedOff: false,
      example: true,
    });
    const first = pullLive(s, [live()]);
    expect(first.changed).toBe(true);
    const mine = s.visits.filter((v) => v.liveId === "a1");
    expect(mine).toHaveLength(1);
    expect(mine[0]?.d).toBe(DAY);
    expect(s.visits).not.toContain(example);
    const again = pullLive(s, [agreedOn(live())]);
    expect(again).toEqual({ agreed: [], changed: false });
    expect(toPush(s, [agreedOn(live())]).change).toEqual([]);
  });

  it("move, finish and open a follow-up when the therapist's side says so", () => {
    const s = seedFlow();
    pullLive(s, [live()]);
    const visit = () => s.visits.find((v) => v.liveId === "a1");
    const before = liveKey(live());
    pullLive(s, [live({ start: 780, flowKey: before })]);
    expect(visit()?.start).toBe(780);
    const missed = s.missed.length;
    pullLive(s, [live({ start: 780, state: "dna", flowKey: liveKey(live({ start: 780 })) })]);
    expect(visit()?.status).toBe("dna");
    expect(s.missed).toHaveLength(missed + 1);
    expect(s.missed[0]?.what).toBe("dna");
  });

  it("bring in earlier ones too, and list those nobody closed off", () => {
    const s = seedFlow();
    const listed = s.closeOff.length;
    const before = isoOfDay(-5);
    pullLive(s, [
      live({ id: "p1", day: before }),
      live({ id: "p2", day: before, start: 720, state: "done" }),
      live({ id: "p3", day: before, start: 840, state: "off" }),
    ]);
    const mine = s.visits.filter((v) => v.liveId?.startsWith("p"));
    expect(mine.map((v) => [v.liveId, v.closedOff])).toEqual([
      ["p1", false],
      ["p2", true],
    ]);
    expect(s.closeOff).toHaveLength(listed + 1);
    pullLive(s, [
      agreedOn(live({ id: "p1", day: before })),
      live({ id: "p1", day: before, state: "done", flowKey: "older" }),
    ]);
    expect(s.closeOff).toHaveLength(listed);
  });

  it("keep a started visit started without treating it as a change", () => {
    const s = seedFlow();
    pullLive(s, [live()]);
    const l = live({ state: "started", startedMin: 604, flowKey: liveKey(live()) });
    expect(pullLive(s, [l]).changed).toBe(true);
    expect(pullLive(s, [l]).changed).toBe(false);
    expect(toPush(s, [l]).change).toEqual([]);
  });
});

describe("visits booked in the Calendar", () => {
  it("are made in the live schedule only when they are real", () => {
    const s = seedFlow();
    const real = newVisit(s, {
      patient: "Robin Vale",
      therapistId: "sarah-thompson",
      d: DAY,
      start: 600,
      length: 60,
      type: "Assessment",
      place: "Home",
      status: "booked",
      closedOff: false,
    });
    const { make } = toPush(s, []);
    expect(make.map((v) => v.id)).toContain(real.id);
    expect(make.every((v) => !v.example && v.status === "booked")).toBe(true);
    real.clash = visitKey(real);
    expect(toPush(s, []).make.map((v) => v.id)).not.toContain(real.id);
    real.start = 660;
    expect(toPush(s, []).make.map((v) => v.id)).toContain(real.id);
  });

  it("push a move the therapist's side hasn't changed since", () => {
    const s = seedFlow();
    pullLive(s, [live()]);
    const v = s.visits.find((x) => x.liveId === "a1");
    if (!v) throw new Error("not imported");
    v.start = 840;
    expect(toPush(s, [agreedOn(live())]).change).toHaveLength(1);
    // The therapist moved it too: theirs wins, and nothing is pushed over it.
    const theirs = live({ start: 900, flowKey: liveKey(live()) });
    pullLive(s, [theirs]);
    expect(v.start).toBe(900);
    expect(toPush(s, [agreedOn(theirs)]).change).toEqual([]);
  });
});

it("a therapist's own list never repeats a visit that has an appointment", () => {
  const s = seedFlow();
  pullLive(s, [live()]);
  expect(workflowOnly(s, "sarah-thompson").some((v) => v.liveId)).toBe(false);
});
