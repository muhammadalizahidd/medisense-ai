import {
  authoredAddBusinessDays,
  authoredWorkday,
  fromAuthored,
  fromAuthoredDeep,
} from "./authored";
import { shapeDashboard } from "./dashboard-seed";
import { countLeave, dayBlocks, hoursOn, outsideHours, personBlock } from "./people";
import { peopleSeed, reserved } from "./people-seed";
import { rollForward } from "./roll";
import { CLOSE_MIN, flowDay, holdClock, nowMin, SEED_MOMENT, weekday } from "./time";
import type {
  AuditEvent,
  ChangeRequest,
  Discipline,
  FlowState,
  Patient,
  Place,
  Program,
  Referral,
  Visit,
  VisitType,
} from "./types";

/*
 * The brief's example data, written for Thursday 17 December 2026 at 12:20 pm (day 0). Days are
 * counted from that Thursday and moved to the workflow's today by seedFlow (authored.ts). Totals the screens show are worked out from these records, never
 * typed in twice.
 */

export const FLOW_VERSION = 10;

const letGo = holdClock(SEED_MOMENT);
const held = reserved();

const PEOPLE = peopleSeed();
const THERAPISTS = PEOPLE.therapists;

const contact = (
  name: string,
  relation: string,
  phone: string,
  method: "text" | "call" | "email" = "text",
  best?: string,
) => ({ name, relation, phone, method, best });

const p = (
  id: string,
  name: string,
  age: number,
  program: Program,
  discipline: Discipline,
  therapistId: string | null,
  suburb: string,
  address: string,
  c: Patient["contact"],
  extra: Partial<Patient> = {},
): Patient => ({
  id,
  name,
  age,
  program,
  discipline,
  therapistId,
  suburb,
  address,
  postcode: "4000",
  contact: c,
  status: "active",
  consentSigned: true,
  agreementSigned: true,
  ...extra,
});

const PATIENTS: Patient[] = [
  p(
    "isla-douglas",
    "Isla Douglas",
    78,
    "DVA",
    "OT",
    "sarah-thompson",
    "Chermside West",
    "18 Hilltop Crescent, Chermside West 4032",
    contact("Isla Douglas", "self", "0412 555 318"),
    { access: "Side gate · small dog", dva: { used: 10, total: 12, endD: 48 }, postcode: "4032" },
  ),
  p(
    "harper-nguyen",
    "Harper Nguyen",
    7,
    "NDIS",
    "OT",
    "sarah-thompson",
    "Aspley",
    "4 Lumley St, Aspley 4034",
    contact("Linh Nguyen", "mother", "0412 555 207", "text", "after 3 pm"),
    { diagnosis: "Developmental coordination disorder", postcode: "4034" },
  ),
  p(
    "isabella-kowalski",
    "Isabella Kowalski",
    68,
    "NDIS",
    "OT",
    "sarah-thompson",
    "Geebung",
    "9 Ellison Rd, Geebung 4034",
    contact("Tomasz Kowalski", "husband", "0412 555 662", "call"),
  ),
  p(
    "muhammad-mateen",
    "Muhammad Mateen",
    84,
    "Aged Care",
    "OT",
    "sarah-thompson",
    "Zillmere",
    "31 Handford Rd, Zillmere 4034",
    contact("Saima Mateen", "daughter", "0412 555 870", "call"),
    { preferences: "Thu or Fri after 1 pm" },
  ),
  p(
    "lily-fletcher",
    "Lily Fletcher",
    5,
    "Early Childhood",
    "Speech",
    "liam-patel",
    "Stafford",
    "12 Webster Rd, Stafford 4053",
    contact("Rob Fletcher", "father", "0412 555 431", "email"),
  ),
  p(
    "ava-lindqvist",
    "Ava Lindqvist",
    88,
    "Aged Care",
    "OT",
    "sarah-thompson",
    "Aspley",
    "2 Gympie Rd, Aspley 4034",
    contact("Erik Lindqvist", "son", "0413 555 22"),
  ),
  p(
    "arslan-zafar",
    "Arslan Zafar",
    41,
    "Workers Comp",
    "OT",
    "sarah-thompson",
    "Kedron",
    "77 Kitchener Rd, Kedron 4031",
    contact("Arslan Zafar", "self", "0412 555 504", "call"),
    { preferences: "Mornings" },
  ),
  p(
    "mason-fernando",
    "Mason Fernando",
    10,
    "NDIS",
    "OT",
    "sarah-thompson",
    "Aspley",
    "50 Robinson Rd, Aspley 4034",
    contact("Ana Fernando", "mother", "0412 555 118"),
  ),
  p(
    "leah-park",
    "Leah Park",
    79,
    "Aged Care",
    "OT",
    "sarah-thompson",
    "Wooloowin",
    "14 Kedron Park Rd, Wooloowin 4030",
    contact("Leah Park", "self", "0412 555 290", "call"),
  ),
  p(
    "matilda-shaw",
    "Matilda Shaw",
    7,
    "NDIS",
    "OT",
    "jessica-nguyen",
    "Deagon",
    "7 Cremorne Rd, Deagon 4017",
    contact("Sophie Shaw", "mother", "0412 555 733"),
    { access: "Ring bell twice · dog inside", agreementSigned: false },
  ),
  p(
    "ivy-harris",
    "Ivy Harris",
    90,
    "Aged Care",
    "OT",
    "daniel-okafor",
    "Yeronga",
    "3 Park Rd, Yeronga 4104",
    contact("June Harris", "daughter", "0412 555 912", "call"),
    { status: "on-hold" },
  ),
  p(
    "charlotte-anderson",
    "Charlotte Anderson",
    72,
    "NDIS",
    "OT",
    "sarah-thompson",
    "Aspley",
    "8 Albany Creek Rd, Aspley 4034",
    contact("Charlotte Anderson", "self", "0412 555 841", "call"),
  ),
];

/** The first authored day from `d` that falls on a day the therapist works. */
function workingFrom(id: string, d: number) {
  const who = THERAPISTS.find((t) => t.id === id);
  let a = d;
  while (who && (!authoredWorkday(a) || dayBlocks(PEOPLE, who, fromAuthored(a)).length)) a += 1;
  return a;
}
/** Liam Patel works three days a week, so his school visit goes on the next one. */
const LILY = workingFrom("liam-patel", 1);

let ref = 1002400;
const visits: Visit[] = [];
const T: Record<string, VisitType> = {
  A: "Assessment",
  S: "Session",
  R: "Review",
  D: "Discharge",
  C: "Case conference",
};

function v(
  therapistId: string,
  d: number,
  patient: string,
  at: string,
  length: number,
  type: string,
  extra: Partial<Visit> = {},
) {
  const [h, m] = at.split(":").map(Number);
  const start = (h ?? 9) * 60 + (m ?? 0);
  // Nobody has a visit on a day they don't work, are away, or aren't cleared for.
  const who = THERAPISTS.find((t) => t.id === therapistId);
  const real = fromAuthored(d);
  const place = extra.place ?? "Home";
  if (
    !who ||
    dayBlocks(PEOPLE, who, real).some((b) => b.start < start + length && start < b.end) ||
    personBlock(who, { program: extra.program, child: false, place, d: real })
  )
    return;
  const past = d < 0 || (d === 0 && start + length <= nowMin());
  ref += 1;
  visits.push({
    id: `v${ref}`,
    ref: `APT-${ref}`,
    patient,
    therapistId,
    d,
    start,
    length,
    type: T[type] ?? "Session",
    place: "Home",
    status: past ? "done" : "booked",
    closedOff: past,
    ...extra,
  });
}

