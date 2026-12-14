"use client";

import { episodeFacts, readNotes } from "@/lib/live/review-paper";
import { reviewedGoals, signingChecks } from "@/lib/live/review-measure";
import type { PlanFullDto } from "@/lib/live/tplan";
import { useUnified } from "./context";

/** What the review still needs, on the same rules the server signs by. */
export function useReviewChecks(p: PlanFullDto) {
  const { review: r, sessions } = useUnified();
  const checks = signingChecks(r, reviewedGoals(p, r, sessions), {
    unsigned: episodeFacts(p, sessions).unsigned,
    leaving: readNotes(r.comments).reason,
    person: p.participant.split(" ")[0] ?? p.participant,
  });
  return { checks, required: checks.filter((c) => !c.ok) };
}
