"use client";

import { ArrowRight, UserRoundSearch } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { toneTile } from "@/components/ui/page-title";
import { therapistOf } from "@/lib/admin-flow/derive";
import { cn } from "@/lib/cn";
import { Initials } from "./ui";
import { useFlow } from "./use-flow";

/** Names shown before the rest are counted, so this stays one row. */
const NAMED = 3;

/**
 * People approved but not matched yet, the same ones Matching lists. Worded as "ready to match"
 * because the figure above it, Needs a therapist, counts patient records instead.
 */
export function NeedTherapistStrip() {
  const { state } = useFlow();
  if (!state) return null;
  const waiting = state.referrals.filter((r) => r.stage === "ready");
  const offered = state.referrals.filter(
    (r) => r.stage === "matched" && r.offer?.status === "waiting",
  );
  if (waiting.length === 0 && offered.length === 0) return null;
  const first = offered[0];
  const more = waiting.length - NAMED;
  return (
    <section
      aria-label="Waiting in Matching"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-card border border-border bg-surface px-4 py-3"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-10 flex-none place-items-center rounded-control",
            toneTile.orange,
          )}
        >
          <UserRoundSearch className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-body font-semibold text-ink-900">
            {waiting.length === 0
              ? "Everyone approved has an offer out"
              : `${waiting.length} approved, ready to match`}
          </h2>
          <p className="text-small text-ink-500">
            {!first
              ? "No offers out yet"
              : offered.length > 1
                ? `${offered.length} offers waiting for an answer`
                : `${first.first} ${first.last} is offered to ${therapistOf(state, first.offer?.therapistId)?.name ?? "a therapist"}`}
          </p>
        </div>
      </div>
      {waiting.length > 0 && (
        <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-2 max-sm:basis-full">
          {waiting.slice(0, NAMED).map((r) => (
            <li key={r.id}>
              <Link
                href={`/care/intake/matching?who=${r.id}`}
                className="inline-flex min-h-9 items-center gap-2 rounded-full border border-border py-1 pr-3 pl-1.5 text-small font-medium text-ink-900 hover:border-accent hover:bg-accent-tint hover:no-underline"
              >
                <Initials name={`${r.first} ${r.last}`} size="sm" />
                {r.first} {r.last}
              </Link>
            </li>
          ))}
          {more > 0 && (
            <li>
              <Link
                href="/care/intake/matching"
                aria-label={`${more} more in Matching`}
                className="inline-flex min-h-9 items-center rounded-full bg-sunken px-3 text-small font-medium text-ink-700 hover:bg-accent-tint hover:no-underline"
              >
                +{more}
              </Link>
            </li>
          )}
        </ul>
      )}
      <ButtonLink size="sm" href="/care/intake/matching" className="ml-auto">
        Open Matching
        <ArrowRight className="size-4" aria-hidden="true" />
      </ButtonLink>
    </section>
  );
}