/* Today, North: the six therapists the filtered day view shows. */
v("sarah-thompson", 0, "Leah Park", "10:30", 90, "A", {
  patientId: "leah-park",
  program: "Aged Care",
  suburb: "Wooloowin",
  label: "Initial assessment · first visit",
  travel: { min: 18, km: 11 },
});
v("sarah-thompson", 0, "Noah Bennett", "14:00", 60, "C", {
  program: "NDIS",
  place: "School",
  suburb: "Chermside State School",
  label: "School team · meeting",
  travel: { min: 12, km: 6 },
});
v("liam-patel", 0, "Zoe Patel", "10:00", 45, "S", {
  program: "NDIS",
  suburb: "Stafford",
  closedOff: false,
});
v("liam-patel", 0, "Grace Okoye", "11:30", 45, "S", {
  program: "Private",
  place: "Telehealth",
  travel: { min: 16, km: 9 },
});
v("liam-patel", 0, "Ruby Nolan", "14:00", 45, "S", { program: "NDIS", suburb: "Geebung" });
v("liam-patel", 0, "Jasper Lee", "15:30", 45, "R", {
  program: "NDIS",
  suburb: "Aspley",
  travel: { min: 14, km: 8 },
});
v("jessica-nguyen", 0, "Oscar Hill", "9:00", 60, "S", {
  program: "NDIS",
  label: "Session 4 of 10",
  suburb: "Sandgate",
});
v("jessica-nguyen", 0, "Evie Okoye", "10:30", 60, "S", {
  program: "NDIS",
  label: "Session 2 of 8",
  travel: { min: 15, km: 9 },
});
v("jessica-nguyen", 0, "Kai Thompson", "13:00", 60, "S", {
  program: "NDIS",
  status: "cancelled",
  closedOff: true,
  movedTo: "Mon 21 Dec",
});
v("jessica-nguyen", 0, "Matilda Shaw", "15:30", 60, "A", {
  patientId: "matilda-shaw",
  program: "NDIS",
  suburb: "Deagon",
  label: "Assessment · first visit",
  confirmed: true,
  bookedBy: "Jo Marsh",
  bookedD: -2,
});
v("olivia-carter", 0, "Henry Lindsay", "10:00", 60, "S", {
  program: "NDIS",
  label: "Session 5 of 10",
});
v("olivia-carter", 0, "Amelia Harris", "11:30", 60, "S", {
  program: "Private",
  place: "Telehealth",
});
v("olivia-reyes", 0, "Sienna Taylor", "9:00", 60, "S", {
  program: "NDIS",
  label: "Session 3 of 8",
});
v("olivia-reyes", 0, "William Park", "10:30", 60, "S", {
  program: "Aged Care",
  travel: { min: 20, km: 12 },
});
v("olivia-reyes", 0, "Chloe Nguyen", "12:30", 60, "S", {
  program: "NDIS",
  label: "Session 1 of 6",
});
v("olivia-reyes", 0, "Lucas Ferreira", "14:00", 60, "R", {
  program: "Aged Care",
  travel: { min: 17, km: 10 },
});
v("daniel-okafor", 0, "Walter Reid", "10:00", 90, "A", {
  program: "Aged Care",
  label: "Home modification assessment",
});
v("daniel-okafor", 0, "Ethan Webb", "14:00", 60, "R", { program: "Aged Care" });
v("daniel-okafor", 0, "Stella Brooks", "15:30", 60, "D", {
  program: "Aged Care",
  travel: { min: 14, km: 8 },
});

/* Today, everyone else. */
const rest: [string, string, string, number, string][] = [
  ["emma-clarke", "Leo Walker", "9:00", 90, "S"],
  ["emma-clarke", "Isaac Grant", "10:30", 45, "R"],
  ["emma-clarke", "Nora Bell", "13:00", 45, "S"],
  ["ben-holloway", "Archie Fox", "9:30", 90, "S"],
  ["ben-holloway", "Hazel King", "11:15", 45, "A"],
  ["priya-raman", "Theo Grant", "9:00", 45, "S"],
  ["priya-raman", "Ivy Mason", "11:30", 90, "S"],
  ["priya-raman", "Felix Young", "14:00", 45, "S"],
  ["priya-raman", "Poppy Reed", "15:15", 90, "S"],
  ["hannah-wright", "Max Turner", "9:30", 60, "S"],
  ["hannah-wright", "Eva Simmons", "12:00", 60, "R"],
  ["tom-fitzgerald", "Owen Price", "9:00", 45, "S"],
  ["tom-fitzgerald", "Maya Collins", "10:30", 90, "R"],
  ["tom-fitzgerald", "Hugo Lane", "13:45", 90, "R"],
  ["tom-fitzgerald", "Clara Woods", "15:45", 60, "S"],
  ["marcus-bell", "Jack Moreno", "9:30", 90, "R"],
  ["marcus-bell", "Ella Brooks", "12:00", 60, "S"],
  ["aisha-karim", "Ruby Walsh", "9:30", 60, "R"],
  ["aisha-karim", "Sam King", "11:00", 90, "A"],
  ["aisha-karim", "Rose Hill", "13:30", 45, "R"],
  ["aisha-karim", "Leon Shaw", "15:00", 60, "D"],
  ["grace-liu", "Ada Price", "9:00", 45, "R"],
  ["grace-liu", "Toby Marsh", "11:00", 45, "S"],
  ["grace-liu", "Elsie West", "12:00", 90, "R"],
  ["grace-liu", "Jude Carr", "14:45", 60, "S"],
  ["ryan-cole", "Mila Hart", "9:00", 45, "D"],
  ["ryan-cole", "Rory Bell", "10:30", 60, "R"],
  ["ryan-cole", "Ava Dunn", "11:45", 60, "A"],
  ["mei-tanaka", "Noel Price", "9:00", 60, "D"],
  ["mei-tanaka", "Iris Lowe", "11:00", 60, "S"],
  ["mei-tanaka", "Zac Hall", "13:00", 60, "A"],
  ["mei-tanaka", "Ellie Ash", "14:30", 90, "S"],
  ["nadia-hassan", "Harry Brown", "9:00", 60, "S"],
  ["nadia-hassan", "Sofia Cruz", "10:30", 45, "D"],
  ["ethan-walsh", "Jacob Dean", "9:30", 60, "S"],
  ["ethan-walsh", "Willow Evans", "11:00", 90, "R"],
  ["ethan-walsh", "Ari Fox", "14:30", 60, "S"],
  ["chloe-adams", "Daisy Green", "9:00", 90, "A"],
  ["chloe-adams", "Levi Hunt", "11:30", 90, "A"],
  ["chloe-adams", "Quinn Irwin", "13:30", 90, "A"],
  ["chloe-adams", "Ruby James", "15:00", 60, "S"],
  ["sam-oconnor", "Mason Kerr", "9:00", 45, "R"],
  ["sam-oconnor", "Isla Lowe", "11:15", 45, "S"],
  ["sam-oconnor", "Eden Moss", "12:00", 60, "S"],
  ["sam-oconnor", "Caleb North", "14:00", 45, "S"],
  ["lucy-grant", "Bea Ward", "9:00", 60, "S"],
  ["lucy-grant", "Colin Shaw", "11:00", 60, "S"],
  ["lucy-grant", "Doris Lam", "14:00", 60, "R"],
  ["jordan-lee", "Edna Price", "9:30", 60, "S"],
  ["jordan-lee", "Frank Hall", "13:00", 60, "S"],
  ["jordan-lee", "Gwen Ross", "15:00", 45, "R"],
];
const programs: Program[] = ["NDIS", "Aged Care", "Private", "NDIS", "Early Childhood"];
rest.forEach(([tid, name, at, len, type], i) =>
  v(tid, 0, name, at, len, type, { program: programs[i % programs.length] }),
);

