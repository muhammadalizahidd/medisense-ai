import { kindOf, SETTINGS, settingOf, UNWELL_VIA, type Setting } from "./dashboard";
import { isCounted, therapistOf } from "./derive";
import { dayBlocks, hoursOn, offLabel, outsideHours, personBlock, regionOfSuburb } from "./people";
import { addBusinessDays, clock, dayShort, isWorkday, mondayOf, must, nowMin } from "./time";
import {
  ADMINS,
  PROGRAMS,
  type Discipline,
  type FlowState,
  type PastReferral,
  type Program,
  type Task,
  type Therapist,
  type Visit,
} from "./types";

/*
 * Shapes the example records so the Dashboard opens on the approved figures: today's visits, eight
 * weeks of history, the open tasks and 30 days of referrals. It works in real days, after the
 * workflow has been moved to today, and only adds, removes or relabels anonymous filler visits.
 * A visit any other record or screen depends on is never touched.
 */

const TODAY_VISITS = 63;
const LAST_WEEK_SAME_DAY = { visits: 61, sessions: 43 };
/** Visits and sessions for the last eight weeks, this week last. */
const WEEKS = [
  [235, 201],
  [243, 206],
  [247, 212],
  [248, 208],
  [253, 215],
  [261, 220],
  [252, 211],
  [234, 196],
] as const;
const COMING_WEEKS = [240, 246, 238, 231];
const KIND_TARGET = {
  Sessions: 44,
  "Initial assessments": 8,
  "Review assessments": 4,
  "Plan reviews": 4,
  "Case conferences": 2,
  Discharges: 1,
};
const SETTING_TARGET: Record<Setting, number> = {
  Home: 31,
  School: 11,
  Telehealth: 9,
  Community: 6,
  Daycare: 4,
  "Day program": 2,
};
const PROGRAM_TARGET: Record<Program, number> = {
  NDIS: 26,
  "Early Childhood": 8,
  "Aged Care": 14,
  DVA: 6,
  "Workers Comp": 5,
  Private: 4,
};
const THERAPY_TARGET: Partial<Record<Discipline, number>> = {
  OT: 28,
  Speech: 14,
  Physio: 9,
  Psychology: 8,
  Podiatry: 4,
};

/** People whose visits the leave and checks screens count one by one. */
const LEAVE_ALONE = new Set(["muhammad-ali-zahid", "arslan-zafar", "marcus-bell"]);
const MOST_A_DAY = 5;
const GAP = 15;

const FIRST =
  "Ellis,Mabel,Kit,Rosa,Arthur,Penny,Ned,Lola,Hugh,Ivy,Otis,June,Theo,Nora,Felix,Hazel,Archie,Clara,Hugo,Elsie".split(
    ",",
  );
const LAST =
  "Grant,Stone,Hayes,Bloom,Vale,Shore,Carver,Finch,Barrow,Lane,Reed,Marlow,Abbott,Winters,Palmer,Costa,Irwin,Lowe,Hart,Moss".split(
    ",",
  );
/** 400 different names before one repeats. */
const nameAt = (i: number) => `${must(FIRST[i % 20])} ${must(LAST[(i + Math.floor(i / 20)) % 20])}`;

