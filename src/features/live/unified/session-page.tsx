"use client";

import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { useResource } from "@/lib/live/client";
import type { SessionFull } from "@/lib/live/sessions";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { ErrorNote, LiveBadge, Skeleton } from "../bits";
import { ops } from "../ops-bits";
import { SessionPlan, SessionSteps, stepFor, type StepId } from "./sessions-tab";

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
  const url = `/api/care/sessions/${id}`;
  const { data, error, loading, reload } = useResource<{ session: SessionFull }>(
    url,
    (e) => e.type === "care",
  );
  const planId = data?.session.planId ?? null;
  const planUrl = planId ? `/api/care/plans/${planId}` : null;
  const plan = useResource<{ plan: PlanFullDto }>(planUrl, (e) => e.type === "care");
  const rows = useResource<{ sessions: PlanSessionRow[] }>(
    planUrl ? `${planUrl}/sessions` : null,
    (e) => e.type === "care",
  );
  const [picked, setPicked] = useState<StepId | null>(null);
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data) return <Skeleton className="h-[760px]" />;
  const s = data.session;
  const reloadPlan = () => {
    plan.reload();
    rows.reload();
  };
  const post = async (body: unknown, ok: string) => {
    const res = await ops(url, body, ok);
    reload();
    reloadPlan();
    return Boolean(res);
  };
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
