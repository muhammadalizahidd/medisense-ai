"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { api, useResource } from "@/lib/live/client";
import { timeOfDay } from "@/lib/live/time";

export type PrecautionState = {
  precaution: string | null;
  read: { at: string; byName: string } | null;
};

/** Whether this visit's precaution still has to be read before it can start. */
export function usePrecaution(visitId: string | null) {
  const r = useResource<PrecautionState>(visitId ? `/api/visits/${visitId}/safety-read` : null);
  const blocking = Boolean(r.data?.precaution && !r.data.read);
  return { ...r, blocking };
}

/**
 * The patient's precaution as the high-contrast callout (design rule §11), with the one action
 * that records it was read. Starting the visit is refused on the server until it is.
 */
export function PrecautionRead({
  visitId,
  state,
  onRead,
  className,
}: {
  visitId: string;
  state: PrecautionState | undefined;
  onRead: () => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!state?.precaution) return null;
  const read = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/visits/${visitId}/safety-read`, { method: "POST" });
      onRead();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      role="note"
      className={cn("rounded-card border border-over bg-over-bg p-4 text-small", className)}
    >
      <p className="flex items-center gap-2 font-bold text-over">
        <TriangleAlert className="size-4 flex-none" aria-hidden="true" />
        Precaution
      </p>
      <p className="mt-1.5 text-ink-900">{state.precaution}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {state.read ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-healthy">
            <Check className="size-4" aria-hidden="true" />
            Read by {state.read.byName} at {timeOfDay(state.read.at)}
          </span>
        ) : (
          <>
            <Button variant="primary" size="sm" disabled={busy} onClick={read}>
              I have read the precaution
            </Button>
            <span className="text-ink-700">Needed before this visit can start.</span>
          </>
        )}
        {error && (
          <span role="alert" className="text-over">
            {error}
          </span>
        )}
      </div>
    </div>
  );
}
