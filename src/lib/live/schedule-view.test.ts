import { describe, expect, it } from "vitest";
import {
  addDays,
  atMinute,
  awayLabel,
  busyIntervals,
  closedDays,
  dayOf,
  dayTotals,
  financeKeys,
  fit,
  freeBlocks,
  hm,
  kindOf,
  leaveBy,
  minuteOf,
  mondayOf,
  monthTotals,
  movedLabel,
  readinessOf,
  settingOf,
  weekHours,
  type AwayDto,
  type ScheduleBlockDto,
  type ScheduleVisit,
} from "./schedule-view";

const MON = "2026-12-14";
const iso = (day: string, minute: number) => new Date(atMinute(day, minute)).toISOString();

function visit(
  day: string,
  from: number,
  to: number,
  extra: Partial<ScheduleVisit> = {},
): ScheduleVisit {
  return {
    id: `${day}-${from}`,
    ref: `V-${from}`,
    patient: "Harper Nguyen",
    start: iso(day, from),
    end: iso(day, to),
    status: "Confirmed",
    purpose: "Treatment Session",
    kind: "session",
    modality: "In person",
    location: "Home",
    travelMinutes: null,
    program: "NDIS",
    booking: { setting: null, consent: "given" },
    site: null,
    confirmation: "Confirmed by participant",
    ...extra,
  } as unknown as ScheduleVisit;
}

const none = {
  events: [] as ScheduleVisit[],
  blocks: [] as ScheduleBlockDto[],
  away: [] as AwayDto[],
  hours: [],
};

describe("Brisbane time", () => {
  it("reads the Brisbane day and minute of an instant", () => {
    expect(dayOf("2026-12-13T23:30:00Z")).toBe(MON);
    expect(minuteOf("2026-12-13T23:30:00Z")).toBe(9 * 60 + 30);
    expect(atMinute(MON, 9 * 60)).toBe(Date.parse("2026-12-13T23:00:00Z"));
  });
  it("finds the Monday of a week", () => {
    expect(mondayOf("2026-12-18")).toBe(MON);
    expect(mondayOf("2026-12-20")).toBe(MON);
    expect(addDays(MON, 7)).toBe("2026-12-21");
  });
  it("writes hours and minutes", () => {
    expect(hm(135)).toBe("2 h 15");
    expect(hm(180)).toBe("3 h");
    expect(hm(30)).toBe("30 min");
  });
});

describe("one visit", () => {
  it("maps purposes to kinds", () => {
    expect(kindOf("Initial Assessment")).toBe("assessment");
    expect(kindOf("Review")).toBe("review");
    expect(kindOf("Discharge Visit")).toBe("discharge");
    expect(kindOf("Case Conference")).toBe("meeting");
    expect(kindOf("Treatment Session")).toBe("session");
  });
  it("reads the setting", () => {
    const base = {
      modality: "In person",
      location: "Home",
      booking: { setting: null },
      site: null,
    } as const;
    expect(settingOf({ ...base, modality: "Telehealth" } as never)).toBe("Telehealth");
    expect(settingOf({ ...base, location: "Clinic" } as never)).toBe("Clinic");
    expect(
      settingOf({
        ...base,
        booking: { setting: "community" },
        site: { siteName: "Ashgrove State School" },
      } as never),
    ).toBe("School");
    expect(
      settingOf({
        ...base,
        booking: { setting: "community" },
        site: { siteName: "Little Gums Daycare" },
      } as never),
    ).toBe("Daycare");
    expect(
      settingOf({
        ...base,
        booking: { setting: "community" },
        site: { siteName: "Park" },
      } as never),
    ).toBe("Community");
  });
  it("lists what is still open, and Ready when nothing is", () => {
    expect(readinessOf(visit(MON, 540, 600))[0]?.id).toBe("address");
    const open = readinessOf({
      modality: "Telehealth",
      confirmation: "Awaiting participant",
      booking: { consent: "to-confirm" },
      site: null,
    } as never);
    expect(open.map((r) => r.id)).toEqual(["consent", "confirm"]);
    const ready = readinessOf({
      modality: "Telehealth",
      confirmation: "Confirmed by participant",
      booking: { consent: "given" },
      site: null,
    } as never);
    expect(ready).toEqual([{ id: "ready", label: "Ready" }]);
  });
  it("never invents a drive time", () => {
    expect(leaveBy(visit(MON, 12 * 60, 13 * 60))).toBeNull();
    expect(leaveBy(visit(MON, 12 * 60, 13 * 60, { travelMinutes: 22 }))).toBe(
      "Drive 22 min · leave 11:38",
    );
  });
  it("says where a moved visit came from", () => {
    expect(movedLabel({ movedFrom: null })).toBeNull();
    expect(movedLabel({ movedFrom: { day: "2026-12-28", holiday: "Boxing Day holiday" } })).toBe(
      "moved from Mon (holiday)",
    );
  });
});

