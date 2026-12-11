"use client";

import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { useResource } from "@/lib/live/client";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { ErrorNote, LiveBadge, Skeleton } from "../bits";
import {
  SessionPlan,
  SessionSteps,
  WaitingNote,
  stepFor,
  useSessionRecord,
  type StepId,
} from "./sessions-tab";
import { useOutboxFailures } from "./use-queued";

/**
 * One session on its own page, in the same four-step window the assessment's Sessions tab opens
 * (Check in, Record, Note, Goals), so a visit looks the same wherever it is opened from.
 */
export function SessionPage({
  id,
  base,
}: {
  id: string;
  base: "/therapist/sessions" | "/care/sessions";
}) {
  // The plan is known only once the session loads, so its refresh is looked up when needed.
  const refreshPlan = useRef<() => void>(() => undefined);
  const after = useCallback(() => refreshPlan.current(), []);
  const { s: session, error, loading, reload, post } = useSessionRecord(id, after);
  const planId = session?.planId ?? null;
  const planUrl = planId ? `/api/care/plans/${planId}` : null;
  const plan = useResource<{ plan: PlanFullDto }>(planUrl, (e) => e.type === "care");
  const rows = useResource<{ sessions: PlanSessionRow[] }>(
    planUrl ? `${planUrl}/sessions` : null,
    (e) => e.type === "care",
  );
  const [picked, setPicked] = useState<StepId | null>(null);
  const { reload: reloadPlanRes } = plan;
  const { reload: reloadRows } = rows;
  const reloadPlan = useCallback(() => {
    reloadPlanRes();
    reloadRows();
  }, [reloadPlanRes, reloadRows]);
  useEffect(() => {
    refreshPlan.current = reloadPlan;
  }, [reloadPlan]);
  useOutboxFailures();
  if (error && !session) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !session) return <Skeleton className="h-[760px]" />;
  const s = session;
  const row = rows.data?.sessions.find((r) => r.id === s.id) ?? null;
  return (
    <>
      <PageHeader
        eyebrow="Live care"
        leading={
          <ButtonLink size="sm" variant="ghost" href={base}>
            <ArrowLeft className="size-3.5" aria-hidden="true" />{" "}
            {base === "/therapist/sessions" ? "My sessions" : "Sessions"}
          </ButtonLink>
        }
        title={s.participant}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>
              {s.mode} · {s.discipline}
            </span>
            <span className="font-mono">{s.ref}</span>
          </span>
        }
        actions={
          <>
            <ButtonLink size="sm" variant="ghost" href={`${base}/${id}?view=full`}>
              Full record
            </ButtonLink>
            <LiveBadge />
          </>
        }
      />
      <section className="rounded-card border border-border bg-surface p-6">
        <SessionPlan.Provider value={{ goals: plan.data?.plan.goals ?? [], reload: reloadPlan }}>
          <WaitingNote />
          <SessionSteps
            s={s}
            step={picked ?? stepFor(s)}
            go={setPicked}
            post={post}
            recording={row?.recording ?? "Off"}
            onRecording={() => {
              reload();
              reloadPlan();
            }}
          />
        </SessionPlan.Provider>
      </section>
    </>
  );
}
