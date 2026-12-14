"use client";

import { useState } from "react";
import { useAiEnabled } from "@/components/ai/ai-switch";
import { AiDraft } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/live/client";
import { shortDay } from "./today/dates";
import type { Briefing } from "./visit-sheet";

/** AI's brief where there is one; otherwise the same records, listed by rule. */
export function VisitBrief({
  visitId,
  briefing,
  loading,
  onDrafted,
}: {
  visitId: string;
  briefing: Briefing | undefined;
  loading: boolean;
  onDrafted: () => void;
}) {
  const ai = useAiEnabled();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function draft() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/visits/${visitId}/ai-briefing`, { method: "POST" });
      onDrafted();
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI isn't available.");
    } finally {
      setBusy(false);
    }
  }

  if (!briefing) {
    return loading ? (
      <div className="mt-3 h-20 animate-pulse rounded-control bg-sunken motion-reduce:animate-none" />
    ) : null;
  }
  if (ai && briefing.ai) {
    return (
      <div className="mt-3">
        <AiDraft label="AI brief" meta="from plan and signed notes · check before the visit">
          <p className="text-small text-ink-900">
            {briefing.ai.points.map((p) => p.text).join(" ")}
          </p>
        </AiDraft>
      </div>
    );
  }
  const goals = briefing.plan?.goals.map((g) => g.description).slice(0, 3) ?? [];
  return (
    <div className="mt-3 rounded-control border border-border bg-sunken px-4 py-3 text-small text-ink-900">
      <p>
        <span className="font-semibold">Last visit: </span>
        {briefing.lastVisit
          ? `${shortDay(briefing.lastVisit.at)} · ${briefing.lastVisit.plan || briefing.lastVisit.summary || "no note yet"}`
          : "none with you yet."}
      </p>
      <p className="mt-0.5">
        <span className="font-semibold">Goals: </span>
        {goals.length ? goals.join(" · ") : "no active plan."}
      </p>
      {ai && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={draft} loading={busy}>
            Draft brief
          </Button>
          {error && (
            <span role="alert" className="text-caption text-over">
              {error}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