describe("busy time and free time", () => {
  const events = [visit(MON, 9 * 60, 10 * 60), visit(MON, 13 * 60, 14 * 60)];
  const blocks: ScheduleBlockDto[] = [
    { id: "b", start: iso(MON, 11 * 60), end: iso(MON, 12 * 60), kind: "Notes", note: "" },
  ];
  it("counts visits, blocks and part-day leave as busy", () => {
    const away: AwayDto[] = [
      { from: MON, to: MON, startMin: 15 * 60, endMin: null, label: "Annual" },
    ];
    const busy = busyIntervals(events, blocks, away, atMinute(MON, 0), atMinute(MON, 24 * 60));
    expect(busy).toHaveLength(4);
    expect(busy[3]?.start).toBe(atMinute(MON, 15 * 60));
  });
  it("lists free stretches of at least half an hour", () => {
    const free = freeBlocks(MON, events, blocks, [], []);
    expect(free.map((f) => [minuteOf(f.start), minuteOf(f.end)])).toEqual([
      [10 * 60, 11 * 60],
      [12 * 60, 13 * 60],
      [14 * 60, 17 * 60],
    ]);
  });
  it("offers nothing on a public holiday or a weekend", () => {
    expect(freeBlocks("2026-12-25", [], [], [], [])).toEqual([]);
    expect(freeBlocks("2026-12-19", [], [], [], [])).toEqual([]);
  });
});

describe("whether an asked-for time fits", () => {
  const ctx = {
    ...none,
    events: [visit(MON, 9 * 60, 10 * 60)],
    blocks: [
      { id: "b", start: iso(MON, 11 * 60), end: iso(MON, 12 * 60), kind: "Admin", note: "" },
    ] as ScheduleBlockDto[],
  };
  it("is free in an open gap", () => {
    expect(fit(atMinute(MON, 10 * 60), atMinute(MON, 11 * 60), ctx).fit).toBe("free");
  });
  it("clashes with a visit and with a block", () => {
    expect(fit(atMinute(MON, 9 * 60 + 30), atMinute(MON, 10 * 60 + 30), ctx).fit).toBe("clash");
    expect(fit(atMinute(MON, 11 * 60 + 15), atMinute(MON, 11 * 60 + 45), ctx).clashWith).toBe(
      "Admin block",
    );
  });
  it("ignores the visit being moved", () => {
    const own = ctx.events[0]!;
    expect(
      fit(atMinute(MON, 9 * 60), atMinute(MON, 10 * 60), { ...ctx, ignoreId: own.id }).fit,
    ).toBe("free");
  });
  it("is closed on a holiday and on leave", () => {
    expect(fit(atMinute("2026-12-25", 9 * 60), atMinute("2026-12-25", 10 * 60), ctx)).toEqual({
      fit: "closed",
      clashWith: "Christmas Day",
    });
    const away: AwayDto[] = [
      { from: MON, to: MON, startMin: 12 * 60, endMin: null, label: "Annual" },
    ];
    expect(fit(atMinute(MON, 13 * 60), atMinute(MON, 14 * 60), { ...ctx, away }).fit).toBe(
      "closed",
    );
    expect(fit(atMinute(MON, 10 * 60), atMinute(MON, 11 * 60), { ...ctx, away }).fit).toBe("free");
  });
  it("is outside hours before 9, after 5 and on a weekend", () => {
    expect(fit(atMinute(MON, 8 * 60), atMinute(MON, 9 * 60), ctx).fit).toBe("outside-hours");
    expect(fit(atMinute(MON, 16 * 60 + 30), atMinute(MON, 17 * 60 + 30), ctx).fit).toBe(
      "outside-hours",
    );
    expect(fit(atMinute("2026-12-19", 10 * 60), atMinute("2026-12-19", 11 * 60), ctx).fit).toBe(
      "outside-hours",
    );
  });
});

