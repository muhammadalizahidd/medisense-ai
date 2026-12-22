import { requiredChecks } from "./people";
import {
  addBusinessDays,
  dayFromIso,
  dayShort,
  flowDay,
  isWorkday,
  must,
  weekday,
  workdayAt,
} from "./time";
import {
  CLINICAL_LEAD,
  ME,
  SERVICE_NAME,
  type CheckKind,
  type Closure,
  type DayHours,
  type Discipline,
  type HoursRequest,
  type LeaveRequest,
  type Program,
  type StaffCheck,
  type Task,
  type Therapist,
  type Visit,
} from "./types";

/*
 * The team, their checks, leave and changes of hours, written for Tuesday 22 December 2026. Leave
 * and visits move to the workflow's today by business days, like the rest of the example data;
 * expiry and review dates keep their distance in calendar days, so "52 days ago" stays true.
 * Names, therapies, regions and working days match the live portal.
 */

const DAY = 86_400_000;
const WRITTEN = Date.UTC(2026, 11, 22);
const sameDay = () => flowDay() === "2026-12-22";
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** A date that keeps its distance in calendar days (expiries, reviews, start dates). */
const cal = (iso: string) => Math.round((utc(iso) - WRITTEN) / DAY);

/** A working date that keeps its distance in business days (leave, visits). */
export function work(iso: string) {
  const target = utc(iso);
  if (sameDay()) return Math.round((target - WRITTEN) / DAY);
  let n = 0;
  if (target >= WRITTEN)
    for (let x = WRITTEN + DAY; x <= target; x += DAY) n += workdayAt(x) ? 1 : 0;
  else for (let x = target; x < WRITTEN; x += DAY) n -= workdayAt(x) ? 1 : 0;
  return addBusinessDays(0, n);
}

const hours = (days: number[], end: Partial<Record<number, number>> = {}): DayHours[] =>
  days.map((wd) => ({ wd, start: 9 * 60, end: end[wd] ?? 17 * 60 }));
const ALL = [1, 2, 3, 4, 5];

const SCREENING = [
  "4-HT7Q2KD",
  "4-JR2M7PX",
  "4-KC8N3TV",
  "4-MD5R9WB",
  "4-PF2S6XG",
  "4-QG7T4YH",
  "4-RH3V8ZJ",
];

type Seed = {
  id: string;
  name: string;
  discipline: Discipline;
  area: "North" | "South";
  base: string;
  staff: string;
  days?: number[];
  load: [number, number];
  services?: string[];
  off?: string[];
  strengths?: string[];
  covers?: string[];
  children?: boolean;
  level?: Therapist["level"];
  start?: string;
  /** Expiry dates that matter to a screen; the rest are spread over the coming years. */
  expiry?: Partial<Record<CheckKind, string>>;
  extra?: Partial<Therapist>;
};

