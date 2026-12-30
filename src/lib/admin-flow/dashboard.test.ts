import { describe, expect, it, vi } from "vitest";

// The approved figures are for the middle of a working day.
vi.hoisted(() => {
  vi.useFakeTimers({ now: new Date("2026-12-22T12:20:00+10:00"), toFake: ["Date"] });
});

import {
  filterQuery,
  funnelRows,
  headlineNumbers,
  kindCounts,
  needs,
  NO_FILTERS,
  programCounts,
  readFilters,
  referralFunnel,
  roomFor,
  searchFlow,
  SETTINGS,
  settingCounts,
  taskCounts,
  tasksIn,
  teamToday,
  therapyCounts,
  todayStatus,
  visitsIn,
  weeklyVisits,
  type Filters,
} from "./dashboard";
import { closeOffTotals, dayStats, openIncidents, referralCounts, working } from "./derive";
import { applyAction } from "./actions";
import { seedFlow } from "./seed";
import { holidaysBetween } from "./time";
import { PROGRAMS } from "./types";

const s = seedFlow();
const all = NO_FILTERS;
const today = visitsIn(s, all);
const sum = (rows: { n: number }[]) => rows.reduce((a, r) => a + r.n, 0);
const counts = (rows: { key: string; n: number }[]) =>
  Object.fromEntries(rows.map((r) => [r.key, r.n]));

describe("the approved figures", () => {
  it("opens on 63 visits, split the way the design shows", () => {
    expect(headlineNumbers(s, all)).toMatchObject({
      visits: 63,
      visitsChange: { by: 2 },
      initial: 8,
      review: 4,
      sessions: 44,
      sessionsChange: { by: 1 },
      telehealth: 9,
      telehealthShare: 14,
      patients: 293,
      newPatients: 5,
      tasksDue: 18,
      tasksOverdue: 6,
    });
    expect(counts(settingCounts(today))).toEqual({
      Home: 31,
      School: 11,
      Telehealth: 9,
      Community: 6,
      Daycare: 4,
      "Day program": 2,
    });
    expect(counts(kindCounts(today))).toEqual({
      Sessions: 44,
      "Initial assessments": 8,
      "Review assessments": 4,
      "Plan reviews": 4,
      "Case conferences": 2,
      Discharges: 1,
    });
    expect(
      Object.fromEntries(
        programCounts(s, all, today).map((p) => [p.program, [p.visits, p.patients]]),
      ),
    ).toEqual({
      NDIS: [26, 112],
      "Early Childhood": [8, 41],
      "Aged Care": [14, 68],
      DVA: [6, 24],
      "Workers Comp": [5, 21],
      Private: [4, 27],
    });
  });

  it("draws eight weeks ending this week", () => {
    const w = weeklyVisits(s, all);
    const target = [235, 243, 247, 248, 253, 261, 252, 234];
    w.weeks.forEach((x, i) => {
      const short = holidaysBetween(x.d, x.d + 4).length;
      // The team can't fit a normal week into three days, so a week like that may fall short.
      if (short < 2) expect(x.visits, x.label).toBe(target[i]);
      else expect(x.visits, x.label).toBeLessThanOrEqual(target[i] ?? 0);
    });
  });

  it("follows 41 referrals to 24 first visits, with the inbox's open stages", () => {
    const r = referralFunnel(s, all);
    expect(r.steps.map((x) => x.n)).toEqual([41, 33, 29, 24]);
    expect(r).toMatchObject({ daysToVisit: 8, review: 4, info: 2, toMatch: 4, offers: 1 });
  });

  it("counts places, tasks and what needs attention", () => {
    expect(roomFor(s, all).total).toBe(150);
    expect(taskCounts(s, all)).toEqual({ open: 41, overdue: 6, today: 12, later: 23, noOwner: 4 });
    expect(Object.fromEntries(needs(s, all).map((n) => [n.id, n.items.length]))).toEqual({
      incidents: 2,
      unwell: 1,
      "not-started": 1,
      texts: 6,
      expired: 3,
      notes: 12,
      reports: 3,
      leave: 7,
      documents: 2,
      offers: 1,
    });
    expect(todayStatus(s, all).list).toHaveLength(6);
  });
});

describe("the Dashboard agrees with the screens it opens", () => {
  it("matches the calendar, Work and approvals, the inbox and clinical oversight", () => {
    const n = Object.fromEntries(needs(s, all).map((x) => [x.id, x.items.length]));
    expect(dayStats(s, 0).total).toBe(today.length);
    expect(teamToday(s, all).working).toBe(working(s).length);
    expect(n.notes).toBe(closeOffTotals(s).late);
    expect(n.incidents).toBe(openIncidents(s).length);
    const r = referralFunnel(s, all);
    expect(r.review + r.info).toBe(referralCounts(s).open);
  });

  it("shows only therapists working and visits inside today's hours", () => {
    const away = new Set(
      teamToday(s, all)
        .list.filter((x) => x.state !== "working" && x.state !== "unwell")
        .map((x) => x.therapist.id),
    );
    expect(today.filter((v) => away.has(v.therapistId))).toEqual([]);
  });
});