/* Sarah's first days back after the Christmas leave. */
v("sarah-thompson", 13, "Mason Fernando", "9:30", 60, "S", {
  patientId: "mason-fernando",
  program: "NDIS",
  suburb: "Aspley",
});
v("sarah-thompson", 14, "Ava Lindqvist", "10:00", 60, "S", {
  patientId: "ava-lindqvist",
  program: "Aged Care",
  place: "Telehealth",
});
v("sarah-thompson", 14, "Harper Nguyen", "16:00", 60, "S", {
  patientId: "harper-nguyen",
  program: "NDIS",
  suburb: "Aspley",
  label: "S6",
});
v("sarah-thompson", 18, "Leah Park", "10:30", 60, "S", {
  patientId: "leah-park",
  program: "Aged Care",
  suburb: "Wooloowin",
  label: "Session 1 of 6",
});
v("sarah-thompson", 18, "Charlotte Anderson", "13:00", 60, "R", {
  patientId: "charlotte-anderson",
  program: "NDIS",
  travel: { min: 20, km: 13 },
});
v("liam-patel", LILY, "Lily Fletcher", "9:00", 45, "S", {
  patientId: "lily-fletcher",
  program: "Early Childhood",
  place: "School",
  suburb: "Stafford State School",
});
v("sarah-thompson", 1, "Isabella Kowalski", "10:00", 60, "S", {
  patientId: "isabella-kowalski",
  program: "NDIS",
  suburb: "Geebung",
});
v("sarah-thompson", 1, "Muhammad Mateen", "13:30", 90, "A", {
  patientId: "muhammad-mateen",
  program: "Aged Care",
  status: "cancelled",
  closedOff: true,
});
v("daniel-okafor", 5, "Walter Reid", "10:00", 60, "S", { program: "Aged Care" });
v("sarah-thompson", 12, "Ava Lindqvist", "10:00", 60, "S", {
  patientId: "ava-lindqvist",
  program: "Aged Care",
  status: "held",
  heldFor: "Ava Lindqvist",
});
v("sarah-thompson", 12, "Ava Lindqvist", "14:00", 60, "S", {
  patientId: "ava-lindqvist",
  program: "Aged Care",
  status: "held",
  heldFor: "Ava Lindqvist",
});

/* Everyone else's working weeks, so Week and Month views are full. Deterministic. */
const fillerNames = [
  "Ellis Grant",
  "Mabel Stone",
  "Kit Hayes",
  "Rosa Bloom",
  "Arthur Vale",
  "Penny Shore",
  "Ned Carver",
  "Lola Finch",
  "Hugh Barrow",
  "Ivy Lane",
  "Otis Reed",
  "June Marlow",
];
let seed = 7;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const fixed = new Set(["sarah-thompson:13", "sarah-thompson:14", "sarah-thompson:18"]);
for (let d = -14; d <= 34; d += 1) {
  if (d === 0 || !authoredWorkday(d)) continue;
  const real = fromAuthored(d);
  for (const th of THERAPISTS) {
    if (fixed.has(`${th.id}:${d}`)) continue;
    // Marcus's visits are written by hand: every one belongs to a patient he hands over.
    if (th.id === "marcus-bell" && d > 0) continue;
    const hours = hoursOn(th, real);
    if (!hours) continue;
    // Filler never overlaps a visit written by hand for the same therapist and day.
    const taken = [
      ...visits
        .filter((x) => x.therapistId === th.id && x.d === d)
        .map((x) => ({ start: x.start, end: x.start + x.length })),
      ...PEOPLE.visits
        .filter((x) => x.therapistId === th.id && x.d === real)
        .map((x) => ({ start: x.start, end: x.start + x.length })),
      ...held.filter((x) => x.id === th.id && x.d === real),
    ];
    // Sarah's Friday afternoons hold only her two regular visits.
    const last = th.id === "sarah-thompson" && weekday(real) === 5 ? 13 * 60 : CLOSE_MIN;
    const free = (start: number, length: number) =>
      start + length <= last &&
      !outsideHours(PEOPLE, th, real, start, length) &&
      taken.every((x) => start + length <= x.start || start >= x.end);
    const count = 2 + Math.floor(rand() * 3);
    let at = hours.start + Math.floor(rand() * 3) * 30;
    for (let i = 0; i < count && at < 16 * 60; i += 1) {
      const len = [45, 60, 60, 90][Math.floor(rand() * 4)] ?? 60;
      const kind = ["S", "S", "S", "R", "A"][Math.floor(rand() * 5)] ?? "S";
      const name = fillerNames[Math.floor(rand() * fillerNames.length)] ?? "Ellis Grant";
      if (!free(at, len)) {
        at += len + 30;
        continue;
      }
      v(th.id, d, name, `${Math.floor(at / 60)}:${at % 60}`, len, kind, {
        program: programs[Math.floor(rand() * programs.length)],
        place: rand() > 0.85 ? "Telehealth" : "Home",
        travel: { min: 10 + Math.floor(rand() * 15), km: 4 + Math.floor(rand() * 12) },
      });
      at += len + 30 + Math.floor(rand() * 2) * 30;
    }
  }
}

const check = (label: string, ok: boolean | "pending" = true) => ({ label, ok });

const liamChecks = [
  check("Participant, date of birth, address"),
  check("No duplicate found"),
  check("NDIS plan current to 2 Mar 2027"),
  check("Plan manager details"),
  check("Signatory and booking contact"),
  check("Location and safety questions"),
  check("Clinical check (behaviours of concern)"),
  check("Consent signed by Rebecca"),
  check("OT and Speech funding confirmed"),
  check("At least one support"),
];

function referral(
  r: Omit<Referral, "activity" | "documents" | "bookingContact"> & Partial<Referral>,
) {
  return {
    activity: [],
    documents: [],
    bookingContact: contact(r.booksVisits.split(" · ")[0] ?? "", "contact", "0412 555 000"),
    ...r,
  } as Referral;
}

