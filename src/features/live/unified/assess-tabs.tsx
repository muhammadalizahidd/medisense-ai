"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { bankOf } from "@/lib/live/ot-flow";
import { BeforeYouStart } from "./before-start";
import { UCard } from "./bits";
import { useUnified } from "./context";

/* ------------------------------------------------------------------ scenario */

export function ScenarioTab() {
  const { a, f, patch, locked } = useUnified();
  const bank = bankOf(f);
  return (
    <div className="flex flex-col gap-4">
      <UCard
        title="Which areas will you assess?"
        sub="Only the areas you pick are shown in the next step and in the report."
        action={<span className="text-small text-ink-500">{a.templateTitle}</span>}
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {bank.sections.map(({ id, name, desc }) => {
            const on = f.scenarios.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                disabled={locked}
                onClick={() =>
                  patch({
                    scenarios: on ? f.scenarios.filter((x) => x !== id) : [...f.scenarios, id],
                  })
                }
                className={cn(
                  "flex min-h-18 cursor-pointer flex-col justify-start rounded-(--radius-field) border px-4 py-3 text-left transition-colors duration-(--duration-fast) disabled:cursor-not-allowed",
                  on
                    ? "border-accent-fill bg-accent-tint ring-1 ring-accent-fill"
                    : "border-border bg-surface hover:border-border-strong hover:bg-sunken",
                )}
              >
                <span className="flex items-center gap-1.5 text-body font-bold text-ink-900">
                  {on && <Check className="size-4 flex-none text-accent" aria-hidden="true" />}
                  {name}
                </span>
                <span className="mt-0.5 block text-small text-ink-500">{desc}</span>
              </button>
            );
          })}
        </div>
        <BeforeYouStart />
      </UCard>
    </div>
  );
}

/**
 * Clinical notes are no longer written here; the interpretation is the one place for them. Notes
 * saved before that stay readable, because they are part of the clinical record.
 */
export function EarlierNotes() {
  const { f } = useUnified();
  if (!f.clinicalNotes.trim()) return null;
  return (
    <UCard
      title="Earlier clinical notes"
      sub="Written before notes moved into the interpretation. Not part of the report."
    >
      <p className="text-small whitespace-pre-line text-ink-900">{f.clinicalNotes}</p>
    </UCard>
  );
}
