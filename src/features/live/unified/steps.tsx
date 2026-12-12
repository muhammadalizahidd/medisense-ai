"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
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
    <ol aria-label="Assessment steps" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {stepIds.map((id, i) => {
        const on = id === step;
        const { sub, ok } = state[id];
        return (
          <li key={id}>
            <button
              type="button"
              aria-current={on ? "step" : undefined}
              onClick={() => go(stepTab[id])}
              className={cn(
                "flex h-full w-full cursor-pointer items-center gap-3 rounded-card border bg-surface px-4 py-3 text-left transition-colors duration-(--duration-fast) max-sm:px-3",
                on
                  ? "border-accent-fill ring-1 ring-accent-fill"
                  : "border-border hover:border-border-strong hover:bg-sunken",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-7 flex-none items-center justify-center rounded-full text-small font-bold",
                  on
                    ? "border-2 border-accent-fill text-accent"
                    : ok
                      ? "bg-accent-fill text-on-accent"
                      : "bg-sunken text-ink-900",
                )}
              >
                {ok && !on ? <Check className="size-4" /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-body font-bold text-ink-900">
                  {titles[id]}
                  {ok && <span className="sr-only"> (complete)</span>}
                </span>
                <span className="block text-small text-ink-500">{sub}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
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