const REFERRALS: Referral[] = [
  referral({
    id: "REF-0142",
    first: "Liam",
    last: "Carter",
    age: 9,
    dob: "04/05/2017",
    suburb: "Bracken Ridge",
    address: "22 Barrett St, Bracken Ridge 4017",
    postcode: "4017",
    program: "NDIS",
    channel: "Email",
    cameBy: "Support coordinator · Dana Hill",
    referrer: {
      type: "Support coordinator",
      name: "Dana Hill",
      org: "Northside Support Co.",
      email: "dana.hill@northsidesc.com.au",
      phone: "0412 555 140",
    },
    receivedD: 0,
    receivedMin: 10 * 60 + 5,
    stage: "needs-review",
    owner: "Jo Marsh",
    checks: liamChecks,
    pills: [
      { label: "10 of 10 checks", tone: "healthy" },
      { label: "Clinical check done", tone: "healthy" },
    ],
    diagnosis: "Autism spectrum disorder, level 1",
    planLine: "431 234 567 · to 2 Mar 2027",
    planType: "Plan managed · Northern PM",
    services: [
      { discipline: "OT", freq: "Fortnightly", places: "Home and School", urgency: "Routine" },
      { discipline: "Speech", freq: "Fortnightly", places: "Home and School", urgency: "Routine" },
    ],
    visitsAt: "Home and School",
    signatory: "Rebecca Carter · mother",
    booksVisits: "Rebecca · text, after 3 pm",
    bookingContact: contact("Rebecca Carter", "mother", "0412 555 019", "text", "after 3 pm"),
    coordinator: contact("Dana Hill", "support coordinator", "0412 555 140", "email"),
    behaviours:
      "Can leave the room when overwhelmed. Settles with a quiet space and a visual timer.",
    risk: null,
    present: "Parent",
    clinicalCheck: {
      by: "Neil Hensley",
      min: 11 * 60 + 55,
      note: "OK for home and school visits. Parent present for first visits. Plan for leaving the room in the first session.",
    },
    goals: "Write his name and short sentences at school. Get dressed for school with less help.",
    comments: "School visits Tue or Thu only. Mum prefers texts after 3 pm.",
    activity: [
      { text: "Email from Dana Hill saved by Jo Marsh", d: 0, min: 10 * 60 + 5 },
      { text: "Consent link texted to Rebecca", d: 0, min: 10 * 60 + 6 },
      { text: "Rebecca signed consent", d: 0, min: 11 * 60 + 20 },
      { text: "Dana confirmed funding for OT and Speech · email saved", d: 0, min: 11 * 60 + 40 },
      { text: "Clinical check by Neil Hensley", d: 0, min: 11 * 60 + 55 },
      { text: "Moved to Needs review automatically", d: 0, min: 11 * 60 + 55 },
    ],
    documents: [
      { name: "Referral email", meta: "10:05 am", kind: "email" },
      { name: "NDIS plan.pdf", meta: "3 pages", kind: "file" },
      { name: "Consent signed.pdf", meta: "11:20 am", kind: "file" },
      { name: "Funding confirmation", meta: "11:40 am", kind: "email" },
    ],
  }),
  referral({
    id: "REF-0138",
    first: "Mia",
    last: "Russo",
    age: 42,
    dob: "12/03/1984",
    suburb: "Wavell Heights",
    address: "16 Edinburgh Castle Rd, Wavell Heights 4012",
    postcode: "4012",
    program: "Private",
    channel: "Phone call",
    cameBy: "Self-referral · logged by Sam",
    referrer: { type: "Self", name: "Mia Russo", phone: "0412 555 377" },
    receivedD: authoredAddBusinessDays(0, -4),
    receivedMin: 14 * 60,
    stage: "needs-review",
    owner: null,
    checks: [check("Contact details"), check("No referral needed")],
    pills: [
      { label: "Contact details", tone: "healthy" },
      { label: "No referral needed", tone: "neutral" },
    ],
    diagnosis: "Shoulder pain after a fall",
    services: [{ discipline: "Physio", freq: "Weekly", places: "Home", urgency: "Routine" }],
    visitsAt: "Home",
    signatory: "Mia Russo · participant",
    booksVisits: "Mia · call",
    behaviours: null,
    risk: null,
    present: null,
  }),
  referral({
    id: "REF-0139",
    first: "Jack",
    last: "Morrison",
    age: 15,
    dob: "02/08/2011",
    suburb: "Zillmere",
    address: "40 Jennifer St, Zillmere 4034",
    postcode: "4034",
    program: "NDIS",
    channel: "Phone call",
    cameBy: "Support coordinator · Dana Hill",
    referrer: { type: "Support coordinator", name: "Dana Hill", phone: "0412 555 140" },
    receivedD: authoredAddBusinessDays(0, -3),
    receivedMin: 9 * 60 + 40,
    stage: "needs-review",
    owner: "Jo Marsh",
    checks: [check("NDIS number"), check("No duplicate found", "pending")],
    pills: [
      { label: "NDIS number", tone: "healthy" },
      { label: "Possible duplicate", tone: "over" },
    ],
    diagnosis: "Cerebral palsy",
    services: [{ discipline: "Physio", freq: "Fortnightly", places: "Home", urgency: "Routine" }],
    visitsAt: "Home",
    signatory: "Kerry Morrison · mother",
    booksVisits: "Kerry · text",
    behaviours: null,
    risk: null,
    present: "Parent",
  }),
  referral({
    id: "REF-0140",
    first: "Oliver",
    last: "Tan",
    age: 6,
    dob: "21/09/2020",
    suburb: "Aspley",
    address: "5 Maundrell Tce, Aspley 4034",
    postcode: "4034",
    program: "Early Childhood",
    channel: "Website form",
    cameBy: "Mother · Lin Tan",
    referrer: { type: "Parent", name: "Lin Tan", phone: "0412 555 662" },
    receivedD: -1,
    receivedMin: 16 * 60 + 40,
    stage: "needs-review",
    owner: "Jo Marsh",
    checks: [check("Contact details"), check("Consent signed", "pending")],
    pills: [
      { label: "Contact details", tone: "healthy" },
      { label: "Consent not signed", tone: "watch" },
    ],
    diagnosis: "Speech delay",
    services: [{ discipline: "Speech", freq: "Weekly", places: "Home", urgency: "Routine" }],
    visitsAt: "Home",
    signatory: "Lin Tan · mother",
    booksVisits: "Lin · text",
    behaviours: null,
    risk: null,
    present: "Parent",
  }),
  referral({
    id: "REF-0141",
    first: "Evelyn",
    last: "Brooks",
    age: 81,
    dob: "30/01/1945",
    suburb: "Kedron",
    address: "61 Lutwyche Rd, Kedron 4031",
    postcode: "4031",
    program: "Aged Care",
    channel: "My Aged Care",
    cameBy: "Referral code · accepted in portal",
    referrer: { type: "My Aged Care", name: "My Aged Care" },
    receivedD: 0,
    receivedMin: 9 * 60 + 12,
    stage: "needs-review",
    owner: null,
    checks: [check("Referral code"), check("Consent to collect and share", "pending")],
    pills: [
      { label: "Referral code", tone: "healthy" },
      { label: "Consent to check", tone: "watch" },
    ],
    diagnosis: "Falls risk",
    services: [{ discipline: "OT", freq: "Assessment", places: "Home", urgency: "Routine" }],
    visitsAt: "Home",
    signatory: "Evelyn Brooks · participant",
    booksVisits: "Evelyn · call",
    behaviours: null,
    risk: null,
    present: null,
  }),
  referral({
    id: "REF-0136",
    first: "Priya",
    last: "Nair",
    age: 34,
    dob: "11/11/1992",
    suburb: "Geebung",
    address: "18 Newman Rd, Geebung 4034",
    postcode: "4034",
    program: "Workers Comp",
    channel: "Email",
    cameBy: "Case manager · WorkCover QLD",
    referrer: { type: "Case manager", name: "Tess Logan", org: "WorkCover QLD" },
    receivedD: -2,
    receivedMin: 11 * 60,
    stage: "needs-info",
    owner: "Sam Rivera",
    checks: [check("Claim number"), check("Insurer approval", "pending")],
    pills: [
      { label: "Claim number", tone: "healthy" },
      { label: "Insurer approval pending", tone: "watch" },
    ],
    waitNote: "asked Tue 3:10 pm",
    diagnosis: "Wrist fracture",
    services: [{ discipline: "OT", freq: "Weekly", places: "Home", urgency: "Soon" }],
    visitsAt: "Home",
    signatory: "Priya Nair · participant",
    booksVisits: "Priya · text",
    behaviours: null,
    risk: null,
    present: null,
  }),
  referral({
    id: "REF-0137",
    first: "Graham",
    last: "Wilson",
    age: 74,
    dob: "06/06/1952",
    suburb: "Stafford Heights",
    address: "2 Rode Rd, Stafford Heights 4053",
    postcode: "4053",
    program: "DVA",
    channel: "Fax",
    cameBy: "Dr Anil Patel, GP · D904",
    referrer: { type: "GP", name: "Dr Anil Patel" },
    receivedD: -1,
    receivedMin: 10 * 60,
    stage: "needs-info",
    owner: "Jo Marsh",
    checks: [
      check("GP referral"),
      check("12 sessions · to 16 Dec 2027"),
      check("DVA file number", false),
    ],
    pills: [
      { label: "GP referral", tone: "healthy" },
      { label: "12 sessions · to 16 Dec 2027", tone: "healthy" },
      { label: "DVA file number missing", tone: "over" },
    ],
    diagnosis: "Hip replacement",
    services: [{ discipline: "Physio", freq: "Weekly", places: "Home", urgency: "Routine" }],
    visitsAt: "Home",
    signatory: "Graham Wilson · participant",
    booksVisits: "Graham · call",
    behaviours: null,
    risk: null,
    present: null,
  }),
  ...(
    [
      ["REF-0121", "Hamish", "Clarke", 8, "NDIS", "OT", "Nundah", -13],
      ["REF-0127", "Peggy", "Lawson", 83, "Aged Care", "Physio", "Kedron", -8],
      ["REF-0130", "Jayden", "Ruiz", 4, "Early Childhood", "Speech", "Zillmere", -6],
      ["REF-0133", "Frances", "Ng", 79, "DVA", "OT", "Stafford", -3],
    ] as const
  ).map(([id, first, last, age, program, discipline, suburb, d]) =>
    referral({
      id,
      first,
      last,
      age,
      dob: "",
      suburb,
      address: `${suburb} QLD`,
      postcode: "4000",
      program,
      channel: "Website form",
      cameBy: "Website form",
      referrer: { type: "Parent", name: "Family" },
      receivedD: d - 4,
      receivedMin: 10 * 60,
      stage: "ready",
      owner: "Jo Marsh",
      checks: [check("All checks passed")],
      pills: [{ label: "Accepted", tone: "healthy" }],
      diagnosis: "",
      services: [
        { discipline, freq: "Fortnightly", places: "Home", urgency: "Routine", decision: "accept" },
      ],
      visitsAt: "Home",
      signatory: "Family",
      booksVisits: "Family · text",
      behaviours: null,
      risk: null,
      present: null,
      acceptedD: d,
      acceptedMin: 11 * 60,
      patientId: `${first.toLowerCase()}-${last.toLowerCase()}`,
    }),
  ),
  ...(
    [
      ["REF-0118", "Tilly", "Brennan", "Speech", "No speech therapist free in the area", 29],
      ["REF-0124", "Omar", "Haddad", "Psychology", "No psychologist with room until February", 36],
    ] as const
  ).map(([id, first, last, discipline, reason, review]) =>
    referral({
      id,
      first,
      last,
      age: 9,
      dob: "",
      suburb: "Bald Hills",
      address: "Bald Hills QLD",
      postcode: "4036",
      program: "NDIS",
      channel: "Website form",
      cameBy: "Website form",
      referrer: { type: "Parent", name: "Family" },
      receivedD: -20,
      receivedMin: 10 * 60,
      stage: "waitlisted",
      owner: "Jo Marsh",
      checks: [check("All checks passed")],
      pills: [{ label: reason, tone: "watch" }],
      diagnosis: "",
      services: [
        {
          discipline,
          freq: "Fortnightly",
          places: "Home",
          urgency: "Routine",
          decision: "waitlist",
          reason,
          reviewD: review,
        },
      ],
      visitsAt: "Home",
      signatory: "Family",
      booksVisits: "Family · text",
      behaviours: null,
      risk: null,
      present: null,
    }),
  ),
  ...(
    [
      ["REF-0119", "Gordon", "Platt", "Outside the areas we visit"],
      ["REF-0125", "Rhea", "Singh", "Service not offered (hydrotherapy)"],
      ["REF-0131", "Bill", "Carter", "Duplicate of an existing patient"],
    ] as const
  ).map(([id, first, last, reason], i) =>
    referral({
      id,
      first,
      last,
      age: 60,
      dob: "",
      suburb: "Ipswich",
      address: "",
      postcode: "4305",
      program: "Private",
      channel: "Phone call",
      cameBy: "Phone call",
      referrer: { type: "Self", name: `${first} ${last}` },
      receivedD: -10 - i * 2,
      receivedMin: 10 * 60,
      stage: "declined",
      owner: "Sam Rivera",
      checks: [],
      pills: [{ label: reason, tone: "neutral" }],
      diagnosis: "",
      services: [],
      visitsAt: "Home",
      signatory: "",
      booksVisits: "",
      behaviours: null,
      risk: null,
      present: null,
      declineReason: reason,
    }),
  ),
];