const SEEDS: Seed[] = [
  {
    id: "sarah-thompson",
    name: "Sarah Thompson",
    discipline: "OT",
    area: "North",
    base: "Aspley",
    staff: "0019",
    load: [24, 26],
    services: ["Functional Capacity Assessment"],
    off: ["SDA Housing Assessment", "Assistive Technology Assessment"],
    covers: ["Bracken Ridge", "Chermside West", "Wooloowin", "Stafford", "Geebung", "Zillmere"],
    strengths: ["Paediatrics", "Autism", "Daily living", "Falls and balance", "Home modifications"],
    start: "2023-02-06",
    expiry: {
      ahpra: "2027-11-30",
      "blue-card": "2028-08-18",
      ndis: "2030-05-03",
      insurance: "2027-06-30",
      car: "2027-02-14",
      "first-aid": "2027-06-12",
    },
  },
  {
    id: "jessica-nguyen",
    name: "Jessica Nguyen",
    discipline: "OT",
    area: "North",
    base: "Sandgate",
    staff: "0009",
    load: [18, 26],
    services: ["Functional Capacity Assessment"],
    covers: ["Bracken Ridge", "Deagon", "Brighton"],
    strengths: ["Paediatrics"],
  },
  {
    id: "emma-clarke",
    name: "Emma Clarke",
    discipline: "OT",
    area: "North",
    base: "Mitchelton",
    staff: "0005",
    load: [11, 24],
    services: [
      "Functional Capacity Assessment",
      "SIL Assessment",
      "SDA Housing Assessment",
      "Assistive Technology Assessment",
    ],
    covers: ["Everton Park", "Stafford"],
    strengths: ["Paediatrics", "Housing"],
    level: "Senior",
    expiry: { "first-aid": "2027-04-20" },
  },
  {
    id: "hannah-wright",
    name: "Hannah Wright",
    discipline: "OT",
    area: "North",
    base: "Nundah",
    staff: "0007",
    days: [1, 2, 4, 5],
    load: [14, 22],
    strengths: ["Hand therapy"],
  },
  {
    id: "grace-liu",
    name: "Grace Liu",
    discipline: "OT",
    area: "North",
    base: "Kedron",
    staff: "0006",
    days: [1, 2, 5],
    load: [12, 16],
    strengths: ["Early Childhood"],
  },
  {
    id: "ethan-walsh",
    name: "Ethan Walsh",
    discipline: "OT",
    area: "North",
    base: "Everton Park",
    staff: "0015",
    load: [16, 22],
    strengths: ["Driving"],
  },
  {
    id: "olivia-carter",
    name: "Olivia Carter",
    discipline: "OT",
    area: "North",
    base: "Chermside",
    staff: "0022",
    load: [14, 20],
    covers: ["Bracken Ridge", "Kedron", "Aspley"],
    strengths: ["Paediatrics"],
  },
  {
    id: "jordan-lee",
    name: "Jordan Lee",
    discipline: "OT",
    area: "North",
    base: "Stafford",
    staff: "0023",
    load: [11, 18],
    strengths: ["Mental health"],
  },
  {
    id: "noah-bennett",
    name: "Noah Bennett",
    discipline: "OT",
    area: "North",
    base: "Strathpine",
    staff: "0025",
    load: [8, 18],
    level: "Graduate",
    strengths: ["Daily living"],
  },
  {
    id: "arslan-zafar",
    name: "Arslan Zafar",
    discipline: "OT",
    area: "North",
    base: "Kelvin Grove",
    staff: "0024",
    load: [2, 20],
    start: "2026-11-02",
    expiry: { ndis: "2026-11-10" },
    extra: { status: "pending" },
  },
  {
    id: "muhammad-ali-zahid",
    name: "Muhammad Ali Zahid",
    discipline: "OT",
    area: "North",
    base: "Chermside",
    staff: "0027",
    load: [7, 20],
    start: "2026-12-07",
    extra: { status: "pending" },
  },
  {
    id: "daniel-okafor",
    name: "Daniel Okafor",
    discipline: "OT",
    area: "South",
    base: "Coorparoo",
    staff: "0004",
    load: [6, 25],
    services: ["Home Modification Assessment"],
    covers: ["Yeronga", "Holland Park", "Annerley"],
    strengths: ["Home modifications", "Aged Care"],
    children: false,
    expiry: { "first-aid": "2027-03-29" },
  },
  {
    id: "ben-holloway",
    name: "Ben Holloway",
    discipline: "OT",
    area: "South",
    base: "Carindale",
    staff: "0002",
    days: [1, 4, 5],
    load: [5, 9],
    services: ["Functional Capacity Assessment"],
    strengths: ["Aged Care"],
    children: false,
    expiry: { ahpra: "2026-10-31" },
  },
  {
    id: "liam-patel",
    name: "Liam Patel",
    discipline: "Speech",
    area: "North",
    base: "Stafford",
    staff: "0010",
    days: [1, 4, 5],
    load: [16, 16],
    services: ["Speech/Language Assessment", "Swallowing Assessment"],
    covers: ["Geebung", "Zillmere", "Aspley"],
    strengths: ["Early Childhood", "AAC"],
  },
  {
    id: "marcus-bell",
    name: "Marcus Bell",
    discipline: "Speech",
    area: "South",
    base: "Woolloongabba",
    staff: "0012",
    load: [6, 24],
    services: ["Swallowing Assessment", "Speech/Language Assessment"],
    strengths: ["Stuttering"],
    expiry: { insurance: "2027-06-30" },
  },
  {
    id: "priya-raman",
    name: "Priya Raman",
    discipline: "Speech",
    area: "South",
    base: "Carindale",
    staff: "0017",
    days: [2, 3, 4],
    load: [9, 14],
    services: ["Swallowing Assessment", "Speech/Language Assessment"],
    strengths: ["Aged Care"],
  },
  {
    id: "tom-fitzgerald",
    name: "Tom Fitzgerald",
    discipline: "Speech",
    area: "South",
    base: "Sunnybank",
    staff: "0020",
    days: [1, 2, 5],
    load: [10, 16],
    strengths: ["NDIS"],
  },
  {
    id: "aisha-karim",
    name: "Aisha Karim",
    discipline: "Speech",
    area: "South",
    base: "Annerley",
    staff: "0001",
    days: [1, 2],
    load: [5, 8],
    services: ["Speech/Language Assessment"],
    strengths: ["Early Childhood"],
  },
  {
    id: "olivia-reyes",
    name: "Olivia Reyes",
    discipline: "Physio",
    area: "North",
    base: "Nundah",
    staff: "0016",
    load: [17, 22],
    strengths: ["Falls and balance"],
  },
  {
    id: "jacob-morris",
    name: "Jacob Morris",
    discipline: "Physio",
    area: "South",
    base: "Mount Gravatt",
    staff: "0008",
    days: [1, 2, 3, 5],
    load: [13, 18],
    strengths: ["Sports injuries"],
  },
  {
    id: "chloe-adams",
    name: "Chloe Adams",
    discipline: "Exercise Phys",
    area: "North",
    base: "Clayfield",
    staff: "0003",
    load: [15, 22],
    strengths: ["Heart health"],
  },
  {
    id: "nadia-hassan",
    name: "Nadia Hassan",
    discipline: "Psychology",
    area: "South",
    base: "West End",
    staff: "0014",
    days: [1, 3, 4, 5],
    load: [16, 18],
    strengths: ["Anxiety"],
  },
  {
    id: "ryan-cole",
    name: "Ryan Cole",
    discipline: "Trauma Therapy",
    area: "North",
    base: "Lutwyche",
    staff: "0018",
    days: [2, 3, 4],
    load: [11, 16],
    strengths: ["Trauma"],
  },
  {
    id: "mei-tanaka",
    name: "Mei Tanaka",
    discipline: "Dietetics",
    area: "South",
    base: "Holland Park",
    staff: "0013",
    days: [1, 2, 5],
    load: [10, 14],
    strengths: ["Diabetes"],
  },
  {
    id: "sam-oconnor",
    name: "Sam O'Connor",
    discipline: "Podiatry",
    area: "North",
    base: "Kedron",
    staff: "0021",
    days: [3, 4, 5],
    load: [3, 12],
    strengths: ["Diabetes foot care"],
    expiry: { insurance: "2026-11-30" },
  },
  {
    id: "lucy-grant",
    name: "Lucy Grant",
    discipline: "Nursing",
    area: "South",
    base: "Stones Corner",
    staff: "0011",
    days: [1, 2, 3, 4],
    load: [14, 21],
    strengths: ["Wound care"],
    children: false,
  },
];

