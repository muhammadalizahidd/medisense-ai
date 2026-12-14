"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { StepStrip } from "@/components/care/step-strip";
import { Button } from "@/components/ui/button";
import { activeSections, sectionProgress } from "@/lib/live/ot-flow";
import { useUnified } from "./context";
import { stepIds, stepTab, type StepId } from "./places";

const titles: Record<StepId, string> = {
  areas: "Choose areas",
  assess: "Assess",
  interpret: "Interpretation",
  sign: "Report & sign",
};

/** The four steps of the assessment. Any of them opens at any time; a tick means it's complete. */
export function StepCards({ step }: { step: StepId }) {
  const { a, f, go } = useUnified();
  const asked = activeSections(f).map((id) => sectionProgress(id, f));
  const done = asked.reduce((n, x) => n + x.done, 0);
  const total = asked.reduce((n, x) => n + x.total, 0);
  const areas = f.scenarios.length;
  const state: Record<StepId, { sub: string; ok: boolean }> = {
    areas: {
      sub: areas ? `${areas} area${areas === 1 ? "" : "s"}` : "None picked yet",
      ok: areas > 0,
    },
    assess: { sub: `${done} of ${total} items`, ok: total > 0 && done >= total },
    interpret: {
      sub: "Strengths · summary · next step",
      ok: Boolean(f.interpretation.trim()),
    },
    sign: { sub: a.signed ? "Signed" : "Preview and sign", ok: Boolean(a.signed) },
  };
  return (
    <StepStrip
      label="Assessment steps"
      current={step}
      onGo={(id) => go(stepTab[id])}
      steps={stepIds.map((id) => ({
        id,
        title: titles[id],
        sub: state[id].sub,
        done: state[id].ok,
      }))}
    />
  );
}

/** Back and Next under each step. Next is never blocked: almost everything is optional. */
export function StepFooter({ step }: { step: StepId }) {
  const { a, go } = useUnified();
  const i = stepIds.indexOf(step);
  const prev = stepIds[i - 1];
  const next = stepIds[i + 1];
  return (
    <nav aria-label="Steps" className="flex flex-wrap items-center gap-3">
      {prev && (
        <Button variant="soft" onClick={() => go(stepTab[prev])}>
          <ArrowLeft className="size-4" aria-hidden="true" /> {titles[prev]}
        </Button>
      )}
      {next ? (
        <Button variant="primary" className="ml-auto" onClick={() => go(stepTab[next])}>
          Next: {titles[next]} <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      ) : (
        a.signed && (
          <Button variant="primary" className="ml-auto" onClick={() => go("plan")}>
            Next: Plan & goals <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        )
      )}
    </nav>
  );
}