const booked = (d: number, start: string, type: VisitType, place: Place, suburb: string) => {
  const [h, m] = start.split(":").map(Number);
  return { d, start: (h ?? 0) * 60 + (m ?? 0), type, place, suburb };
};
const hm = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

const CHANGES: ChangeRequest[] = [
  {
    id: "CR-301",
    patientId: "harper-nguyen",
    patient: "Harper Nguyen",
    program: "NDIS",
    discipline: "OT",
    therapistId: "sarah-thompson",
    kind: "time",
    summary: "Time change",
    detail: "Thu 31 Dec 4:00 pm → Mon 4 or Tue 5 Jan afternoon",
    from: { name: "Linh Nguyen", relation: "mother", via: "Patient app" },
    words:
      "Harper has a dentist visit on Thursday 31st. Can we do one of the next two afternoons instead?",
    receivedD: 0,
    receivedMin: hm("8:30"),
    status: "new",
    booked: booked(14, "16:00", "Session", "Home", "Aspley"),
    asked: "Mon 4 or Tue 5 Jan afternoon",
    options: [
      { d: 18, start: hm("15:00"), note: "Free · 9 min from previous visit", tag: "Best" },
      { d: 18, start: hm("16:00"), note: "Free · last visit of the day" },
      {
        d: 19,
        start: hm("14:15"),
        note: "Only 5 min spare before Liam Carter at 3:30",
        tag: "Tight",
      },
    ],
  },
  {
    id: "CR-302",
    patientId: "isabella-kowalski",
    patient: "Isabella Kowalski",
    program: "NDIS",
    discipline: "OT",
    therapistId: "sarah-thompson",
    kind: "telehealth",
    summary: "To telehealth",
    detail: "Fri 18 Dec 10:00 am home visit → telehealth",
    from: {
      name: "Sarah Thompson",
      relation: "therapist",
      via: "Therapist · recovering from fall",
    },
    words: "Isabella is still sore after her fall. Tomasz asked if we can do this one by video.",
    receivedD: 0,
    receivedMin: hm("9:10"),
    status: "new",
    booked: booked(1, "10:00", "Session", "Home", "Geebung"),
    asked: "Same time, by telehealth",
    options: [{ d: 1, start: hm("10:00"), note: "Same time · telehealth link sent", tag: "Best" }],
  },
  {
    id: "CR-303",
    patient: "Evie Okoye",
    program: "NDIS",
    discipline: "OT",
    therapistId: "jessica-nguyen",
    kind: "therapist",
    summary: "Change therapist",
    detail: "Jessica Nguyen → an OT near Mitchelton from January",
    from: { name: "Ada Okoye", relation: "mother", via: "Email" },
    words:
      "We are moving to Mitchelton in January. Is there an OT closer to us so Evie can keep going?",
    receivedD: 0,
    receivedMin: hm("11:15"),
    status: "new",
    booked: booked(14, "10:30", "Session", "Home", "Sandgate"),
    asked: "Emma Clarke, Mitchelton",
    options: [
      { d: 14, start: hm("10:30"), note: "Emma Clarke is free · 8 min from her base", tag: "Best" },
    ],
  },
  {
    id: "CR-304",
    patientId: "lily-fletcher",
    patient: "Lily Fletcher",
    program: "Early Childhood",
    discipline: "Speech",
    therapistId: "liam-patel",
    kind: "location",
    summary: "Change location",
    detail: "9:00 am school visit → home · pupil-free day",
    from: { name: "Tom Fletcher", relation: "father", via: "Email" },
    words: "School is finished for the year. Could Liam come to our home instead?",
    receivedD: -1,
    receivedMin: hm("15:20"),
    status: "new",
    booked: booked(LILY, "9:00", "Session", "School", "Stafford State School"),
    asked: "Same time at home",
    options: [{ d: LILY, start: hm("9:00"), note: "Home is 6 min from Liam's base", tag: "Best" }],
  },
  {
    id: "CR-305",
    patient: "Walter Reid",
    program: "Aged Care",
    discipline: "OT",
    therapistId: "daniel-okafor",
    kind: "cancel",
    summary: "Cancel",
    detail: "Tue 22 Dec 10:00 am session · away visiting family",
    from: { name: "Walter Reid", relation: "patient", via: "Phone · logged by Sam" },
    words:
      "I'm staying with my son for a couple of weeks. Please cancel Tuesday and book me in when I'm back.",
    receivedD: 0,
    receivedMin: hm("11:40"),
    status: "new",
    booked: booked(5, "10:00", "Session", "Home", "Coorparoo"),
    asked: "Cancel, rebook after 4 Jan",
    options: [{ d: 19, start: hm("10:00"), note: "Daniel is free · same time", tag: "Best" }],
  },
  {
    id: "CR-300",
    patientId: "ava-lindqvist",
    patient: "Ava Lindqvist",
    program: "Aged Care",
    discipline: "OT",
    therapistId: "sarah-thompson",
    kind: "time",
    summary: "Time change",
    detail: "2 times offered for Tue 29 Dec",
    from: { name: "Erik", relation: "son", via: "Text · offered Wed 2:15 pm" },
    words: "Mum has a hospital appointment that morning.",
    receivedD: -1,
    receivedMin: hm("14:15"),
    status: "waiting",
    booked: booked(12, "11:00", "Session", "Home", "Aspley"),
    asked: "Another time on Tue 29 Dec",
    options: [
      { d: 12, start: hm("10:00"), note: "Held for Ava" },
      { d: 12, start: hm("14:00"), note: "Held for Ava" },
    ],
    offered: [0, 1],
  },
];

