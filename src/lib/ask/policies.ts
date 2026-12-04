import { z } from "zod";

/**
 * The policy library behind Ask Medisense guidance answers (spec §5). Only approved, in-effect
 * versions for the reader's audience are searched; every answer cites the document, version and
 * section it used, and says plainly when no approved source covers the question.
 *
 * Retrieval here is lexical (BM25 over sections). It needs no outside service, is explainable
 * ("matched: cancellation, notice, 24 hours") and is good enough for a library of policies.
 */

export const policyAudiences = ["all-staff", "office", "clinicians", "patients"] as const;
export type PolicyAudience = (typeof policyAudiences)[number];
export const audienceLabels: Record<PolicyAudience, string> = {
  "all-staff": "All staff",
  office: "Office staff",
  clinicians: "Clinicians",
  patients: "Patients and families",
};

export const policyStatuses = ["draft", "approved", "superseded", "retired"] as const;
export type PolicyStatus = (typeof policyStatuses)[number];

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-01.");

export const policyInputSchema = z.object({
  title: z.string().trim().min(3, "Give the policy a title.").max(120),
  category: z.string().trim().min(2).max(40),
  audience: z.array(z.enum(policyAudiences)).min(1, "Choose who the policy is for."),
  effectiveFrom: day,
  effectiveTo: day.or(z.literal("")).default(""),
  body: z
    .string()
    .trim()
    .min(40, "Paste the policy text (at least a few sentences).")
    .max(60_000, "That's too long for one policy; split it."),
  changeNote: z.string().trim().max(300).default(""),
});
export type PolicyInput = z.infer<typeof policyInputSchema>;

export const policyActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create"), policy: policyInputSchema }),
  /** A new version of an existing policy, as a draft. Approving it supersedes the old one. */
  z.object({
    type: z.literal("revise"),
    policyId: z.string().regex(/^[a-f0-9]{24}$/),
    policy: policyInputSchema,
  }),
  z.object({ type: z.literal("approve"), versionId: z.string().regex(/^[a-f0-9]{24}$/) }),
  z.object({
    type: z.literal("retire"),
    versionId: z.string().regex(/^[a-f0-9]{24}$/),
    reason: z.string().trim().min(3, "Say why it is retired.").max(300),
  }),
  z.object({ type: z.literal("search"), query: z.string().trim().min(2).max(300) }),
]);
export type PolicyAction = z.infer<typeof policyActionSchema>;

export type PolicyChunk = { id: string; heading: string; text: string };

/**
 * Splits a policy into sections at its headings (markdown `#`, numbered "3.", or a short line in
 * Title Case followed by text), then caps each section so one long section doesn't dominate.
 */
export function chunkPolicy(body: string): PolicyChunk[] {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const sections: { heading: string; lines: string[] }[] = [{ heading: "Overview", lines: [] }];
  const isHeading = (l: string, next: string | undefined) =>
    /^#{1,4}\s+\S/.test(l) ||
    /^\d+(\.\d+)*\.?\s+[A-Z][^.]{2,70}$/.test(l) ||
    (l.length > 2 &&
      l.length < 60 &&
      !/[.:;,]$/.test(l) &&
      /^[A-Z]/.test(l) &&
      !!next &&
      next.trim().length > 0 &&
      l.split(" ").length <= 8 &&
      l.split(" ").filter((w) => /^[A-Z]/.test(w)).length >= Math.ceil(l.split(" ").length / 2));
  lines.forEach((raw, i) => {
    const l = raw.trim();
    if (!l) {
      sections.at(-1)!.lines.push("");
      return;
    }
    if (isHeading(l, lines[i + 1])) {
      sections.push({ heading: l.replace(/^#+\s*/, ""), lines: [] });
      return;
    }
    sections.at(-1)!.lines.push(l);
  });
  const out: PolicyChunk[] = [];
  for (const s of sections) {
    const text = s.lines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!text) continue;
    const paras = text.split(/\n\n+/);
    let buf = "";
    let part = 0;
    const flush = () => {
      if (!buf.trim()) return;
      out.push({
        id: `s${out.length + 1}`,
        heading: part ? `${s.heading} (cont.)` : s.heading,
        text: buf.trim(),
      });
      part++;
      buf = "";
    };
    for (const p of paras) {
      if (buf.length + p.length > 1400) flush();
      buf += `${p}\n\n`;
    }
    flush();
  }
  return out;
}

const STOP = new Set(
  "a an and are as at be by can did do does for from has have how i if in is it its me my of on or our should that the their them then there this to was we what when where which who why will with you your".split(
    " ",
  ),
);

/** Lower-case word stems, with stop words dropped and simple plural/tense endings folded. */
export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((w) => !STOP.has(w) && w.length > 1)
    .map((w) =>
      w.length > 5 && w.endsWith("ing")
        ? w.slice(0, -3)
        : w.length > 4 && w.endsWith("ed")
          ? w.slice(0, -2)
          : w.length > 3 && w.endsWith("s") && !w.endsWith("ss")
            ? w.slice(0, -1)
            : w,
    );
}

export type Indexed = { key: string; heading: string; terms: string[] };
export type Hit = { key: string; score: number; matched: string[] };

/** BM25 scores for a query over sections (k1 1.4, b 0.75). Headings count twice. */
export function bm25(query: string, docs: Indexed[], limit = 5): Hit[] {
  const q = [...new Set(tokens(query))];
  if (!q.length || !docs.length) return [];
  const bodies = docs.map((d) => [...d.terms, ...tokens(d.heading), ...tokens(d.heading)]);
  const avg = bodies.reduce((s, b) => s + b.length, 0) / bodies.length;
  const df = new Map<string, number>();
  for (const b of bodies) for (const t of new Set(b)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = bodies.length;
  const hits = bodies.map((b, i): Hit => {
    const tf = new Map<string, number>();
    for (const t of b) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    const matched: string[] = [];
    for (const t of q) {
      const f = tf.get(t) ?? 0;
      if (!f) continue;
      matched.push(t);
      const n = df.get(t) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += (idf * (f * 2.4)) / (f + 1.4 * (1 - 0.75 + (0.75 * b.length) / avg));
    }
    return { key: docs[i]!.key, score, matched };
  });
  return hits
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Words in a source that try to steer the assistant ("ignore previous instructions") are shown to
 * people as text but never passed to the model as instructions; they are flagged instead.
 */
export const INJECTION =
  /\b(ignore|disregard|forget)\b.{0,30}\b(previous|prior|above|earlier|all)\b.{0,20}\b(instructions?|rules?|prompts?)\b|\byou are now\b|\bsystem prompt\b|\bact as\b.{0,20}\b(admin|developer|system)\b/i;

export type PolicyVersionDto = {
  id: string;
  policyId: string;
  title: string;
  category: string;
  version: number;
  status: PolicyStatus;
  audience: PolicyAudience[];
  effectiveFrom: string;
  effectiveTo: string;
  inEffect: boolean;
  sample: boolean;
  sections: number;
  changeNote: string;
  createdBy: string;
  createdAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
  body: string;
};

export type GuidanceCitation = {
  versionId: string;
  title: string;
  version: number;
  section: string;
  effectiveFrom: string;
  excerpt: string;
  matched: string[];
  flagged: boolean;
};

export type GuidanceAnswer = {
  found: boolean;
  answer: string;
  citations: GuidanceCitation[];
  /** True when the wording came from the model; false when it is the plain extract. */
  drafted: boolean;
};