describe("filters", () => {
  const parts: Filters[][] = [
    (["North", "South"] as const).map((region) => ({ ...all, region: [region] })),
    SETTINGS.map((setting) => ({ ...all, setting: [setting] })),
    PROGRAMS.map((program) => ({ ...all, program: [program] })),
    therapyCounts(s, s.visits).map((x) => ({ ...all, therapy: [x.key] })),
    s.therapists.map((t) => ({ ...all, therapist: [t.id] })),
  ];
  it("split every chart into parts that add up to the whole", () => {
    for (const list of parts) {
      expect(list.reduce((n, f) => n + visitsIn(s, f).length, 0)).toBe(63);
      expect(list.reduce((n, f) => n + weeklyVisits(s, f).thisWeek, 0)).toBe(
        weeklyVisits(s, all).thisWeek,
      );
    }
    expect(sum(therapyCounts(s, today))).toBe(63);
    for (const list of [parts[0], parts[2], parts[3]])
      expect((list ?? []).reduce((n, f) => n + funnelRows(s, f).length, 0)).toBe(41);
    for (const list of [parts[0], parts[3], parts[4]]) {
      expect((list ?? []).reduce((n, f) => n + roomFor(s, f).total, 0)).toBe(150);
      expect((list ?? []).reduce((n, f) => n + teamToday(s, f).working, 0)).toBe(
        teamToday(s, all).working,
      );
      expect((list ?? []).reduce((n, f) => n + tasksIn(s, f).length, 0)).toBe(41);
    }
  });
});

describe("choosing several at once", () => {
  it("adds the choices together", () => {
    const n = (f: Partial<Filters>) => visitsIn(s, { ...all, ...f }).length;
    expect(n({ program: ["NDIS", "DVA"] })).toBe(
      n({ program: ["NDIS"] }) + n({ program: ["DVA"] }),
    );
    expect(n({ region: ["North", "South"] })).toBe(63);
  });

  it("keeps them in the address", () => {
    const f: Filters = {
      ...all,
      program: ["NDIS", "Aged Care"],
      region: ["North"],
      therapist: ["a", "b"],
    };
    expect(readFilters(new URLSearchParams(filterQuery(f)))).toEqual(f);
  });
});

describe("working from the lists", () => {
  const admin = { name: "Jo Marsh", role: "admin" as const };
  it("gives a task an owner, then finishes it", () => {
    const x = seedFlow();
    const before = taskCounts(x, all);
    const id = x.tasks.find((t) => !t.owner)?.id ?? "";
    expect(() => applyAction(x, { type: "task.assign", id, owner: "Nobody" }, admin)).toThrow();
    applyAction(x, { type: "task.assign", id, owner: "Sam Rivera" }, admin);
    expect(taskCounts(x, all).noOwner).toBe(before.noOwner - 1);
    applyAction(x, { type: "task.done", id }, admin);
    expect(taskCounts(x, all).open).toBe(before.open - 1);
  });

  it("clears a late visit once it has started", () => {
    const x = seedFlow();
    const late = needs(x, all).find((n) => n.id === "not-started")?.items ?? [];
    for (const v of late) applyAction(x, { type: "visit.started", visitId: v.id }, admin);
    expect(late.length).toBeGreaterThan(0);
    expect(needs(x, all).find((n) => n.id === "not-started")?.items).toEqual([]);
  });
});

describe("what each role is offered", () => {
  const only =
    (...pages: string[]) =>
    (href: string) =>
      pages.some((p) => href.startsWith(p)) || href.startsWith("/admin/home");

  it("shows a queue only to people whose role opens it", () => {
    const ids = needs(s, all, only("/care/schedule", "/care/hr")).map((n) => n.id);
    expect(ids).toEqual(["unwell", "not-started", "expired", "leave", "documents"]);
    expect(needs(s, all, only())).toEqual([]);
    expect(todayStatus(s, all, only()).list).toEqual([]);
  });

  it("never links a row to a page the person can't open", () => {
    const opens = only("/care/schedule", "/care/hr");
    const links = needs(s, all, opens).flatMap((n) => n.items.map((i) => i.href));
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((href) => !opens(href))).toEqual([]);
    expect(searchFlow(s, "liam", only("/care/referrals")).every((x) => x.id.startsWith("r-"))).toBe(
      true,
    );
  });
});