/** What each check's row says, from the therapist's own details. */
function checkDetail(kind: CheckKind, s: Seed, n: number) {
  const code = { OT: "OCC", Physio: "PHY", Psychology: "PSY", Nursing: "NMW", Podiatry: "POD" }[
    s.discipline as string
  ];
  switch (kind) {
    case "ahpra":
      return `${SERVICE_NAME[s.discipline].replace(/ ([A-Z])/, (x) => x.toLowerCase())} · ${code ?? "MEM"}${String(1800 + n * 73).padStart(7, "0")}`;
    case "blue-card":
      return `Working with children · ${1084423 + n * 317}/2`;
    case "ndis":
      return `${SCREENING[n % SCREENING.length]} · Queensland`;
    case "insurance":
      return `Guild Insurance · PI-${552019 + n * 1931}`;
    case "car":
      return `Licence 0${95 + n} ${331 + n * 7} 872 · ${n % 2 ? "Suncorp" : "RACQ"} policy`;
    case "first-aid":
      return "HLTAID011 · CPR renewed yearly";
    case "manual":
      return "Medisense training · not needed for bookings";
  }
}

const SPREAD: Record<CheckKind, string[]> = {
  ahpra: ["2027-11-30"],
  insurance: ["2027-06-30", "2027-08-31", "2027-10-15"],
  "blue-card": ["2028-05-09", "2028-08-18", "2029-02-21"],
  ndis: ["2030-05-03", "2030-09-17", "2031-03-12"],
  car: ["2027-05-22", "2027-07-19", "2027-09-08", "2027-11-02"],
  "first-aid": ["2027-05-14", "2027-06-12", "2027-08-27", "2027-10-05"],
  manual: ["2027-04-30", "2027-05-31"],
};

