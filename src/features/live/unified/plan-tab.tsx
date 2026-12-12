"use client";

import { ArrowLeft, Plus } from "lucide-react";
import { useState } from "react";
import { Signature } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import { planPaper } from "@/lib/live/plan-paper";
import type { PlanFullDto } from "@/lib/live/tplan";
import { when } from "../ops-bits";
import { UCard, note } from "./bits";
import { useUnified } from "./context";
import { isDraft } from "./plan-bits";
import { EditPlanButton } from "./plan-edit-button";
import { PlanEditor } from "./plan-editor";
import { PlanPdfLink, PlanSummary } from "./plan-summary";
import { PaperView } from "./report-document";

export function PlanTab() {
  const { a, plan, planLoading, planReport, reload, go } = useUnified();
  const [busy, setBusy] = useState(false);
  if (!a.signed)
    return (
      <p className={note}>
        Sign the assessment report first. The treatment plan builds on its findings.{" "}
        <button
          type="button"
          className="cursor-pointer font-semibold text-accent hover:underline"
          onClick={() => go("report", "rp-sign")}
        >
          Go to the report
        </button>
      </p>
    );
  if (a.planId && (planLoading || !plan))
    return (
      <div className="h-64 animate-pulse rounded-card bg-sunken" aria-label="Loading the plan" />
    );
  if (!plan)
    return (
      <UCard
        title="Start the treatment plan"
        sub="A draft plan, built from this assessment. Nothing is active until you and the patient agree it and you sign."
      >
        <Button
          variant="primary"
          // A signed report is locked (canEdit is false), but its therapist still starts the plan.
          disabled={busy || !(a.canEdit || a.canReopen)}
          onClick={async () => {
            setBusy(true);
            try {
              await api("/api/care/plans", { body: { clientId: a.clientId, needId: a.needId } });
              toast("Draft plan started");
              reload();
            } catch (e) {
              toast("Couldn't start the plan", {
                tone: "error",
                detail: e instanceof Error ? e.message : "",
              });
            }
            setBusy(false);
          }}
        >
          <Plus className="size-4" aria-hidden="true" /> Start the plan
        </Button>
      </UCard>
    );
  if (planReport) return <PlanReport p={plan} />;
  return isDraft(plan) ? <PlanEditor key={plan.id} p={plan} /> : <PlanSummary p={plan} />;
}

/** The plan as a document, with the way back and the PDF over it. */
function PlanReport({ p }: { p: PlanFullDto }) {
  const { setPlanReport } = useUnified();
  return (
    <UCard
      title="Treatment plan report"
      sub={
        isDraft(p)
          ? "Built from the plan. Red text shows what is still to write."
          : `Version ${p.version}, as signed.`
      }
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => setPlanReport(false)}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to the plan
          </Button>
          <PlanPdfLink p={p} />
          <EditPlanButton p={p} />
        </div>
      }
    >
      <PlanPaper p={p} />
    </UCard>
  );
}

/** The plan as the finished document, in the report's paper layout. */
function PlanPaper({ p }: { p: PlanFullDto }) {
  const { a } = useUnified();
  const paper = planPaper(p, a.profile.dateOfBirth);
  const cell = "border border-ink-700 px-1.5 py-1 align-top";
  const goals =
    paper.goals.length > 0 ? (
      <div className="flex flex-col gap-4">
        {paper.goals.map((g) => (
          <table key={g.n} className="w-full border-collapse text-small">
            <thead>
              <tr>
                <th colSpan={2} className={cn(cell, "bg-sunken text-left font-semibold")}>
                  Goal {g.n}: {g.title}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={cn(cell, "w-1/4 text-left font-normal")}>
                  Goal
                </th>
                <td className={cn(cell, "font-semibold")}>{g.description}</td>
              </tr>
              {g.change && (
                <tr>
                  <th scope="row" className={cn(cell, "text-left font-normal")}>
                    Baseline and target
                  </th>
                  <td className={cn(cell, "font-semibold")}>{g.change}</td>
                </tr>
              )}
              {g.timeframe && (
                <tr>
                  <th scope="row" className={cn(cell, "text-left font-normal")}>
                    Timeframe
                  </th>
                  <td className={cn(cell, "font-semibold")}>Within {g.timeframe}</td>
                </tr>
              )}
              {g.levels.length > 0 && (
                <tr>
                  <th scope="row" className={cn(cell, "text-left font-normal")}>
                    Goal attainment levels
                  </th>
                  <td className={cn(cell, "font-semibold")}>
                    {g.levels.map((l) => (
                      <span key={l.level} className="block">
                        <span className="inline-block w-8 tabular-nums">{l.level}</span> {l.text}
                      </span>
                    ))}
                  </td>
                </tr>
              )}
              <tr>
                <th scope="row" className={cn(cell, "text-left font-normal")}>
                  Interventions
                </th>
                <td className={cn(cell, "font-semibold")}>
                  {g.interventions.join(", ") || (
                    <span className="font-normal text-over">Choose the interventions</span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        ))}
      </div>
    ) : undefined;
  return (
    <PaperView paper={paper} tables={goals ? { goals } : {}}>
      {p.signed && (
        <div className="mt-10">
          <Signature
            name={p.signed.by}
            role={p.discipline}
            when={when(p.signed.at)}
            label="Plan signed"
          />
        </div>
      )}
    </PaperView>
  );
}
