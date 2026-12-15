import { disciplines } from "@/lib/live/catalogue";
import { resolvePeriod } from "@/lib/knowledge/report-catalog";
import type { CustomQuery, GroupDimension, reportPurposes, reportSettings } from "./contracts";

/**
 * Turns a plain-English custom report request into the allowlisted query (spec §4). The words
 * people use map to stable values here, in code, so the model never invents a filter. Anything it
 * can't place is left out and shown back as "not applied".
 */

/** A request to cut visits by something, rather than to open a named built-in report. */
export const asksForCustom = (q: string) =>
  /\bgroup(ed)?\b|\bbreak ?down\b|\bsplit\b|\bby (appointment |attendance |visit )?(setting|status|discipline|purpose|therapist|clinician|day|date|type)s?\b/i.test(
    q,
  ) && !/^\s*open\b/i.test(q);

const SETTING_WORDS: [(typeof reportSettings)[number], RegExp][] = [
  ["Home", /\bhome( visits?)?\b/i],
  ["Telehealth", /\btele ?health\b|\bvideo\b/i],
  ["School", /\bschool\b/i],
  ["Daycare", /\bday ?care\b/i],
  ["Day Program", /\bday program(me)?\b/i],
  ["Community", /\bcommunity\b/i],
];

const DISCIPLINE_SHORT: Record<string, RegExp> = {
  "Occupational Therapy": /\b(ot|occupational therapy)\b/i,
  Physiotherapy: /\bphysio(therapy)?\b/i,
  "Speech Pathology": /\bspeech( pathology| therapy)?\b/i,
  "Exercise Physiology": /\bexercise physiology\b/i,
  Psychology: /\bpsycholog(y|ical)\b/i,
};

const PURPOSE_WORDS: [(typeof reportPurposes)[number], RegExp][] = [
  ["Initial Assessment", /\binitial assessments?\b|\bfirst visits?\b/i],
  ["Assessment Continuation", /\bassessment continuations?\b/i],
  ["Treatment Session", /\btreatment sessions?\b|\btherapy sessions?\b/i],
  ["Review", /\breviews?\b(?! the)/i],
  ["Discharge Visit", /\bdischarge visits?\b/i],
  ["Case Conference", /\bcase conferences?\b/i],
];

const STATUS_WORDS: [CustomQuery["statuses"][number], RegExp][] = [
  ["completed", /\bcompleted\b/i],
  ["cancelled", /\bcancell?ed\b|\bcancellations?\b/i],
  ["dna", /\bdid not attend\b|\bno.?shows?\b|\bdna\b/i],
  ["booked", /\bbooked\b|\bupcoming\b/i],
];

const DIMENSION_WORDS: [GroupDimension, RegExp][] = [
  ["setting", /\b(setting|appointment type|visit type|type)s?\b/i],
  ["status", /\b(status|attendance|outcome)(es)?\b/i],
  ["discipline", /\b(discipline|therapy type|service)s?\b/i],
  ["purpose", /\bpurposes?\b/i],
  ["therapist", /\b(therapist|clinician)s?\b/i],
  ["date", /\b(day|date)s?\b/i],
];

export type ParsedQuery = {
  query: Omit<CustomQuery, "therapistId" | "timeZone"> & { timeZone: "Australia/Brisbane" };
  /** Words the parser read as filters, shown back so the person can correct them. */
  understood: string[];
};

/** The custom visits query a question asks for; `base` is the last one, for follow-ups. */
export function parseCustomQuery(
  q: string,
  base: CustomQuery | null,
  now = new Date(),
): ParsedQuery {
  const understood: string[] = [];
  const period = resolvePeriod(q, now);
  const settings = SETTING_WORDS.filter(([, re]) => re.test(q)).map(([s]) => s);
  const found = [
    ...disciplines.filter((d) => q.toLowerCase().includes(d.toLowerCase())),
    ...Object.entries(DISCIPLINE_SHORT)
      .filter(([, re]) => re.test(q))
      .map(([d]) => d),
  ];
  const discs = [...new Set(found)];
  const purposes = PURPOSE_WORDS.filter(([, re]) => re.test(q)).map(([p]) => p);
  // "by status" groups; "completed visits" filters. Only filter on a status named outside "by …".
  const filterText = q
    .replace(/\bby [a-z ]+$/i, "")
    .replace(/\bby (appointment |attendance )?status\b/i, "");
  const statuses = STATUS_WORDS.filter(([, re]) => re.test(filterText)).map(([s]) => s);

  const byPart =
    /\bby (.+)$/i.exec(q.replace(/\bfor\b.*$/i, "").replace(/\bin brisbane\b/i, ""))?.[1] ?? "";
  let groupBy = DIMENSION_WORDS.filter(([, re]) => re.test(byPart)).map(([d]) => d);
  // Two settings named side by side are compared: the setting is the first grouping.
  if (settings.length > 1 && !groupBy.includes("setting")) groupBy = ["setting", ...groupBy];
  groupBy = groupBy.slice(0, 2);

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(now);
  const query = {
    dataset: "visits" as const,
    timeZone: "Australia/Brisbane" as const,
    from: period?.from ?? base?.from ?? today,
    to: period?.to ?? base?.to ?? today,
    settings: settings.length ? settings : (base?.settings ?? []),
    disciplines: discs.length ? discs : (base?.disciplines ?? []),
    purposes: purposes.length ? purposes : (base?.purposes ?? []),
    statuses: statuses.length ? statuses : (base?.statuses ?? []),
    groupBy: (groupBy.length
      ? groupBy
      : (base?.groupBy ??
        (settings.length > 1 ? ["setting", "status"] : ["status"]))) as GroupDimension[],
  };
  if (period) understood.push("dates");
  if (settings.length) understood.push("settings");
  if (discs.length) understood.push("discipline");
  if (purposes.length) understood.push("purpose");
  if (statuses.length) understood.push("status");
  return { query, understood };
}