function build(s: Seed, n: number): Therapist {
  const [caseload, limit] = s.load;
  const children = s.children ?? true;
  const area = `Brisbane ${s.area}`;
  const settings: Therapist["settings"] = [
    { place: "Home", ok: true, rule: `${area} suburbs · up to 25 min drive` },
    {
      place: "School",
      ok: children,
      rule: children ? "School terms only · Tue and Thu preferred" : "Doesn't see children",
    },
    { place: "Community", ok: true, rule: `${area} · parks, pools, shops` },
    { place: "Telehealth", ok: true, rule: "Anywhere in Queensland" },
  ];
  const programs: Program[] = [
    "NDIS",
    "DVA",
    "Aged Care",
    ...(children ? (["Early Childhood"] as const) : []),
    "Private",
    ...(s.id === "sarah-thompson" ? [] : (["Workers Comp"] as const)),
  ];
  const kinds: CheckKind[] = [...requiredChecks({ children, programs, settings }), "manual"];
  const checks: StaffCheck[] = kinds.map((kind, i) => ({
    kind,
    detail: checkDetail(kind, s, n),
    expiryD: cal(s.expiry?.[kind] ?? must(SPREAD[kind][(n + i) % SPREAD[kind].length], "expiry")),
    state: "verified",
    checkedBy: CLINICAL_LEAD,
    checkedD: cal("2026-12-02"),
    file: { name: `${kind}.pdf`, size: `${180 + ((n * 37 + i * 61) % 400)} KB` },
  }));
  const annual = 12 - (n % 5);
  return {
    id: s.id,
    name: s.name,
    initials: s.name
      .split(" ")
      .map((x) => x[0])
      .join("")
      .slice(0, 2),
    discipline: s.discipline,
    base: s.base,
    area: s.area,
    children,
    programs,
    covers: s.covers ?? [],
    strengths: s.strengths ?? [],
    staffId: `STF-${s.staff}`,
    email: `${s.name.toLowerCase().replace(/'/g, "").replace(/\s+/g, ".")}@medisense.com.au`,
    phone: `0412 558 ${String(100 + n * 31).slice(-3)}`,
    level: s.level ?? "Clinician",
    employment: "Employee",
    startD: cal(s.start ?? `${2019 + (n % 6)}-0${1 + (n % 9)}-1${n % 9}`),
    supervisor: CLINICAL_LEAD,
    status: "active",
    week: hours(s.days ?? ALL, s.id === "sarah-thompson" ? { 5: 15 * 60 } : {}),
    weekChanges: [],
    maxDrive: 25,
    maxVisits: 6,
    sessionMin: 60,
    reviewMin: 90,
    settings,
    services: [
      { name: SERVICE_NAME[s.discipline], ok: true },
      ...(s.services ?? []).map((name) => ({ name, ok: true })),
      ...(s.off ?? []).map((name) => ({ name, ok: false })),
    ],
    caseload,
    limit,
    room: limit - caseload,
    mix: [],
    checks,
    leave: {
      annual: { left: annual, of: 20 },
      personal: { left: 10 - (n % 4), of: 10 },
      training: n % 3,
    },
    history: [
      {
        text: `Checks verified by ${CLINICAL_LEAD}`,
        sub: "Current until each expiry",
        d: cal("2026-12-02"),
      },
    ],
    ...s.extra,
  };
}

/** The organisation's 293 patients by program; each therapist's mix adds up to their caseload. */
const PROGRAM_TOTALS: [Program, number][] = [
  ["NDIS", 112],
  ["Aged Care", 68],
  ["Early Childhood", 41],
  ["DVA", 24],
  ["Workers Comp", 21],
  ["Private", 27],
];
const SARAH_MIX: [Program, number][] = [
  ["NDIS", 11],
  ["Aged Care", 5],
  ["DVA", 3],
  ["Early Childhood", 3],
  ["Private", 2],
];

function shareMix(team: Therapist[]) {
  const left = new Map(PROGRAM_TOTALS);
  const add = (t: Therapist, program: Program, n: number) => {
    left.set(program, (left.get(program) ?? 0) - n);
    const row = t.mix.find((m) => m.program === program);
    if (row) row.n += n;
    else t.mix.push({ program, n });
  };
  const sarah = must(team[0], "Sarah");
  for (const [program, n] of SARAH_MIX) add(sarah, program, n);
  const others = team.slice(1).sort((a, b) => Number(a.children) - Number(b.children));
  for (const t of others)
    for (let i = 0; i < t.caseload; i += 1) {
      const pick = PROGRAM_TOTALS.filter(([p]) => t.programs.includes(p) && (left.get(p) ?? 0) > 0)
        .map(([p, total]) => ({ p, share: (left.get(p) ?? 0) / total }))
        .sort((a, b) => b.share - a.share)[0];
      if (pick) add(t, pick.p, 1);
    }
  for (const t of others) t.mix.sort((a, b) => b.n - a.n);
}

const file = (name: string, size: string) => ({ name, size });