function random(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

const isFiller = (v: Visit) =>
  !v.patientId &&
  !v.label &&
  !v.child &&
  !v.service &&
  !v.repeat &&
  !v.suburb &&
  !v.changeRequested &&
  (v.status === "booked" || v.status === "done") &&
  !LEAVE_ALONE.has(v.therapistId);

export function shapeDashboard(s: FlowState): FlowState {
  const rand = random(11);
  const named = new Set([
    ...s.changes.map((c) => c.patient),
    ...s.closeOff.map((c) => c.patient),
    ...s.missed.map((m) => m.patient),
    ...s.texts.map((x) => x.patient),
  ]);
  const free = (v: Visit) => isFiller(v) && !named.has(v.patient);
  let ref = Math.max(0, ...s.visits.map((v) => Number(v.ref.slice(4)) || 0));
  let people = 0;

  // Read by day thousands of times below, so the visits are kept by day while it works.
  const byDay = new Map<number, Visit[]>();
  for (const v of s.visits) byDay.set(v.d, [...(byDay.get(v.d) ?? []), v]);
  const dayOf = (d: number) => byDay.get(d) ?? [];
  const put = (v: Visit) => byDay.set(v.d, [...dayOf(v.d), v]);
  const drop = (v: Visit) =>
    byDay.set(
      v.d,
      dayOf(v.d).filter((x) => x !== v),
    );
  const counted = (d: number) => dayOf(d).filter(isCounted);
  const disciplineOf = (v: Visit) => therapistOf(s, v.therapistId)?.discipline ?? "OT";

  type Span = { start: number; end: number };
  const spans = new Map<string, { hours: Span; blocks: Span[] } | null>();
  function openOn(t: Therapist, d: number) {
    const key = `${t.id}/${d}`;
    const known = spans.get(key);
    if (known !== undefined) return known;
    const hours = hoursOn(t, d);
    const value = hours && !offLabel(s, t, d) ? { hours, blocks: dayBlocks(s, t, d) } : null;
    spans.set(key, value);
    return value;
  }

  /** A time on day `d` the therapist can take, after what they already have. */
  function slotFor(t: Therapist, d: number, length: number) {
    if (LEAVE_ALONE.has(t.id) || t.status !== "active") return null;
    const open = openOn(t, d);
    if (!open) return null;
    // Someone whose check has expired gets no new visits; what they did before stays.
    if (d >= 0 && personBlock(t, { child: false, place: "Telehealth", d })) return null;
    const day = dayOf(d).filter((v) => v.therapistId === t.id && v.status !== "cancelled");
    if (day.length >= MOST_A_DAY) return null;
    for (let start = 9 * 60; start + length <= 17 * 60; start += GAP) {
      const end = start + length;
      if (start < open.hours.start || end > open.hours.end) continue;
      if (open.blocks.some((b) => start < b.end && b.start < end)) continue;
      if (day.every((v) => start + length + GAP <= v.start || start >= v.start + v.length + GAP))
        return start;
    }
    return null;
  }

  function add(t: Therapist, d: number, start: number, length: number) {
    ref += 1;
    const past = d < 0 || (d === 0 && start + length <= nowMin());
    const v: Visit = {
      id: `v${ref}`,
      ref: `APT-${ref}`,
      patient: nameAt(people++),
      program: "NDIS",
      therapistId: t.id,
      d,
      start,
      length,
      type: "Session",
      place: "Home",
      status: past ? "done" : "booked",
      closedOff: past,
    };
    put(v);
    return v;
  }

  /** Adds or removes filler until day `d` has `target` visits, keeping the mix of therapies. */
  function fitDay(d: number, target: number) {
    const wanted = (x: Discipline) => ((THERAPY_TARGET[x] ?? 0) * target) / TODAY_VISITS;
    for (let guard = 0; guard < 400; guard += 1) {
      const list = counted(d);
      if (list.length === target) return;
      const have = new Map<Discipline, number>();
      const load = new Map<string, number>();
      for (const v of list) {
        const x = disciplineOf(v);
        have.set(x, (have.get(x) ?? 0) + 1);
        load.set(v.therapistId, (load.get(v.therapistId) ?? 0) + 1);
      }
      const over = (x: Discipline) => (have.get(x) ?? 0) - wanted(x);
      if (list.length > target) {
        const extra = list
          .filter(free)
          .sort(
            (a, b) =>
              over(disciplineOf(b)) - over(disciplineOf(a)) ||
              (load.get(b.therapistId) ?? 0) - (load.get(a.therapistId) ?? 0),
          )[0];
        if (!extra) return;
        drop(extra);
        continue;
      }
      const length = rand() > 0.35 ? 60 : 45;
      const next = s.therapists
        .flatMap((t) => {
          const start = slotFor(t, d, length);
          return start === null ? [] : [{ t, start, over: over(t.discipline) }];
        })
        .sort((a, b) => a.over - b.over || (load.get(a.t.id) ?? 0) - (load.get(b.t.id) ?? 0))[0];
      if (!next) return;
      add(next.t, d, next.start, length);
    }
  }

  const monday = mondayOf(0);
  const workdays = (from: number) => [0, 1, 2, 3, 4].map((i) => from + i).filter(isWorkday);
  /** Spreads a week's visits over its days, with some days already decided. */
  function fitWeek(from: number, target: number, set: Map<number, number>) {
    for (const [d, n] of set) fitDay(d, n);
    const rest = workdays(from).filter((d) => !set.has(d));
    let left = target - [...set.keys()].reduce((n, d) => n + counted(d).length, 0);
    if (rest.length === 0) return;
    rest.forEach((d, i) => {
      const share = Math.max(0, Math.round(left / (rest.length - i)));
      fitDay(d, share);
      left -= counted(d).length;
    });
    // A short day can't hold its share, so the full days take what it couldn't.
    for (let round = 0; left > 0 && round < 40; round += 1) {
      const d = must(rest[round % rest.length]);
      const had = counted(d).length;
      fitDay(d, had + 1);
      left -= counted(d).length - had;
    }
  }

  /* Someone told us they're unwell this morning; their afternoon still needs cover. */
  const sick =
    [therapistOf(s, "jessica-nguyen"), ...s.therapists.filter((t) => t.discipline === "OT")].find(
      (t): t is Therapist =>
        !!t &&
        t.id !== "sarah-thompson" &&
        !LEAVE_ALONE.has(t.id) &&
        t.status === "active" &&
        !offLabel(s, t),
    ) ?? null;
  if (sick) {
    const afternoon = () =>
      dayOf(0).filter((v) => v.therapistId === sick.id && v.status === "booked");
    for (const v of afternoon()
      .filter(free)
      .slice(0, Math.max(0, afternoon().length - 3)))
      drop(v);
    for (let start = 13 * 60; start < 17 * 60 && afternoon().length < 3; start += GAP) {
      const clash = dayOf(0).some(
        (v) =>
          v.therapistId === sick.id &&
          v.status !== "cancelled" &&
          start < v.start + v.length + GAP &&
          v.start < start + 45 + GAP,
      );
      if (!clash && !outsideHours(s, sick, 0, start, 45)) add(sick, 0, start, 45);
    }
    s.leave.push({
      id: "LV-UNWELL",
      therapistId: sick.id,
      type: "Personal or carer's leave",
      fromD: 0,
      toD: 0,
      part: "day",
      workDays: 1,
      hours: 8,
      askedD: 0,
      via: UNWELL_VIA,
      status: "approved",
      plans: {},
    });
  }

  for (const v of dayOf(0).filter(free)) {
    const t = therapistOf(s, v.therapistId);
    if (t && personBlock(t, { child: false, place: "Telehealth", d: 0 })) drop(v);
  }

  WEEKS.forEach(([visits], i) => {
    const from = monday - (7 - i) * 7;
    const set = new Map<number, number>();
    if (i === 7) set.set(0, TODAY_VISITS);
    if (i === 6 && isWorkday(-7)) set.set(-7, LAST_WEEK_SAME_DAY.visits);
    fitWeek(from, visits, set);
  });
  COMING_WEEKS.forEach((n, i) => fitWeek(monday + (i + 1) * 7, n, new Map()));

  /** Gives filler visits a kind until each kind reaches its target; what's left is a session. */
  function kinds(list: Visit[], target: Record<string, number>) {
    const left = { ...target };
    for (const v of list) if (!free(v)) left[kindOf(v)] = (left[kindOf(v)] ?? 0) - 1;
    const pool = Object.entries(left)
      .filter(([k]) => k !== "Sessions")
      .flatMap(([k, n]) => Array.from({ length: Math.max(0, n) }, () => k));
    const open = list.filter(free);
    const every = pool.length ? Math.max(1, Math.floor(open.length / pool.length)) : 1;
    open.forEach((v, i) => {
      const k = i % every === 0 ? pool.shift() : undefined;
      v.type =
        k === undefined
          ? "Session"
          : k === "Plan reviews"
            ? "Review"
            : k === "Case conferences"
              ? "Case conference"
              : k === "Discharges"
                ? "Discharge"
                : "Assessment";
      v.reassess = k === "Review assessments" ? true : undefined;
    });
  }

  /** Who pays and where it happens, filled so each reaches its target and the therapist may do it. */
  function funding(list: Visit[], share: number) {
    const programLeft = { ...PROGRAM_TARGET };
    const settingLeft = { ...SETTING_TARGET };
    for (const p of PROGRAMS) programLeft[p] = Math.round(programLeft[p] * share);
    for (const x of SETTINGS) settingLeft[x] = Math.round(settingLeft[x] * share);
    for (const v of list.filter((x) => !free(x))) {
      if (v.program) programLeft[v.program] -= 1;
      settingLeft[settingOf(v)] -= 1;
    }
    const allowed = (v: Visit, program: Program, setting: Setting) => {
      const t = therapistOf(s, v.therapistId);
      const place = setting === "Daycare" || setting === "Day program" ? "Community" : setting;
      return (
        !!t &&
        personBlock(t, { program, child: program === "Early Childhood", place, d: v.d }) === null
      );
    };
    const pairs: [Program, Setting][] = [
      ["Early Childhood", "Daycare"],
      ["Aged Care", "Day program"],
      ["NDIS", "School"],
      ["Early Childhood", "School"],
      ["DVA", "Home"],
      ["Workers Comp", "Community"],
      ["NDIS", "Community"],
      ["Private", "Telehealth"],
      ["NDIS", "Telehealth"],
      ["Aged Care", "Telehealth"],
      ["Aged Care", "Home"],
      ["Early Childhood", "Home"],
      ["Workers Comp", "Home"],
      ["NDIS", "Home"],
      ["Private", "Home"],
      ["DVA", "Telehealth"],
      ["DVA", "Community"],
      ["Aged Care", "Community"],
      ["Workers Comp", "Telehealth"],
      ["NDIS", "Daycare"],
      ["Private", "School"],
    ];
    const open = list.filter(free).sort(() => rand() - 0.5);
    const set = (v: Visit, program: Program, setting: Setting) => {
      v.program = program;
      v.place = setting === "Daycare" || setting === "Day program" ? "Community" : setting;
      v.venue = setting === "Daycare" || setting === "Day program" ? setting : undefined;
      programLeft[program] -= 1;
      settingLeft[setting] -= 1;
      open.splice(open.indexOf(v), 1);
    };
    for (const [program, setting] of pairs)
      while (programLeft[program] > 0 && settingLeft[setting] > 0) {
        const v = open.find((x) => allowed(x, program, setting));
        if (!v) break;
        set(v, program, setting);
      }
    // Whatever is left takes the biggest gaps, so the totals still add up.
    while (open.length) {
      const program = [...PROGRAMS].sort((a, b) => programLeft[b] - programLeft[a]);
      const setting = [...SETTINGS].sort((a, b) => settingLeft[b] - settingLeft[a]);
      const v = must(open[0]);
      const pick = program.flatMap((p) =>
        setting.filter((x) => allowed(v, p, x)).map((x): [Program, Setting] => [p, x]),
      )[0];
      set(v, pick?.[0] ?? must(program[0]), pick?.[1] ?? must(setting[0]));
    }
  }

  s.visits = [...byDay.values()].flat();

  kinds(counted(0), KIND_TARGET);
  funding(counted(0), 1);
  const spread = (total: number, sessions: number) => {
    const other = Math.max(0, total - sessions);
    const plan = Math.round(other * 0.21);
    const review = Math.round(other * 0.21);
    const talk = Math.round(other * 0.1);
    const end = Math.round(other * 0.06);
    return {
      Sessions: sessions,
      "Initial assessments": other - plan - review - talk - end,
      "Review assessments": review,
      "Plan reviews": plan,
      "Case conferences": talk,
      Discharges: end,
    };
  };
  [...WEEKS.map(([, n]) => n), ...COMING_WEEKS.map((n) => Math.round(n * 0.84))].forEach(
    (sessions, i) => {
      const from = monday - (7 - i) * 7;
      const all = workdays(from).flatMap((d) => counted(d));
      const same =
        i === 6 ? all.filter((v) => v.d === -7) : i === 7 ? all.filter((v) => v.d === 0) : [];
      if (i === 6 && same.length) kinds(same, spread(same.length, LAST_WEEK_SAME_DAY.sessions));
      const rest = all.filter((v) => !same.includes(v));
      const inSame = same.filter((v) => v.type === "Session").length;
      kinds(rest, spread(rest.length, sessions - inSame));
      for (const d of workdays(from)) {
        if (d === 0) continue;
        const day = counted(d);
        funding(day, day.length / TODAY_VISITS);
      }
    },
  );

  liamOffered(s);
  // These came in before the 30 days the Dashboard and the inbox count.
  for (const [id, receivedD] of [
    ["REF-0118", -36],
    ["REF-0124", -34],
    ["REF-0131", -33],
  ] as const) {
    const old = s.referrals.find((x) => x.id === id);
    if (old) old.receivedD = receivedD;
  }

  startToday(s, free, sick?.id);
  s.visits.sort((a, b) => a.d - b.d || a.start - b.start);
  s.pastReferrals = pastReferrals(s, rand);
  s.tasks = [
    ...s.tasks.map((t) => ({
      ...t,
      therapistId: t.therapistId ?? s.therapists.find((x) => x.name === t.owner)?.id,
    })),
    ...tasks(s),
  ];
  return s;
}

/** Liam's first visit is already on Sarah's calendar as an offer, so his referral says so too. */
function liamOffered(s: FlowState) {
  const r = s.referrals.find((x) => x.id === "REF-0142");
  const v = s.visits.find((x) => x.status === "offer" && x.patient === "Liam Carter");
  if (!r || !v) return;
  const sentMin = 11 * 60 + 40;
  const answerByD = addBusinessDays(0, 1);
  const patientId = "liam-carter";
  r.stage = "matched";
  r.patientId = patientId;
  r.acceptedD = 0;
  r.acceptedMin = 11 * 60 + 5;
  r.services = r.services.map((x) => ({ ...x, decision: "accept" as const }));
  r.offer = {
    therapistId: v.therapistId,
    times: [{ d: v.d, start: v.start }],
    chosen: 0,
    note: "",
    sentD: 0,
    sentMin,
    answerByD,
    answerByMin: sentMin,
    status: "waiting",
    visitId: v.id,
  };
  r.activity.push({ text: "Offer sent to Sarah Thompson", d: 0, min: sentMin });
  v.patientId = patientId;
  v.offerUntil = `${dayShort(answerByD)} ${clock(sentMin)}`;
  if (!s.patients.some((p) => p.id === patientId))
    s.patients.push({
      id: patientId,
      name: `${r.first} ${r.last}`,
      age: r.age,
      suburb: r.suburb,
      address: r.address,
      postcode: r.postcode,
      program: r.program,
      discipline: "OT",
      therapistId: null,
      contact: r.bookingContact,
      status: "offered",
      referralId: r.id,
      consentSigned: true,
      agreementSigned: false,
    });
}

/** Every visit due by now has started, except one the team needs to chase. */
function startToday(s: FlowState, free: (v: Visit) => boolean, sickId: string | undefined) {
  const today = s.visits.filter((v) => v.d === 0 && v.status === "booked");
  for (const v of today) if (v.start <= nowMin()) v.startedMin = v.start;
  const due = nowMin() - 35;
  const late = today.find((v) => {
    const t = therapistOf(s, v.therapistId);
    if (!t || !free(v) || v.therapistId === sickId || outsideHours(s, t, 0, due, v.length))
      return false;
    return s.visits.every(
      (x) =>
        x === v ||
        x.d !== 0 ||
        x.therapistId !== v.therapistId ||
        x.status === "cancelled" ||
        due >= x.start + x.length ||
        x.start >= due + v.length,
    );
  });
  if (!late) return;
  late.start = due;
  late.startedMin = undefined;
}

const RECEIVED = 41;
const MATCHED = 29;
const VISITED = 24;
const FIRST_THIS_WEEK = 5;

/** Referrals already accepted in the last 30 days; the open ones are in the inbox. */
function pastReferrals(s: FlowState, rand: () => number): PastReferral[] {
  const inWindow = s.referrals.filter((r) => r.receivedD >= -30);
  const live = inWindow.filter((r) => r.stage === "matched").length;
  const team = s.therapists.filter((t) => t.status === "active" && t.mix.length > 0);
  const monday = mondayOf(0);
  const waits = [8, 6, 9, 7, 10, 8, 5, 9, 8, 11, 7, 8];
  const make = (i: number, receivedD: number, firstVisitD?: number): PastReferral => {
    const t = must(team[(i * 7) % team.length]);
    const mix = must(t.mix[Math.floor(rand() * t.mix.length)]);
    return {
      id: `REF-${String(100 - i).padStart(4, "0")}`,
      patient: nameAt(200 + i),
      program: mix.program,
      discipline: t.discipline,
      area: t.area ?? regionOfSuburb(t.base),
      therapistId: t.id,
      receivedD,
      firstVisitD,
    };
  };
  const out: PastReferral[] = [];
  for (let i = 0; i < VISITED; i += 1) {
    const wait = must(waits[i % waits.length]);
    let first =
      i < FIRST_THIS_WEEK ? Math.min(0, monday + (i % 5)) : addBusinessDays(monday, -1 - (i % 8));
    if (i < FIRST_THIS_WEEK) while (!isWorkday(first) && first < 0) first += 1;
    out.push(make(i, Math.max(-30, addBusinessDays(first, -wait)), first));
  }
  for (let i = VISITED; i < MATCHED - live; i += 1)
    out.push(make(i, addBusinessDays(0, -3 - (i % 4))));
  const missing = RECEIVED - inWindow.length - out.length;
  // The inbox decides the rest. A shortfall is made up of referrals that are booked in.
  for (let i = 0; i < missing; i += 1) out.push(make(MATCHED + i, addBusinessDays(0, -4 - i)));
  return out;
}

const JOBS: [string, string][] = [
  ["Call the GP for a referral letter", "Records"],
  ["Chase the signed service agreement", "Referrals"],
  ["Confirm the plan manager's details", "Funding"],
  ["Book the next review visit", "Calendar"],
  ["Send the consent form again", "Referrals"],
  ["Confirm access notes with the family", "Calendar"],
  ["Order the assistive technology trial", "Records"],
  ["Check the school contact for next term", "Calendar"],
  ["Return the family's call", "Messages"],
];
const DUE = { overdue: 6, today: 12, later: 23 };

function tasks(s: FlowState): Task[] {
  const seen = new Set<string>();
  const patients = s.visits.filter((v) => {
    if (v.d < 0 || v.d > 8 || v.status !== "booked" || seen.has(v.patient)) return false;
    seen.add(v.patient);
    return true;
  });
  const open = s.tasks.filter((t) => !t.done).length;
  const total = DUE.overdue + DUE.today + DUE.later;
  return Array.from({ length: Math.max(0, total - open) }, (_, i): Task => {
    const [title, source] = must(JOBS[i % JOBS.length]);
    const v = patients[(i * 5) % Math.max(1, patients.length)];
    const dueD =
      i < DUE.overdue
        ? addBusinessDays(0, -1 - (i % 3))
        : i < DUE.overdue + DUE.today
          ? 0
          : addBusinessDays(0, 1 + (i % 4));
    return {
      id: `TK-${201 + i}`,
      title: `${title} · ${v?.patient ?? "office"}`,
      owner: i % 9 === 4 ? null : must(ADMINS[i % ADMINS.length]),
      dueD,
      done: false,
      source,
      patient: v?.patient,
      program: v?.program,
      therapistId: v?.therapistId,
    };
  });
}
