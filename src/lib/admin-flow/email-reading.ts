import { blankAnswers, FIELD_KEYS, isProgram, servicesIn, type FieldKey } from "./referral-fields";
import type { Discipline, IntakeField, IntakeFields, Program } from "./types";

/*
 * Reads a referral out of an email and its letters. These rules find what is written plainly; AI,
 * when it is on, reads the rest. Either way each answer keeps the words it came from, so a person
 * can check it against the email.
 */

export type ReadSource = { email: string; letters: { name: string; text: string }[] };

const SIGN_OFF =
  /\n\s*(kind regards|warm regards|best regards|many thanks|regards|thanks|thank you|yours sincerely|yours faithfully|cheers)\b[^\n]*\n/i;

/** Where the signature starts, or the end of the text. */
export function signatureAt(email: string) {
  const m = SIGN_OFF.exec(email);
  return m ? m.index : email.length;
}

const THERAPY: [RegExp, Discipline][] = [
  [/\boccupational therap\w*|\bOT\b/i, "OT"],
  [/\bspeech(?:[ -](?:therap\w*|patholog\w*|and language))?\b/i, "Speech"],
  [/\bphysio\w*/i, "Physio"],
  [/\bpsycholog\w*/i, "Psychology"],
  [/\bexercise physiolog\w*/i, "Exercise Phys"],
];
const FUNDING: [RegExp, Program][] = [
  [/\bearly childhood\b/i, "Early Childhood"],
  [/\bNDIS\b/i, "NDIS"],
  [/\bDVA\b|veterans/i, "DVA"],
  [/\bmy aged care\b|\baged care\b|home care package|support at home/i, "Aged Care"],
  [/\bwork ?cover\b|workers.? comp\w*/i, "Workers Comp"],
  [/\bprivate(?:ly)?[ -](?:pay\w*|funded|patient|health)/i, "Private"],
];
const REFERRER: [RegExp, string][] = [
  [/support coordinator/i, "Support coordinator"],
  [/\b(general practi\w+|GP|medical centre|family practice)\b/, "GP"],
  [/\bhospital\b/i, "Hospital"],
  [/\b(mother|father|mum|dad|parent|daughter|son|wife|husband|carer)\b/i, "Family"],
];