function team(): Therapist[] {
  const list = SEEDS.map(build);
  shareMix(list);
  const of = (id: string) =>
    must(
      list.find((t) => t.id === id),
      id,
    );
  const set = (id: string, kind: CheckKind, patch: Partial<StaffCheck>) => {
    const c = of(id).checks.find((x) => x.kind === kind);
    if (c) Object.assign(c, patch);
  };

  const sarah = of("sarah-thompson");
  sarah.leave = {
    annual: { left: 12, of: 20 },
    personal: { left: 8, of: 10 },
    training: 2,
  };
  set("sarah-thompson", "ahpra", { detail: "Occupational therapy · OCC0001873" });
  set("sarah-thompson", "ndis", { detail: "4-HT7Q2KD · Queensland" });
  set("sarah-thompson", "insurance", { detail: "Guild Insurance · PI-552019" });
  set("sarah-thompson", "car", {
    detail: "Licence 095 331 872 · RACQ policy",
    remindedD: cal("2026-12-17"),
  });
  set("sarah-thompson", "first-aid", { checkedD: cal("2026-06-15") });
  set("sarah-thompson", "manual", { expiryD: cal("2027-03-31"), checkedD: cal("2026-04-01") });
  sarah.history = [
    {
      text: "Reminder: car insurance expires in 60 days",
      sub: "Sent to you and admin",
      d: cal("2026-12-17"),
    },
    {
      text: `4 checks verified by ${CLINICAL_LEAD}`,
      sub: "Current until each expiry",
      d: cal("2026-12-02"),
    },
    { text: "New Blue Card uploaded", sub: "Sent for review", d: cal("2026-11-30") },
  ];

  const ali = of("muhammad-ali-zahid");
  const sent = cal("2026-12-18");
  ali.services = ali.services.map((x) => ({ ...x, ok: false }));
  ali.checks = ali.checks.filter((c) => c.kind !== "manual");
  set(ali.id, "ahpra", {
    detail: "OCC0002714 · Occupational therapy",
    expiryD: cal("2027-11-30"),
    state: "review",
    sentD: sent,
    checkedBy: undefined,
    checkedD: undefined,
    tick: "Checked on the public register",
    file: file("ahpra-certificate.pdf", "318 KB"),
  });
  set(ali.id, "insurance", {
    detail: "Guild Insurance · PI-601884",
    expiryD: cal("2027-06-30"),
    state: "review",
    sentD: sent,
    checkedBy: undefined,
    checkedD: undefined,
    tick: "Policy matches name and dates",
    file: file("indemnity-policy.pdf", "264 KB"),
  });
  set(ali.id, "ndis", {
    detail: "4-JR2M7PX · Queensland",
    expiryD: cal("2031-08-14"),
    checkedD: cal("2026-12-11"),
  });
  set(ali.id, "first-aid", {
    detail: "HLTAID011",
    expiryD: cal("2027-12-02"),
    checkedD: cal("2026-12-11"),
  });
  set(ali.id, "car", {
    detail: "QLD licence · Suncorp policy",
    expiryD: cal("2027-09-09"),
    checkedD: cal("2026-12-11"),
  });
  set(ali.id, "blue-card", {
    detail: "Not uploaded",
    expiryD: null,
    state: "missing",
    file: undefined,
    checkedBy: undefined,
    checkedD: undefined,
  });
  ali.history = [
    { text: "2 documents sent", sub: "Waiting for the clinical lead", d: sent },
    { text: `3 checks verified by ${CLINICAL_LEAD}`, sub: "", d: cal("2026-12-11") },
  ];

  set("arslan-zafar", "ndis", {
    detail: "4-TK9W5BQ · Queensland",
    renewal: {
      detail: "4-TK9W5BQ · Queensland · renewed",
      expiryD: cal("2031-11-24"),
      file: file("ndis-screening-2031.pdf", "207 KB"),
      sentD: cal("2026-12-21"),
    },
  });
  const arslan = of("arslan-zafar");
  arslan.services = arslan.services.map((x) => ({ ...x, ok: false }));
  set("ben-holloway", "ahpra", { askedD: cal("2026-12-21"), remindedD: cal("2026-12-21") });
  set("sam-oconnor", "insurance", { remindedD: cal("2026-12-14") });
  return list;
}

const leaveOf = (
  l: Pick<LeaveRequest, "id" | "therapistId" | "type" | "fromD" | "toD" | "askedD"> &
    Partial<LeaveRequest>,
): LeaveRequest => ({
  part: "day",
  workDays: 0,
  hours: 0,
  via: "their profile",
  status: "pending",
  plans: {},
  ...l,
});

/** From the first to the last working day of a stretch, never the wrong way round. */
const span = (from: string, to: string) => {
  if (sameDay()) return { fromD: work(from), toD: work(to) };
  let start = utc(from);
  while (!workdayAt(start) && start < utc(to)) start += DAY;
  return { fromD: work(new Date(start).toISOString().slice(0, 10)), toD: work(to) };
};