describe("totals", () => {
  it("totals a day", () => {
    expect(dayTotals([visit(MON, 540, 600), visit(MON, 780, 855)], []).label).toBe(
      "2 visits · 2 h 15",
    );
    const meeting = visit(MON, 840, 900, { kind: "meeting" });
    expect(dayTotals([visit(MON, 540, 600), meeting], []).label).toBe("1 visit, 1 meeting · 2 h");
    expect(dayTotals([], []).label).toBeNull();
  });
  it("leaves cancelled visits out", () => {
    expect(dayTotals([visit(MON, 540, 600, { status: "Cancelled" })], []).label).toBeNull();
  });
  it("totals a week against the rostered hours", () => {
    const away: AwayDto[] = [
      { from: "2026-12-16", to: "2026-12-16", startMin: 12 * 60, endMin: null, label: "Annual" },
    ];
    const w = weekHours(
      [visit(MON, 540, 600), visit("2026-12-15", 540, 645, { travelMinutes: 20 })],
      [{ id: "m", start: iso(MON, 14 * 60), end: iso(MON, 15 * 60), kind: "Meeting", note: "" }],
      away,
      [],
      MON,
    );
    expect(w.visitMin).toBe(165);
    expect(w.meetingMin).toBe(60);
    expect(w.travelMin).toBe(20);
    expect(w.leaveMin).toBe(5 * 60);
    expect(w.capacityMin).toBe(40 * 60);
  });
  it("totals a month by kind and program", () => {
    const m = monthTotals([
      visit(MON, 540, 600),
      visit(MON, 600, 660, { kind: "assessment", program: "Private" }),
    ]);
    expect(m).toMatchObject({
      total: 2,
      byKind: { session: 1, assessment: 1 },
      byProgram: { NDIS: 1, Private: 1 },
    });
  });
});

describe("closed days", () => {
  it("lists weekday holidays and leave", () => {
    const away: AwayDto[] = [
      { from: "2026-12-23", to: "2026-12-24", startMin: null, endMin: null, label: "Annual" },
    ];
    const days = closedDays(
      "2026-12-21",
      "2026-12-28",
      [
        { day: "2026-12-25", name: "Christmas Day" },
        { day: "2026-12-28", name: "Boxing Day holiday" },
      ],
      away,
    );
    expect(days.map((d) => [d.day, d.label])).toEqual([
      ["2026-12-23", "Your leave"],
      ["2026-12-24", "Your leave"],
      ["2026-12-25", "Christmas Day"],
      ["2026-12-28", "Boxing Day holiday"],
    ]);
  });
  it("labels part-day leave", () => {
    expect(
      awayLabel(MON, [{ from: MON, to: MON, startMin: 12 * 60, endMin: null, label: "x" }]),
    ).toBe("Leave from 12 pm");
    expect(awayLabel(MON, [{ from: MON, to: MON, startMin: null, endMin: null, label: "x" }])).toBe(
      "On leave",
    );
    expect(awayLabel("2026-12-15", [])).toBeNull();
  });
});

describe("the schedule carries no money", () => {
  it("finds a finance key wherever it hides", () => {
    expect(financeKeys({ a: [{ b: { invoiceId: 1 } }] })).toEqual([".a[0].b.invoiceId"]);
    expect(financeKeys({ events: [{ ref: "x", patient: "y", travelMinutes: 4 }] })).toEqual([]);
  });

  it("finds none in a full schedule response", () => {
    const event = {
      ...visit(MON, 540, 600),
      reminders: [],
      flags: [{ kind: "funding", label: "Funding not reviewed" }],
      history: [{ at: "x", label: "y", by: "z" }],
      changeRequests: [{ at: "x", note: "y", resolved: false }],
      noShow: { attempts: "x", concern: false },
      booking: {
        reason: "x",
        visitPurpose: null,
        setting: null,
        intakePending: [],
        referral: null,
        held: false,
        consent: null,
        needs: [],
        previous: null,
      },
      site: { location: "Home", address: "x", accessNotes: "", siteName: "", permission: true },
      readiness: [{ id: "ready", label: "Ready" }],
      movedFrom: { day: MON, holiday: null },
    };
    const dto = {
      from: MON,
      to: MON,
      events: [event],
      blocks: [{ id: "b", start: "x", end: "y", kind: "Notes", note: "" }],
      away: [{ from: MON, to: MON, startMin: null, endMin: null, label: "Annual leave" }],
      holidays: [{ day: MON, name: "x" }],
      hours: [{ weekday: 1, start: 540, end: 1020 }],
      requests: [
        {
          appointmentId: "a",
          index: 0,
          patient: "p",
          by: "Patient",
          kind: "time",
          from: { start: "x", end: "y", setting: "Home" },
          to: { start: "x", end: "y", setting: null },
          reason: "r",
          fit: "free",
          clashWith: null,
          at: "x",
        },
      ],
      pending: 0,
    };
    expect(financeKeys(dto)).toEqual([]);
  });
});
