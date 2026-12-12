"use client";

import { episodeFacts, readNotes, reviewGoals } from "@/lib/live/review-paper";
import type { PlanFullDto } from "@/lib/live/tplan";
import { useUnified } from "./context";

/**
 * What the review still needs. Only the outcome, the confirmation and (before a discharge) a final
 * score for every goal stop the signature, the same three the server checks; the rest is a reminder.
 */
export function useReviewChecks(p: PlanFullDto) {
  const { review: r, sessions } = useUnified();
  const notes = readNotes(r.comments);
  const goals = reviewGoals(p);
  const leaving = r.outcome === "Discharge";
  const { attended, unsigned } = episodeFacts(p, sessions);
  const unscored = goals.filter((g) => r.rescore[g.id]?.p === undefined).length;
  const checks = [
    {
      name: leaving ? "Outcome and reason" : "Outcome of the review",
      ok: Boolean(r.outcome) && (!leaving || Boolean(notes.reason)),
      blocks: !r.outcome,
      anchor: "pr-review",
    },
    {
      name: unsigned
        ? `${unsigned} session note${unsigned === 1 ? "" : "s"} to sign`
        : `All ${attended} sessions signed`,
      ok: attended > 0 && !unsigned,
      blocks: false,
      anchor: "pr-advice",
    },
    {
      name: "Final result for every goal",
      ok: goals.length > 0 && !unscored,
      blocks: leaving && unscored > 0,
      anchor: "pr-goals",
    },
    {
      name: "Home program",
      ok: p.ot.homeProgram.length > 0,
      blocks: false,
      anchor: "pr-home",
    },
    {
      name: leaving ? "Recommendations" : "Comments",
      ok: Boolean(notes.advice.trim()),
      blocks: false,
      anchor: "pr-advice",
    },
    {
      name: "Reviewed with the patient",
      ok: r.confirm,
      blocks: !r.confirm,
      anchor: "pr-sign",
    },
  ];
  return { checks, required: checks.filter((c) => c.blocks) };
}