function leave(): LeaveRequest[] {
  const jan = span("2027-01-11", "2027-01-13");
  return [
    leaveOf({
      id: "LV-11",
      therapistId: "sarah-thompson",
      type: "Annual leave",
      ...jan,
      askedD: 0,
      note: "Family trip to Sydney",
      away: `Sarah is away from ${dayShort(jan.fromD)} to ${dayShort(jan.toD)} and back on ${dayShort(addBusinessDays(jan.toD, 1))}. For anything urgent, please call Medisense on 07 3000 0000.`,
      plans: {
        "PV-1": { kind: "cover", therapistId: "emma-clarke" },
        "PV-2": { kind: "move", d: work("2027-01-14"), start: 14 * 60 },
        "PV-3": { kind: "move", d: work("2027-01-14"), start: 15 * 60 + 30 },
        "PV-4": { kind: "cover", therapistId: "jessica-nguyen", family: "to-ask" },
      },
    }),
    leaveOf({
      id: "LV-12",
      therapistId: "jordan-lee",
      type: "Annual leave",
      ...span("2027-01-04", "2027-01-08"),
      askedD: cal("2026-12-18"),
    }),
    leaveOf({
      id: "LV-1",
      therapistId: "aisha-karim",
      type: "Annual leave",
      ...span("2026-12-07", "2026-12-31"),
      askedD: cal("2026-11-30"),
    }),
    leaveOf({
      id: "LV-2",
      therapistId: "emma-clarke",
      type: "Annual leave",
      ...span("2026-12-14", "2026-12-18"),
      askedD: cal("2026-12-04"),
    }),
    leaveOf({
      id: "LV-3",
      therapistId: "lucy-grant",
      type: "Training",
      ...span("2026-12-09", "2026-12-10"),
      askedD: cal("2026-12-01"),
    }),
    leaveOf({
      id: "LV-4",
      therapistId: "daniel-okafor",
      type: "Annual leave",
      ...span("2026-12-01", "2026-12-02"),
      askedD: cal("2026-11-24"),
    }),
    leaveOf({
      id: "LV-5",
      therapistId: "marcus-bell",
      type: "Personal or carer's leave",
      ...span("2026-11-23", "2026-11-24"),
      askedD: cal("2026-11-22"),
    }),
    leaveOf({
      id: "LV-13",
      therapistId: "sarah-thompson",
      type: "Annual leave",
      ...span("2026-12-28", "2026-12-31"),
      askedD: cal("2026-12-02"),
      status: "approved",
      decidedBy: ME,
      decidedD: cal("2026-12-04"),
    }),
    leaveOf({
      id: "LV-14",
      therapistId: "emma-clarke",
      type: "Annual leave",
      ...span("2026-12-28", "2026-12-31"),
      askedD: cal("2026-11-16"),
      status: "approved",
      decidedBy: ME,
      decidedD: cal("2026-11-18"),
    }),
    leaveOf({
      id: "LV-15",
      therapistId: "sarah-thompson",
      type: "Training",
      ...span("2026-11-19", "2026-11-19"),
      askedD: cal("2026-11-02"),
      note: "Sensory processing course",
      status: "approved",
      decidedBy: ME,
      decidedD: cal("2026-11-03"),
    }),
    leaveOf({
      id: "LV-16",
      therapistId: "sarah-thompson",
      type: "Personal or carer's leave",
      ...span("2026-10-06", "2026-10-06"),
      askedD: cal("2026-10-06"),
      via: "added by admin on the day",
      status: "taken",
      decidedBy: ME,
      decidedD: cal("2026-10-06"),
    }),
    leaveOf({
      id: "LV-17",
      therapistId: "sarah-thompson",
      type: "Annual leave",
      ...span("2026-09-14", "2026-09-18"),
      askedD: cal("2026-09-04"),
      status: "declined",
      decidedBy: CLINICAL_LEAD,
      decidedD: cal("2026-09-07"),
      declineReason: "School holiday visits already full. Please pick other dates.",
    }),
  ];
}

function hoursRequests(): HoursRequest[] {
  const now = hours(ALL, { 5: 15 * 60 });
  return [
    {
      id: "HR-3",
      therapistId: "sarah-thompson",
      week: hours(ALL, { 5: 13 * 60 }),
      ongoing: true,
      fromD: cal("2027-01-18"),
      toD: null,
      reason: "Study on Friday afternoons for Term 1",
      summary: "Fridays finish at 1:00 pm",
      askedD: 0,
      status: "pending",
    },
    {
      id: "HR-2",
      therapistId: "sarah-thompson",
      week: now,
      ongoing: true,
      fromD: cal("2026-11-02"),
      toD: null,
      reason: "",
      summary: "Fridays finish at 3:00 pm",
      askedD: cal("2026-10-27"),
      status: "approved",
      decidedBy: ME,
    },
    {
      id: "HR-1",
      therapistId: "sarah-thompson",
      week: hours([1, 2, 4, 5]),
      ongoing: false,
      fromD: cal("2026-09-01"),
      toD: cal("2026-09-26"),
      reason: "",
      summary: "Wednesdays off",
      askedD: cal("2026-08-10"),
      status: "declined",
      decidedBy: CLINICAL_LEAD,
      declineReason: "No OT cover for Wednesday school visits in Term 3.",
    },
  ];
}

