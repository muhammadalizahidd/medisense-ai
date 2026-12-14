"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useResource } from "@/lib/live/client";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import { ErrorNote, LiveBadge, Skeleton } from "../bits";
import { SessionPlan, type StepId } from "./session-shared";
import { SessionSteps, sessionNumber, stepFor, useSessionRecord } from "./sessions-tab";
import { useOutboxFailures } from "./use-queued";

/**
 * One session on its own page, in four steps
 * (Check in, Record, Goals, Note and sign), so a visit looks the same wherever it is opened from.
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
  const { s: session, error, loading, reload, post, savedAt } = useSessionRecord(id, after);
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
  const router = useRouter();
  useEffect(() => router.prefetch(base), [router, base]);
  if (error && !session) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !session) return <Skeleton className="h-[760px]" />;
  const s = session;
  const row = rows.data?.sessions.find((r) => r.id === s.id) ?? null;
  const number = sessionNumber(
    s.id,
    rows.data?.sessions ?? [],
    plan.data?.plan.ot.sessions ?? null,
  );
  return (
    <>
      <header className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          href={base}
          className="inline-flex items-center gap-1.5 text-small font-semibold text-accent hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {base === "/therapist/sessions" ? "My sessions" : "Sessions"}
        </Link>
        <h1 className="text-h2 font-bold text-ink-900">{s.participant}</h1>
        <p className="min-w-0 flex-1 text-small text-ink-500 max-sm:basis-full">
          {[s.mode === "Home" ? "Home visit" : s.mode, s.discipline, number]
            .filter(Boolean)
            .join(" · ")}{" "}
          <span className="ml-2 font-mono">{s.ref}</span>
        </p>
        <div className="flex items-center gap-4">
          <Link
            href={`${base}/${id}?view=full`}
            className="text-small font-semibold text-accent hover:underline"
          >
            Full record
          </Link>
          <LiveBadge />
        </div>
      </header>
      <section className="rounded-card border border-border bg-surface p-6">
        <SessionPlan.Provider
          value={{
            goals: plan.data?.plan.goals ?? [],
            sessions: rows.data?.sessions ?? [],
            interventions: [...new Set((plan.data?.plan.interventions ?? []).map((x) => x.name))],
            active: ["Active", "Under Review"].includes(plan.data?.plan.state ?? ""),
            reload: reloadPlan,
          }}
        >
          <SessionSteps
            s={s}
            step={picked ?? stepFor(s)}
            go={setPicked}
            post={post}
            savedAt={savedAt}
            recording={row?.recording ?? "Off"}
            onRecording={() => {
              reload();
              reloadPlan();
            }}
            onFinished={() => router.push(base)}
          />
        </SessionPlan.Provider>
      </section>
    </>
  );
}
