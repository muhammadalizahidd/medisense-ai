"use client";

import { ArrowRight, UserRoundSearch } from "lucide-react";
import Link from "next/link";
import { therapistOf } from "@/lib/admin-flow/derive";
import { useFlow } from "./use-flow";

/**
 * Accepted referrals become patients with "Needs a therapist". The Patients page shows the same
 * people Matching counts as Needs a therapist, so the two numbers always agree.
 */
export function NeedTherapistStrip() {
  const { state } = useFlow();
  if (!state) return null;
  const waiting = state.referrals.filter((r) => r.stage === "ready");
  const offered = state.referrals.filter(
    (r) => r.stage === "matched" && r.offer?.status === "waiting",
  );
  if (waiting.length === 0 && offered.length === 0) return null;
  return (
    <section className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-card border border-border bg-surface px-5 py-3.5 text-small">
      <span className="flex items-center gap-2 font-semibold text-ink-900">
        <UserRoundSearch className="size-4 text-healthy" aria-hidden="true" />
        Need a therapist · {waiting.length}
      </span>
      <span className="flex flex-wrap gap-x-3 gap-y-1 text-ink-700">
        {waiting.map((r) => (
          <Link key={r.id} href={`/care/intake/matching?who=${r.id}`} className="font-semibold">
            {r.first} {r.last}
          </Link>
        ))}
      </span>
      {offered.length > 0 && (
        <span className="text-ink-500">
          Offer out:{" "}
          {offered
            .map(
              (r) =>
                `${r.first} ${r.last} with ${therapistOf(state, r.offer?.therapistId)?.name ?? "a therapist"}`,
            )
            .join(", ")}
        </span>
      )}
      <Link
        href="/care/intake/matching"
        className="ml-auto inline-flex items-center gap-1 font-semibold"
      >
        Open Matching
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
