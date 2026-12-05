import {
  systemReportById,
  systemReportSlugs,
  systemReportUrl,
  type SystemReportFilters,
  type SystemReportId,
} from "@/lib/live/system-reports";

/**
 * The built-in reports Ask Medisense can open, and the words people use for them. Each entry is
 * one of the system reports, so a link from chat lands on the same admin page as the Reports menu,
 * with the asked-for filters applied. Order matters: the first match wins, so the specific
 * reports come before the general ones.
 */
type Entry = { id: SystemReportId; words: RegExp };

const TYPE_WORDS: [SystemReportId, RegExp][] = [
  ["type-home", /\bhome( visits?)?\b/i],
  ["type-telehealth", /\btele ?health\b|\bvideo visits?\b/i],
  ["type-school", /\bschool( visits?)?\b/i],
  ["type-daycare", /\bday ?care\b/i],
  ["type-day-program", /\bday program(me)?\b/i],
  ["type-community", /\bcommunity( visits?)?\b/i],
];

const THERAPY_WORDS: [SystemReportId, RegExp][] = [
  ["therapy-ot", /\b(ot|occupational therapy)\b/i],
  ["therapy-physio", /\bphysio(therapy)?\b/i],
  ["therapy-speech", /\bspeech( pathology| therapy)?\b/i],
  ["therapy-ep", /\bexercise physiology\b|\bep\b/i],
  ["therapy-psychology", /\bpsycholog(y|ical)\b/i],
  ["therapy-trauma", /\btrauma\b/i],
  ["therapy-podiatry", /\bpodiatry\b/i],
  ["therapy-nursing", /\bnursing\b/i],
];

const GENERAL: Entry[] = [
  { id: "missed", words: /\bcancel|did not attend|\bdna\b|no.?shows?\b|missed visits?/i },
  { id: "by-day", words: /\bdaily\b|\bper day\b|\beach day\b|\bday by day\b/i },
  { id: "caseload", words: /\bcaseloads?\b/i },
  { id: "patient-therapist", words: /\b(therapist and patient|patient and therapist) hours\b/i },
  { id: "by-therapist", words: /\btherapist (activity|report)s?\b|\bby therapist\b/i },
  { id: "patients", words: /\bpatient (register|list)\b/i },
  { id: "by-patient", words: /\bpatient (activity|report)s?\b|\bby patient\b/i },
  {
    id: "by-type",
    words: /\bappointment types?\b|\bby (type|setting)\b|\bsettings?\b|\bvisit types?\b/i,
  },
  { id: "by-therapy", words: /\btherapy (types?|services?)\b|\bby (therapy|discipline)\b/i },
  { id: "visits", words: /\bvisits?\b|\bappointments?\b/i },
];

/** Is this a request for a report, rather than a question about the records? */
export const asksForReport = (q: string) =>
  /\breports?\b|\bregister\b|\bbreakdown\b|\bgroup(ed)? by\b|\bby (appointment |visit )?(status|setting|type)\b|\bpdf\b/i.test(
    q,
  );

/** The built-in report a question names, or null. */
export function matchReport(q: string): SystemReportId | null {
  const types = TYPE_WORDS.filter(([, re]) => re.test(q)).map(([id]) => id);
  // Two settings asked side by side ("home visits and telehealth by status") is the summary.
  if (types.length > 1) return "by-type";
  const general: SystemReportId | null = GENERAL.find((e) => e.words.test(q))?.id ?? null;
  if (general && general !== "visits" && general !== "by-type" && general !== "by-therapy")
    return general;
  if (general === "by-type") return "by-type";
  if (types.length === 1) return types[0] ?? null;
  const therapies = THERAPY_WORDS.filter(([, re]) => re.test(q)).map(([id]) => id);
  if (therapies.length > 1 || general === "by-therapy") return "by-therapy";
  // "the OT report" is the OT report; "OT visits" stays a visit register cut to OT.
  if (therapies.length === 1 && general !== "visits") return therapies[0] ?? null;
  return general;
}

/** The admin page for a report, with its filters in the address so they open applied. */
export function reportPageUrl(id: SystemReportId, f: SystemReportFilters) {
  const report = systemReportById(id);
  const slug = report ? systemReportSlugs[report.group] : "visits";
  const q = new URLSearchParams({ report: id });
  for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
  return `/care/reports/system/${slug}?${q.toString()}`;
}

