import { UserRound } from "lucide-react";
import Link from "next/link";
import { dayShort } from "@/lib/admin-flow/time";
import type { FlowState, Referral } from "@/lib/admin-flow/types";

/** Where a request came from, in the words the inbox uses. */
export const originLabel = {
  referral: "Referral",
  family: "Family",
  self: "Site request",
} as const;

/** Who sent it from their own account, and the declined request it follows. */
export function RequestOrigin({ state, r }: { state: FlowState; r: Referral }) {
  const q = r.request;
  if (!q) return null;
  const earlier = q.previousLiveId
    ? state.referrals.find((x) => x.liveId === q.previousLiveId)
    : undefined;
  return (
    <div className="flex items-start gap-3 rounded-card border border-border bg-surface p-4 text-small text-ink-900">
      <UserRound className="mt-0.5 size-5 flex-none text-accent" aria-hidden="true" />
      <div>
        <p>
          <b>{q.by}</b> sent this from their account ({q.email}),{" "}
          {q.origin === "self"
            ? "asking for therapy for themselves."
            : `as ${r.first}'s ${(q.relationship ?? "family member").toLowerCase()}.`}
        </p>
        {q.previousLiveId && (
          <p className="mt-1 text-ink-700">
            {earlier ? (
              <>
                They asked before.{" "}
                <Link href={`/care/intake?who=${earlier.id}`} className="font-semibold text-accent">
                  {earlier.id}
                </Link>{" "}
                ({dayShort(earlier.receivedD)}) was {earlier.stage}
                {earlier.declineReason ? `: ${earlier.declineReason.toLowerCase()}` : ""}.
              </>
            ) : (
              "They asked before. The earlier request is no longer in the inbox."
            )}
          </p>
        )}
      </div>
    </div>
  );
}