const LABELS: [FieldKey, RegExp][] = [
  ["name" as FieldKey, /^(?:patient|participant|client|child|full)?(?:'s)? ?name$/i],
  ["dob", /^(?:d\.?o\.?b\.?|date of birth|born)$/i],
  ["medicare", /^medicare(?: (?:no|number|card))?\.?$/i],
  ["street", /^(?:home |current |street )?address$/i],
  ["suburb", /^suburb$/i],
  ["postcode", /^post ?code$/i],
  [
    "contactName",
    /^(?:parent|carer|contact|guardian|next of kin|mother|father)(?:'s)?(?: name| person)?$/i,
  ],
  ["contactPhone", /^(?:mobile|phone|contact (?:number|phone)|tel(?:ephone)?|ph)$/i],
  ["reason", /^(?:reason(?: for referral)?|diagnosis|presenting problem|condition)$/i],
  ["goals", /^goals?$/i],
  ["safety", /^(?:risks?|safety|behaviou?rs?(?: of concern)?|alerts?)$/i],
  ["fundingRef", /^(?:NDIS|DVA|claim|referral|plan|file)(?: (?:no|number|code|file number))\.?$/i],
  ["referrerOrg", /^(?:organisation|practice|company)$/i],
];

const field = (value: string, source: IntakeField["source"], quote: string, sure: boolean) => ({
  value: value.trim(),
  source,
  quote: quote.trim(),
  sure,
});

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Any written date as DD/MM/YYYY, or an empty string. */
export function dateIn(text: string): string {
  const slash = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/.exec(text);
  if (slash) return `${slash[1]?.padStart(2, "0")}/${slash[2]?.padStart(2, "0")}/${slash[3]}`;
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const words = /\b(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]{3,9})\.?,? (\d{4})\b/.exec(text);
  const month = words ? MONTHS.indexOf((words[2] ?? "").slice(0, 3).toLowerCase()) : -1;
  return words && month >= 0
    ? `${words[1]?.padStart(2, "0")}/${String(month + 1).padStart(2, "0")}/${words[3]}`
    : "";
}

const PHONE = /(?:\+61\s?|0)[2-478](?:[\s-]?\d){8}\b/;

/** What the rules can find on their own. */
export function readByRules(
  src: ReadSource,
  from: { name: string; email: string },
  subject: string,
): IntakeFields {
  const out: IntakeFields = {};
  const put = (key: FieldKey, f: IntakeField) => {
    if (f.value && !out[key]) out[key] = f;
  };
  const cut = signatureAt(src.email);
  const body = src.email.slice(0, cut);
  const signature = src.email.slice(cut);
  const parts: { text: string; source: IntakeField["source"] }[] = [
    ...src.letters.map((l) => ({ text: l.text, source: "letter" as const })),
    { text: body, source: "email" },
  ];

  const putName = (name: string, source: IntakeField["source"], quote: string, sure: boolean) => {
    const words = name
      .replace(/\(.*?\)/g, "")
      .trim()
      .split(/\s+/);
    if (words.length < 2) return;
    put("first", field(words[0] ?? "", source, quote, sure));
    put("last", field(words.slice(1).join(" "), source, quote, sure));
  };

  for (const { text, source } of parts) {
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*[-•*]?\s*([^:]{2,32}):\s*(\S.*)$/.exec(line);
      if (!m) continue;
      const label = (m[1] ?? "").trim();
      const value = (m[2] ?? "").trim();
      const hit = LABELS.find(([, re]) => re.test(label));
      if (!hit) continue;
      if ((hit[0] as string) === "name") putName(value, source, line, true);
      else if (hit[0] === "dob") put("dob", field(dateIn(value), source, line, true));
      else if (hit[0] === "contactPhone")
        put("contactPhone", field(PHONE.exec(value)?.[0] ?? "", source, line, true));
      else if (hit[0] === "street") {
        const a = /^(.*?),\s*([A-Za-z' ]+?),?(?:\s+QLD)?\s*(\d{4})?$/.exec(value);
        put("street", field(a?.[1] ?? value, source, line, true));
        if (a?.[2]) put("suburb", field(a[2].replace(/\s+QLD$/i, ""), source, line, true));
        if (a?.[3]) put("postcode", field(a[3], source, line, true));
      } else if (hit[0] === "contactName") {
        const c = /^([^,(]+)[,(]?\s*([A-Za-z ]+)?\)?/.exec(value);
        put("contactName", field(c?.[1] ?? value, source, line, true));
        const relation = c?.[2] ?? (/^(mother|father)/i.exec(label)?.[1] || "");
        put("contactRelation", field(relation.toLowerCase(), source, line, true));
        put("contactPhone", field(PHONE.exec(value)?.[0] ?? "", source, line, true));
      } else put(hit[0], field(value, source, line, true));
    }
    const born = /\b(?:d\.?o\.?b\.?|date of birth|born(?: on)?)[:\s]*([^\n]{6,24})/i.exec(text);
    if (born) put("dob", field(dateIn(born[1] ?? ""), source, born[0], true));
    const ndis = /\bNDIS[^\n\d]{0,24}(\d{3}\s?\d{3}\s?\d{3})\b/i.exec(text);
    if (ndis) put("fundingRef", field(ndis[1] ?? "", source, ndis[0], true));
    const medicare = /\bmedicare[^\n\d]{0,16}(\d{4}\s?\d{5}\s?\d(?:\s?\d)?)\b/i.exec(text);
    if (medicare) put("medicare", field(medicare[1] ?? "", source, medicare[0], true));
    for (const [re, program] of FUNDING) {
      const m = re.exec(text);
      if (m) {
        put("program", field(program, source, m[0], false));
        break;
      }
    }
    const therapies = THERAPY.flatMap(([re, d]) => {
      const m = re.exec(text);
      return m ? [{ d, quote: m[0] }] : [];
    });
    if (therapies.length)
      put(
        "services",
        field(therapies.map((t) => t.d).join(", "), source, therapies[0]?.quote ?? "", false),
      );
    const urgent = /\b(urgent(?:ly)?|as soon as possible|asap)\b/i.exec(text);
    if (urgent) put("urgency", field("Urgent", source, urgent[0], false));
    const referring =
      /\b(?:refer(?:ring|ral for|ral of)?|referral:?)\s+(?:my (?:patient|client|son|daughter|mother|father),?\s+)?([A-Z][a-z'-]+ [A-Z][A-Za-z'-]+)/.exec(
        text,
      );
    if (referring) putName(referring[1] ?? "", source, referring[0], false);
  }
  const inSubject = /(?:referral|referring)\W+(?:for\s+)?([A-Z][a-z'-]+ [A-Z][A-Za-z'-]+)/.exec(
    subject,
  );
  if (inSubject) putName(inSubject[1] ?? "", "email", inSubject[1] ?? "", false);

  const lines = signature
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(1);
  const signed = lines[0] && /^[A-Z][A-Za-z.' -]{2,40}$/.test(lines[0]) ? lines[0] : "";
  put("referrerName", field(signed, "signature", signed, true));
  put("referrerName", field(from.name, "email", "", !!from.name));
  put("referrerEmail", field(from.email, "email", "", true));
  const phone = PHONE.exec(signature)?.[0] ?? "";
  put("referrerPhone", field(phone, "signature", phone, true));
  for (const [re, type] of REFERRER) {
    const m = re.exec(signature) ?? re.exec(body);
    if (m) {
      put("referrerType", field(type, re.test(signature) ? "signature" : "email", m[0], false));
      break;
    }
  }
  const org = lines.slice(1).find((l) => !/@|\d{4}|www\./i.test(l) && l !== signed);
  if (org) put("referrerOrg", field(org, "signature", org, false));
  return out;
}

const flat = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** Where these words are, or null when they aren't in the email or its letters. */
export function sourceOf(quote: string, src: ReadSource): IntakeField["source"] {
  const q = flat(quote);
  if (q.length < 2) return null;
  if (src.letters.some((l) => flat(l.text).includes(q))) return "letter";
  if (!flat(src.email).includes(q)) return null;
  return flat(src.email.slice(signatureAt(src.email))).includes(q) ? "signature" : "email";
}

/**
 * Keeps an AI answer only as far as it can be traced: words that aren't in the email or letters
 * are dropped, and a value that isn't written there as it stands is marked to check.
 */
export function tidyAnswers(
  answers: { key: string; value: string; quote: string; sure: boolean }[],
  src: ReadSource,
): IntakeFields {
  const out: IntakeFields = {};
  for (const a of answers) {
    const key = FIELD_KEYS.find((k) => k === a.key);
    if (!key || !a.value.trim()) continue;
    const source = sourceOf(a.quote, src);
    if (!source) continue;
    let value = a.value.trim();
    if (key === "dob") value = dateIn(value);
    if (key === "program" && !isProgram(value)) continue;
    if (key === "services") value = servicesIn(value).join(", ");
    if (!value) continue;
    const written = flat(a.quote).includes(flat(value));
    const worked = key === "program" || key === "services" || key === "dob";
    out[key] = field(value, source, a.quote, a.sure && (written || worked));
  }
  return out;
}

/** AI answers first, then anything only the rules found. */
export function combine(ai: IntakeFields, rules: IntakeFields): IntakeFields {
  return { ...rules, ...ai };
}

export function answersFrom(fields: IntakeFields) {
  const a = blankAnswers();
  for (const k of FIELD_KEYS) a[k] = fields[k]?.value ?? "";
  return a;
}

/** The text cut into pieces, with the words an answer came from marked by their field. */
export function highlight(text: string, fields: IntakeFields) {
  const marks: { from: number; to: number; key: FieldKey }[] = [];
  for (const k of FIELD_KEYS) {
    const quote = fields[k]?.quote;
    if (!quote || quote.length < 2) continue;
    const pattern = quote
      .split(/\s+/)
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("\\s+");
    const m = new RegExp(pattern, "i").exec(text);
    if (m) marks.push({ from: m.index, to: m.index + m[0].length, key: k });
  }
  marks.sort((a, b) => a.from - b.from || b.to - a.to);
  const out: { text: string; key: FieldKey | null }[] = [];
  let at = 0;
  for (const m of marks) {
    if (m.from < at) continue;
    if (m.from > at) out.push({ text: text.slice(at, m.from), key: null });
    out.push({ text: text.slice(m.from, m.to), key: m.key });
    at = m.to;
  }
  if (at < text.length) out.push({ text: text.slice(at), key: null });
  return out;
}