export const reportPdfUrl = (id: SystemReportId, f: SystemReportFilters) =>
  systemReportUrl(id, f, "pdf");

/* ------------------------------------------------------------------ dates */

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
] as const;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/** Today in Brisbane, as a UTC-midnight date for day arithmetic. */
export function brisbaneToday(now = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" })
    .format(now)
    .split("-")
    .map(Number);
  return utc(y ?? 2026, (m ?? 1) - 1, d ?? 1);
}

function parseDay(text: string, today: Date): Date | null {
  const t = text.trim().toLowerCase();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (m) return utc(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?(?:,?\s+(\d{4}))?$/.exec(t);
  if (m) {
    const mi = MONTHS.indexOf(m[2] as (typeof MONTHS)[number]);
    if (mi >= 0) return utc(m[3] ? Number(m[3]) : today.getUTCFullYear(), mi, Number(m[1]));
  }
  m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/.exec(t);
  if (m) {
    const mi = MONTHS.indexOf(m[1] as (typeof MONTHS)[number]);
    if (mi >= 0) return utc(m[3] ? Number(m[3]) : today.getUTCFullYear(), mi, Number(m[2]));
  }
  return null;
}

const DATE_TEXT =
  "\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?\\s+[a-z]{3,9}\\.?(?:,?\\s+\\d{4})?|[a-z]{3,9}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?";

/**
 * The period a question asks about, as concrete Brisbane days ("last week" → Mon to Sun), or null
 * when it names none. Relative words are worked out from today in the clinic's time zone.
 */
export function resolvePeriod(q: string, now = new Date()): { from: string; to: string } | null {
  const today = brisbaneToday(now);
  const add = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
  const monday = add(today, -((today.getUTCDay() + 6) % 7));
  const lower = q.toLowerCase();

  const range = new RegExp(
    `(?:from|between)\\s+(${DATE_TEXT})\\s+(?:to|and|-|until)\\s+(${DATE_TEXT})`,
    "i",
  ).exec(lower);
  if (range) {
    const a = parseDay(range[1] ?? "", today);
    const b = parseDay(range[2] ?? "", today);
    if (a && b) return a <= b ? { from: iso(a), to: iso(b) } : { from: iso(b), to: iso(a) };
  }
  if (/\btoday\b/.test(lower)) return { from: iso(today), to: iso(today) };
  if (/\byesterday\b/.test(lower)) return { from: iso(add(today, -1)), to: iso(add(today, -1)) };
  if (/\btomorrow\b/.test(lower)) return { from: iso(add(today, 1)), to: iso(add(today, 1)) };
  if (/\blast week\b|\bprevious week\b/.test(lower))
    return { from: iso(add(monday, -7)), to: iso(add(monday, -1)) };
  if (/\bthis week\b/.test(lower)) return { from: iso(monday), to: iso(add(monday, 6)) };
  if (/\bnext week\b/.test(lower)) return { from: iso(add(monday, 7)), to: iso(add(monday, 13)) };
  const days = /\b(?:last|past)\s+(\d{1,3})\s+days?\b/.exec(lower);
  if (days) return { from: iso(add(today, -Number(days[1]) + 1)), to: iso(today) };
  const y = today.getUTCFullYear();
  const mo = today.getUTCMonth();
  if (/\blast month\b|\bprevious month\b/.test(lower))
    return { from: iso(utc(y, mo - 1, 1)), to: iso(utc(y, mo, 0)) };
  if (/\bthis month\b/.test(lower)) return { from: iso(utc(y, mo, 1)), to: iso(utc(y, mo + 1, 0)) };
  // The first piece of text that really is a date: "4 December 2026" before "December 4", so
  // "for 4 December 2026" never reads as "December 20"; "status for 4" is not a date at all.
  const patterns = [
    /\b(\d{4}-\d{2}-\d{2})/gi,
    /\b(\d{1,2}(?:st|nd|rd|th)?\s+[a-z]{3,9}\.?(?:,?\s+\d{4})?)/gi,
    /\b([a-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)(?!\d)/gi,
  ];
  for (const pattern of patterns) {
    for (const m of lower.matchAll(pattern)) {
      const d = parseDay(m[1] ?? "", today);
      if (d) return { from: iso(d), to: iso(d) };
    }
  }
  return null;
}

/** "Fri, 4 Dec 2026", for showing the resolved dates back to the person. */
export const showDay = (day: string) =>
  new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