/* Closures sit on their real dates, like the public holidays. */
function closures(): Closure[] {
  return [
    {
      id: "CL-1",
      name: "Christmas Eve early close",
      fromD: dayFromIso("2026-12-24"),
      toD: dayFromIso("2026-12-24"),
      fromMin: 13 * 60,
      scope: { kind: "everyone" },
      message: "Medisense closes at 1:00 pm on Christmas Eve. We'll be in touch with a new time.",
      moved: 3,
      toldD: dayFromIso("2026-12-18"),
    },
    {
      id: "CL-2",
      name: "Speech team planning day",
      fromD: dayFromIso("2027-03-10"),
      toD: dayFromIso("2027-03-10"),
      scope: { kind: "team", discipline: "Speech", area: "South" },
      message: "The speech team is planning together today.",
      moved: 0,
    },
  ];
}

/* Visits the people screens talk about. Their days are already the workflow's own. */
type V = Omit<Visit, "ref" | "closedOff" | "status"> & { status?: Visit["status"] };
const at = (h: number, m = 0) => h * 60 + m;
const nextWeekday = (from: number, wd: number) => {
  let d = from;
  while (weekday(d) !== wd || !isWorkday(d)) d += 1;
  return d;
};

function visits(team: Therapist[]): V[] {
  const out: V[] = [];
  const sarah = "sarah-thompson";
  const mon = work("2027-01-11");
  const tue = work("2027-01-12");
  const wed = work("2027-01-13");
  out.push(
    {
      id: "PV-1",
      therapistId: sarah,
      d: mon,
      start: at(9, 30),
      length: 60,
      type: "Session",
      place: "Telehealth",
      patient: "Ava Lindqvist",
      patientId: "ava-lindqvist",
      program: "Aged Care",
    },
    {
      id: "PV-2",
      therapistId: sarah,
      d: mon,
      start: at(14),
      length: 60,
      type: "Session",
      place: "Home",
      suburb: "Aspley",
      patient: "Mason Fernando",
      patientId: "mason-fernando",
      program: "NDIS",
    },
    {
      id: "PV-3",
      therapistId: sarah,
      d: tue,
      start: at(15, 30),
      length: 60,
      type: "Assessment",
      place: "Home",
      suburb: "Bracken Ridge",
      patient: "Liam Carter",
      program: "NDIS",
      child: true,
      status: "offer",
      label: "New patient",
    },
    {
      id: "PV-4",
      therapistId: sarah,
      d: wed,
      start: at(10),
      length: 60,
      type: "Session",
      place: "Home",
      suburb: "Stafford",
      patient: "Isabella Kowalski",
      patientId: "isabella-kowalski",
      program: "NDIS",
    },
    {
      id: "PV-5",
      therapistId: sarah,
      d: wed,
      start: at(13, 30),
      length: 60,
      type: "Review",
      place: "Telehealth",
      patient: "Lachlan O'Brien",
      program: "Aged Care",
    },
  );
  const friday = nextWeekday(cal("2027-01-18"), 5);
  for (let i = 0; i < 4; i += 1) {
    const d = friday + i * 7;
    if (!isWorkday(d)) continue;
    out.push({
      id: `PV-S${i}`,
      therapistId: sarah,
      d,
      start: at(13, 30),
      length: 30,
      type: "Session",
      place: "Home",
      suburb: "Geebung",
      patient: "Stella Chen",
      program: "Aged Care",
      repeat: "every Fri",
    });
    if (i % 2 === 0)
      out.push({
        id: `PV-C${i}`,
        therapistId: sarah,
        d,
        start: at(14),
        length: 60,
        type: "Session",
        place: "Home",
        suburb: "Zillmere",
        patient: "Chloe Tran",
        program: "NDIS",
        repeat: "every 2nd Fri",
      });
  }

  // Booked before his registration was verified: 14 with adults, 3 with children.
  const adults: [string, Program, string][] = [
    ["Joan Whitby", "Aged Care", "Chermside"],
    ["Peter Lam", "NDIS", "Kedron"],
    ["Rita Moss", "Aged Care", "Stafford"],
    ["Daryl Hogan", "DVA", "Wavell Heights"],
    ["Nina Costa", "NDIS", "Nundah"],
  ];
  const kids: [string, Program, string][] = [
    ["Archie Nolan", "NDIS", "Aspley"],
    ["Poppy Greer", "Early Childhood", "Zillmere"],
  ];
  const days: number[] = [];
  for (let d = 1; days.length < 9; d += 1) if (isWorkday(d)) days.push(d);
  const early = closures().map((c) => c.fromD);
  const slots = days.flatMap((d) =>
    (early.includes(d) ? [at(9, 30)] : [at(9, 30), at(11, 30)]).map((start) => ({ d, start })),
  );
  slots.slice(0, 17).forEach((slot, i) => {
    const child = [4, 9, 14].includes(i);
    const pool = child ? kids : adults;
    const [patient, program, suburb] = must(pool[i % pool.length], "patient");
    out.push({
      id: `PV-Z${i}`,
      therapistId: "muhammad-ali-zahid",
      ...slot,
      length: 60,
      type: i < 5 ? "Assessment" : "Session",
      place: "Home",
      suburb,
      patient,
      program,
      child,
    });
  });
  out.push({
    id: "PV-A1",
    therapistId: "arslan-zafar",
    d: work("2026-12-29"),
    start: at(10),
    length: 60,
    type: "Session",
    place: "Home",
    suburb: "Kelvin Grove",
    patient: "Faran Zafar",
    program: "NDIS",
  });

  // Two visits still booked inside the leave nobody decided.
  const aisha = team.find((t) => t.id === "aisha-karim");
  let found = 0;
  for (let d = 0; aisha && found < 2 && d > -14; d -= 1) {
    if (!isWorkday(d) || !aisha.week.some((h) => h.wd === weekday(d))) continue;
    out.push({
      id: `PV-K${found}`,
      therapistId: aisha.id,
      d,
      start: at(14),
      length: 45,
      type: "Session",
      place: "Home",
      suburb: "Annerley",
      patient: found ? "Remy Doyle" : "Tess Lowry",
      program: "NDIS",
      status: "booked",
    });
    found += 1;
  }

  // Marcus's six patients, weekly to a few weeks past the end of January.
  const marcus: [string, Program, string, number, string, Visit["place"], string, boolean][] = [
    ["Ella Brooks", "NDIS", "2027-01-08", at(10), "Coorparoo", "Home", "", false],
    ["Theo Grant", "Early Childhood", "2027-01-11", at(9, 30), "Annerley", "Community", "", true],
    ["Ruby Wells", "Private", "2027-01-14", at(11), "", "Telehealth", "", false],
    [
      "Walter Lane",
      "Aged Care",
      "2027-01-13",
      at(10, 30),
      "Carindale",
      "Home",
      "Swallowing Assessment",
      false,
    ],
    ["Jack Moreno", "NDIS", "2027-01-12", at(13), "Sunnybank", "School", "", true],
    [
      "Isla Chen",
      "NDIS",
      "2027-01-21",
      at(14),
      "Holland Park",
      "Home",
      "Speech/Language Assessment",
      true,
    ],
  ];
  marcus.forEach(([patient, program, iso, start, suburb, place, service, child], p) => {
    const d0 = work(iso);
    for (let i = 0; i < 6; i += 1) {
      const d = d0 + i * 7;
      if (!isWorkday(d) || d > cal("2027-02-16")) continue;
      const assess = service !== "" && i === 0;
      out.push({
        id: `PV-M${p}${i}`,
        therapistId: "marcus-bell",
        d,
        start,
        length: 45,
        type: assess ? "Assessment" : "Session",
        place,
        suburb: suburb || undefined,
        patient,
        program,
        child,
        service: service || undefined,
        label: patient === "Isla Chen" && i === 0 ? "Assessment in progress" : undefined,
      });
    }
  });
  return out;
}

