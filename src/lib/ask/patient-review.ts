import { z } from "zod";

/**
 * Patient AI Review (spec §8, OT pilot). The evidence packet is assembled by code from signed
 * records; the model only drafts from it and must cite evidence IDs. The treating therapist edits
 * and signs; a signed version never changes. Goal changes are suggestions, made on the plan.
 */

export type EvidenceItem = {
  id: string;
  kind: "assessment" | "goal" | "session" | "attendance" | "precaution" | "plan";
  label: string;
  date: string | null;
  text: string;
  href: string;
};

export type EvidencePacket = {
  builtAt: string;
  patient: { id: string; name: string; mrn: string; age: string | null };
  service: { needId: string; support: string; discipline: string; therapist: string };
  period: { from: string; to: string };
  items: EvidenceItem[];
  /** What the packet couldn't include, said plainly. */
  gaps: string[];
};

export const reviewSectionKeys = ["summary", "goals", "attendance", "recommendations"] as const;
export type ReviewSectionKey = (typeof reviewSectionKeys)[number];
export const reviewSectionLabels: Record<ReviewSectionKey, string> = {
  summary: "Summary",
  goals: "Progress towards goals",
  attendance: "Attendance and engagement",
  recommendations: "Recommendations",
};

export type GoalSuggestion = {
  goalId: string;
  goal: string;
  suggestion: string;
  evidence: string[];
};

export type ReviewVersionDto = {
  id: string;
  version: number;
  status: "draft" | "signed" | "superseded";
  sections: Record<ReviewSectionKey, string>;
  goalSuggestions: GoalSuggestion[];
  aiDrafted: boolean;
  /** Evidence IDs the draft cites that aren't in the packet: a warning, never hidden. */
  unknownCitations: string[];
  evidence: EvidencePacket;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  signed: { byName: string; at: string } | null;
  amendReason: string;
};

export type ReviewOverviewDto = {
  pilot: boolean;
  pilotNote: string;
  canWrite: boolean;
  services: { needId: string; support: string; discipline: string }[];
  needId: string | null;
  evidence: EvidencePacket | null;
  versions: ReviewVersionDto[];
};

const sections = z.object({
  summary: z.string().max(6000),
  goals: z.string().max(8000),
  attendance: z.string().max(3000),
  recommendations: z.string().max(4000),
});

export const reviewActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("draft"), needId: z.string().max(60) }),
  z.object({ type: z.literal("blank"), needId: z.string().max(60) }),
  z.object({ type: z.literal("save"), versionId: z.string().regex(/^[a-f0-9]{24}$/), sections }),
  z.object({
    type: z.literal("sign"),
    versionId: z.string().regex(/^[a-f0-9]{24}$/),
    confirm: z.literal(true, "Confirm you've read and checked the review."),
  }),
  z.object({
    type: z.literal("amend"),
    versionId: z.string().regex(/^[a-f0-9]{24}$/),
    reason: z.string().trim().min(5, "Say why it is being amended.").max(300),
  }),
]);
export type ReviewAction = z.infer<typeof reviewActionSchema>;

/** The evidence IDs a text cites, like [E3]. */
export const citedIds = (text: string) => [...new Set(text.match(/\bE\d{1,3}\b/g) ?? [])];