/* Late close-offs: bdAgo is business days since the visit; late after 2. */
const closeOff: [string, string, number, string, Place, boolean?][] = [
  ["sarah-thompson", "Noah Bennett", 13, "S", "School"],
  ["sarah-thompson", "Isabella Kowalski", 12, "S", "Home"],
  ["sarah-thompson", "Stella Chen", 10, "S", "Home"],
  ["sarah-thompson", "Mason Fernando", 9, "A", "Home"],
  ["sarah-thompson", "Lachlan O'Brien", 8, "S", "Telehealth"],
  ["sarah-thompson", "Chloe Tran", 7, "A", "Home"],
  ["sarah-thompson", "Ava Lindqvist", 6, "S", "Telehealth"],
  ["sarah-thompson", "Harper Nguyen", 1, "S", "Telehealth"],
  ["sarah-thompson", "Leah Park", 1, "S", "Home"],
  ["sarah-thompson", "Charlotte Anderson", 2, "R", "Home"],
  ["liam-patel", "Grace Okoye", 5, "S", "Home"],
  ["liam-patel", "Ruby Nolan", 4, "S", "Home"],
  ["liam-patel", "Jasper Lee", 2, "S", "Home"],
  ["liam-patel", "Zoe Patel", 1, "S", "Home", true],
  ["jessica-nguyen", "Oscar Hill", 4, "S", "Home"],
  ["jessica-nguyen", "Kai Thompson", 3, "S", "Home"],
  ["jessica-nguyen", "Evie Okoye", 1, "S", "Home"],
  ["olivia-reyes", "William Park", 3, "S", "Home"],
  ["olivia-reyes", "Sienna Taylor", 2, "S", "Home", true],
  ["olivia-reyes", "Lucas Ferreira", 1, "R", "Home"],
  ["daniel-okafor", "Ethan Webb", 2, "R", "Home"],
  ["daniel-okafor", "Walter Reid", 1, "S", "Home"],
  ["olivia-carter", "Henry Lindsay", 2, "S", "Home"],
  ["olivia-carter", "Amelia Harris", 1, "S", "Telehealth"],
];

const audit = (
  id: string,
  d: number,
  at: string,
  who: string,
  role: string,
  action: string,
  tone: AuditEvent["tone"],
  record: string,
  patient: string,
  details: string,
  unusual = false,
): AuditEvent => ({
  id,
  d,
  min: hm(at),
  who,
  role,
  action,
  tone,
  record,
  patient,
  details,
  unusual,
});

letGo();

/** The starting data for an empty system, moved to today. It is used once; after that the saved state carries on. */
export function seedFlow(): FlowState {
  const release = holdClock(SEED_MOMENT);
  let state: FlowState;
  try {
    state = buildState();
    // Nobody works the example visits, so they start and finish on time by themselves (roll.ts).
    for (const v of state.visits)
      if (v.status === "booked" && (v.d > 0 || v.startedMin !== undefined || v.start > nowMin()))
        v.example = true;
    state.startedOn = flowDay();
  } finally {
    release();
  }
  return rollForward(state);
}

function buildState(): FlowState {
  const base = fromAuthoredDeep(authoredState());
  // The people data already sits on the workflow's own days, so it is added after the move.
  const people = structuredClone(PEOPLE);
  let next = ref;
  const state: FlowState = {
    ...base,
    therapists: people.therapists,
    leave: people.leave,
    hoursRequests: people.hoursRequests,
    closures: people.closures,
    openHours: people.openHours,
    tasks: [...base.tasks, ...people.tasks],
    visits: [
      ...base.visits,
      ...people.visits.map((x) => {
        next += 1;
        return { status: "booked" as const, closedOff: false, ...x, ref: `APT-${next}` };
      }),
    ],
    version: FLOW_VERSION,
    seededFor: flowDay(),
  };
  for (const l of state.leave) {
    const who = state.therapists.find((t) => t.id === l.therapistId);
    if (!who) continue;
    const n = countLeave(state, who, l);
    l.workDays = n.days;
    l.hours = n.hours;
  }
  return shapeDashboard(state);
}