function tasks(): Task[] {
  const t = (id: string, title: string, owner: string, iso: string, source: string): Task => ({
    id,
    title,
    owner,
    dueD: work(iso),
    done: false,
    source,
  });
  return [
    t("PT-1", "Mason Fernando · NDIS progress report", "Sarah Thompson", "2027-01-12", "Report"),
    t("PT-2", "Ella Brooks · progress report", "Marcus Bell", "2027-01-22", "Report"),
    t("PT-3", "Ruby Wells · session note", "Marcus Bell", "2026-12-23", "Note"),
    t("PT-4", "Jack Moreno · session note", "Marcus Bell", "2026-12-23", "Note"),
    t("PT-5", "Call GP for Walter Lane", "Marcus Bell", "2027-01-15", "Task"),
  ];
}

export function peopleSeed() {
  const therapists = team();
  return {
    therapists,
    leave: leave(),
    hoursRequests: hoursRequests(),
    closures: closures(),
    openHours: hours(ALL),
    visits: visits(therapists),
    tasks: tasks(),
  };
}

/** Times the leave plans rely on, kept clear of other example visits. */
export const reserved = (): { id: string; d: number; start: number; end: number }[] => [
  { id: "emma-clarke", d: work("2027-01-11"), start: 9 * 60, end: 11 * 60 },
  { id: "jessica-nguyen", d: work("2027-01-13"), start: 9 * 60 + 30, end: 11 * 60 + 30 },
  { id: "sarah-thompson", d: work("2027-01-11"), start: 0, end: 1440 },
  { id: "sarah-thompson", d: work("2027-01-12"), start: 0, end: 1440 },
  { id: "sarah-thompson", d: work("2027-01-13"), start: 0, end: 1440 },
  { id: "sarah-thompson", d: work("2027-01-14"), start: 13 * 60, end: 1440 },
  { id: "sarah-thompson", d: work("2027-01-15"), start: 13 * 60, end: 1440 },
];
