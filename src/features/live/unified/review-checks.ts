"use client";

import { readNotes } from "@/lib/live/review-paper";
import { signingChecks } from "@/lib/live/review-measure";
import { useUnified } from "./context";

/** What the review still needs, on the same rules the server signs by. */
export function useReviewChecks() {
  const { review: r } = useUnified();
  const checks = signingChecks({
    comments: readNotes(r.comments).advice,
    leaving: r.outcome === "Discharge",
  });
  return { checks, required: checks.filter((c) => !c.ok) };
}