function authoredState(): FlowState {
  return {
    version: FLOW_VERSION,
    therapists: [],
    patients: PATIENTS.map((x) => ({ ...x })),
    visits: visits.map((x) => ({ ...x })),
    referrals: REFERRALS.map((x) => structuredClone(x)),
    changes: CHANGES.map((x) => structuredClone(x)),
    missed: [
      {
        id: "MS-21",
        patientId: "muhammad-mateen",
        patient: "Muhammad Mateen",
        program: "Aged Care",
        discipline: "OT",
        therapistId: "sarah-thompson",
        contact: contact("Saima Mateen", "daughter", "0412 555 870", "call"),
        what: "cancelled",
        summary: "Fri 18 Dec 1:30 pm assessment · by Saima, short notice",
        streak: 2,
        shortNotice: true,
        next: { title: "Call Saima", sub: "Check he still wants OT" },
        whenD: 0,
        whenMin: hm("9:45"),
        status: "new",
        history: [
          {
            title: "Tue 15 Dec · 1:30 pm · Assessment",
            sub: "Cancelled Mon 14 Dec 10:20 am by Saima, phone · chest infection · 1 business day notice",
          },
          {
            title: "Fri 18 Dec · 1:30 pm · Assessment",
            sub: "Rebooked by Sam on Tue 15 Dec · cancelled today 9:45 am by Saima, phone · still unwell · 1 business day notice",
          },
        ],
        todo: [
          { label: "Sarah told · visit removed from her day", done: true },
          { label: "Call Saima · how is Muhammad, is OT still wanted?", done: false },
          { label: "Choose what happens next", done: false },
        ],
        suggestion: "Family prefers Thu or Fri after 1 pm.",
      },
      {
        id: "MS-20",
        patientId: "arslan-zafar",
        patient: "Arslan Zafar",
        program: "Workers Comp",
        discipline: "OT",
        therapistId: "sarah-thompson",
        contact: contact("Arslan Zafar", "self", "0412 555 504", "call"),
        what: "dna",
        summary: "Mon 14 Dec 12:00 session · no one home · session 3 of 8 not used",
        streak: 1,
        shortNotice: false,
        next: { title: "Tell case manager", sub: "Sarah called again Tue, no answer" },
        whenD: -3,
        status: "open",
        history: [
          {
            title: "Mon 14 Dec · 12:00 pm · Session 3 of 8",
            sub: "Did not attend · Sarah knocked and called twice · no answer · recorded by Sarah at 12:40 pm",
          },
        ],
        todo: [
          { label: "Sarah told · visit marked did not attend", done: true },
          { label: "Call Arslan", done: true },
          { label: "Tell the insurer case manager (Workers Comp)", done: false },
          { label: "Choose what happens next", done: false },
        ],
        suggestion: "Arslan prefers mornings.",
      },
      {
        id: "MS-18",
        patient: "Ivy Harris",
        patientId: "ivy-harris",
        program: "Aged Care",
        discipline: "OT",
        therapistId: "daniel-okafor",
        contact: contact("June Harris", "daughter", "0412 555 912", "call"),
        what: "cancelled",
        summary: "Tue 15 and Tue 22 Dec · hospital admission",
        streak: 2,
        shortNotice: false,
        next: { title: "Review on 20 Dec", sub: "Call family to check discharge date" },
        whenD: -3,
        status: "on-hold",
        holdUntilD: 3,
        history: [
          {
            title: "Tue 15 Dec · Session",
            sub: "Cancelled by June, phone · Ivy in hospital · 3 business days notice",
          },
          { title: "Tue 22 Dec · Session", sub: "Cancelled with the first · put on hold by Jo" },
        ],
        todo: [
          { label: "Daniel told", done: true },
          { label: "Call June on the review date", done: false },
        ],
        suggestion: "Daniel keeps Tuesdays free in January for Ivy.",
      },
    ],
    closeOff: closeOff.map(([therapistId, patient, bdAgo, type, place, started], i) => ({
      id: `CO-${i + 1}`,
      therapistId,
      patient,
      bdAgo,
      type: T[type] ?? "Session",
      place,
      startedNotEnded: started,
    })),
    reminders: [
      {
        therapistId: "sarah-thompson",
        text: "Automatic reminder",
        sub: "Noah 1 day late",
        d: authoredAddBusinessDays(0, -10),
        by: "auto",
      },
      {
        therapistId: "sarah-thompson",
        text: "Neil told (clinical lead)",
        sub: "Noah 5 days late",
        d: authoredAddBusinessDays(0, -6),
        by: "lead",
      },
      {
        therapistId: "sarah-thompson",
        text: "Jo Marsh sent a reminder",
        sub: "7 visits late",
        d: -3,
        by: "admin",
      },
      {
        therapistId: "liam-patel",
        text: "Automatic reminder",
        sub: "Grace 1 day late",
        d: -3,
        by: "auto",
      },
      {
        therapistId: "jessica-nguyen",
        text: "Automatic reminder",
        sub: "Oscar 1 day late",
        d: -2,
        by: "auto",
      },
      {
        therapistId: "olivia-reyes",
        text: "Automatic reminder",
        sub: "William 1 day late",
        d: -1,
        by: "auto",
      },
    ],
    incidents: [
      {
        id: "INC-0031",
        patient: "Isabella Kowalski",
        program: "NDIS",
        discipline: "OT",
        therapistId: "sarah-thompson",
        title: "Fall at home · Sat 12 Dec 4:30 pm",
        sub: "Reported by husband Tomasz · incident report by Sarah, Mon 14 Dec",
        reportable: "unsure",
        reportableNote: "decision needed",
        holder: "With Neil, clinical lead",
        openDays: 3,
        status: "open",
      },
      {
        id: "INC-0032",
        patient: "Ruby Nolan",
        program: "NDIS",
        discipline: "Speech",
        therapistId: "liam-patel",
        title: "Therapist bitten by family dog · Wed 16 Dec",
        sub: "Worker safety · first aid given · home safety check needed",
        reportable: "no",
        reportableNote: "worker safety (WHS)",
        holder: "With clinical lead",
        openDays: 1,
        status: "open",
      },
    ],
    clinical: [
      {
        therapistId: "sarah-thompson",
        reports: 1,
        plans: 2,
        tasks: 3,
        items: [
          {
            kind: "report",
            title: "Mason Fernando · assessment report",
            sub: "Due Tue 15 Dec · not signed",
            tag: "2 days late",
          },
          {
            kind: "plan",
            title: "Charlotte Anderson · plan TP-00151",
            sub: "Review visit Thu 10 Dec · plan not updated",
            tag: "Due Fri 18",
          },
          {
            kind: "plan",
            title: "Isla Douglas · DVA end-of-cycle report",
            sub: "Session 12 of 12 due · report goes to the GP",
            tag: "After session 12",
          },
          {
            kind: "task",
            title: "Call GP for referral letter · Harper",
            sub: "Task due Fri 11 Dec · plus 2 more tasks",
            tag: "4 days",
          },
        ],
      },
      {
        therapistId: "liam-patel",
        reports: 1,
        plans: 1,
        tasks: 2,
        reminded: "Reminded Mon",
        items: [],
      },
      {
        therapistId: "jessica-nguyen",
        reports: 0,
        plans: 1,
        tasks: 1,
        reminded: "Reminded Tue",
        items: [],
      },
      {
        therapistId: "olivia-reyes",
        reports: 1,
        plans: 0,
        tasks: 2,
        reminded: "Reminded Wed",
        items: [],
      },
      { therapistId: "olivia-carter", reports: 0, plans: 1, tasks: 1, items: [] },
      { therapistId: "daniel-okafor", reports: 0, plans: 0, tasks: 0, items: [] },
    ],
    appRequests: [
      {
        id: "AR-51",
        patientId: "harper-nguyen",
        patient: "Harper Nguyen",
        program: "NDIS",
        discipline: "OT",
        therapistId: "sarah-thompson",
        kind: "health",
        summary: "New sleep medicine from the GP",
        from: { name: "Linh Nguyen", relation: "mother" },
        receivedD: 0,
        receivedMin: hm("11:02"),
        words:
          "The GP started Harper on a sleep medicine on 10 Dec. She's more tired in the mornings.",
        now: { label: "Medicines now on file", value: "None recorded" },
        after: "Sleep medicine, from GP · started 10 Dec · reported by Linh",
        goes: [
          {
            icon: "file",
            text: "Added to Harper's health and safety details, marked reported by family",
          },
          {
            icon: "bell",
            text: 'Sarah must read it before the next visit, Thu 31 Dec. It shows on her visit as "New health info"',
          },
          {
            icon: "lock",
            text: "Sarah decides if anything changes clinically. Admin doesn't judge the medical content",
          },
        ],
        status: "new",
      },
      {
        id: "AR-52",
        patient: "Liam Carter",
        program: "NDIS",
        discipline: "OT",
        therapistId: "sarah-thompson",
        kind: "contact",
        summary: "New mobile for Rebecca (mother)",
        from: { name: "Rebecca Carter", relation: "mother" },
        receivedD: 0,
        receivedMin: hm("11:48"),
        words: "I have a new phone number from today: 0412 555 091.",
        now: { label: "Mobile on file", value: "0412 555 019" },
        after: "0412 555 091",
        goes: [
          { icon: "file", text: "Rebecca's number changes everywhere she is a contact" },
          { icon: "bell", text: "Booking texts go to the new number from now on" },
        ],
        status: "new",
      },
      {
        id: "AR-50",
        patientId: "muhammad-mateen",
        patient: "Muhammad Mateen",
        program: "Aged Care",
        discipline: "OT",
        therapistId: "sarah-thompson",
        kind: "address",
        summary: "Staying at his daughter's home until February",
        from: { name: "Saima", relation: "daughter" },
        receivedD: -1,
        receivedMin: hm("16:10"),
        words: "Dad is staying with me in Bald Hills until February while he gets better.",
        now: { label: "Address on file", value: "31 Handford Rd, Zillmere" },
        after: "14 Strathpine Rd, Bald Hills · until 28 Feb",
        goes: [
          {
            icon: "calendar",
            text: "1 booking affected: Thu 7 Jan with Sarah moves to the new address",
          },
          { icon: "file", text: "The old address comes back on 1 Mar" },
        ],
        status: "new",
      },
    ],
    texts: [
      {
        id: "TX-1",
        patient: "Ava Lindqvist",
        program: "Aged Care",
        sub: "Sarah",
        message: "Change request: 2 times offered",
        sentD: -1,
        sentMin: hm("14:15"),
        to: { name: "Erik", relation: "son", number: "0413 555 22" },
        reason: "short",
        body: "Hi Erik, Medisense here. For Ava's visit on Tue 29 Dec we can offer 10:00 am or 2:00 pm. Reply 1 or 2, or call 07 3000 4100.",
        heldUp:
          'Erik never got this. The change request is still "waiting on family" because of it.',
        status: "open",
      },
      {
        id: "TX-2",
        patient: "Evelyn Brooks",
        program: "Aged Care",
        sub: "new",
        message: "Booking confirmation",
        sentD: 0,
        sentMin: hm("9:40"),
        to: { name: "Evelyn", relation: "self", number: "0731 0000 00" },
        reason: "not-in-service",
        body: "Hi Evelyn, Medisense here. We've received your referral and will call you to arrange a first visit.",
        heldUp: "The referral can't move on until Evelyn confirms her contact details.",
        status: "open",
      },
      {
        id: "TX-3",
        patient: "Kai Thompson",
        program: "NDIS",
        sub: "Jessica",
        message: "Visit moved to Mon 21 Dec",
        sentD: 0,
        sentMin: hm("11:05"),
        to: { name: "Grace Thompson", relation: "mother", number: "0412 55501" },
        reason: "short",
        body: "Hi, Medisense here. Kai's visit today is moved to Mon 21 Dec at 1:00 pm with Jessica.",
        heldUp: "The family doesn't know the visit moved.",
        status: "open",
      },
      {
        id: "TX-4",
        patient: "Oscar Hill",
        program: "NDIS",
        sub: "Jessica",
        message: "Reminder: visit tomorrow",
        sentD: -1,
        sentMin: hm("9:00"),
        to: { name: "Home phone", relation: "home", number: "07 3000 6612" },
        reason: "landline",
        body: "Reminder: Oscar's visit with Jessica is tomorrow at 9:00 am.",
        heldUp: "Reminders can't reach a landline. Add a mobile or call instead.",
        status: "open",
      },
      {
        id: "TX-5",
        patient: "Walter Reid",
        program: "Aged Care",
        sub: "Daniel",
        message: "Reminder: visit tomorrow",
        sentD: 0,
        sentMin: hm("9:00"),
        to: { name: "Walter", relation: "self", number: "0421 555 307" },
        reason: "phone-off",
        body: "Reminder: your visit with Daniel is on Tue 22 Dec at 10:00 am.",
        heldUp: "Nothing yet. It is sent again once, automatically, at 2 pm.",
        status: "open",
      },
      {
        id: "TX-6",
        patient: "Stella Brooks",
        program: "Aged Care",
        sub: "Daniel",
        message: "Reminder: visit tomorrow",
        sentD: 0,
        sentMin: hm("9:00"),
        to: { name: "Stella", relation: "self", number: "0438 555 914" },
        reason: "stop",
        body: "Reminder: your visit with Daniel is today at 3:30 pm.",
        heldUp: "Stella replied STOP. Call her instead; she is never texted again.",
        status: "open",
      },
    ],
    leave: [],
    hoursRequests: [],
    closures: [],
    openHours: [],
    audit: [
      audit(
        "AU-1",
        0,
        "12:05",
        "Sarah Thompson",
        "OT",
        "Created draft",
        "muted",
        "Assessment ASM-00498",
        "Leah Park",
        "From the 10:30 am visit",
      ),
      audit(
        "AU-2",
        0,
        "11:55",
        "Neil Hensley",
        "Clinical lead",
        "Reviewed",
        "healthy",
        "Referral REF-0142",
        "Liam Carter",
        "Clinical check · OK with conditions",
      ),
      audit(
        "AU-3",
        0,
        "9:20",
        "Daniel Okafor",
        "OT",
        "Created draft",
        "muted",
        "Assessment ASM-00497",
        "Walter Reid",
        "Home modification",
      ),
      audit(
        "AU-4",
        0,
        "8:30",
        "Linh Nguyen",
        "Family · app",
        "Requested change",
        "available",
        "Session S6",
        "Harper Nguyen",
        "Thu 31 Dec → Mon 4 or Tue 5 Jan",
      ),
      audit(
        "AU-5",
        -1,
        "16:47",
        "Sarah Thompson",
        "OT",
        "Marked attended",
        "neutral",
        "Session S5",
        "Harper Nguyen",
        "Telehealth · 45 min",
      ),
      audit(
        "AU-6",
        -3,
        "15:10",
        "Morgan Blake",
        "Admin · finance",
        "Exported",
        "watch",
        "42 session records",
        "12 patients",
        "Bulk export outside working pattern · check",
        true,
      ),
      audit(
        "AU-7",
        -3,
        "11:31",
        "Jo Marsh",
        "Admin",
        "Viewed",
        "neutral",
        "Assessment ASM-00412",
        "Harper Nguyen",
        "—",
      ),
      audit(
        "AU-8",
        -3,
        "9:10",
        "Sarah Thompson",
        "OT",
        "Created",
        "over",
        "Incident report INC-0031",
        "Isabella Kowalski",
        "Fall at home Sat 12 Dec",
      ),
      audit(
        "AU-9",
        -7,
        "16:02",
        "Neil Hensley",
        "Clinical lead",
        "Co-signed",
        "healthy",
        "Assessment ASM-00489",
        "Grace Okoye",
        "Speech assessment by Liam",
      ),
    ],
    notices: [],
    tasks: [],
    pastReferrals: [],
    doneToday: 14,
    month: { dna: 6, cancelled: 9, shortNotice: 4, rebookedWeek: 4 },
  };
}
