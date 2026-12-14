"use client";

import { Check } from "lucide-react";
import { RuleMark } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { suggestAreas } from "@/lib/live/assess-items";
import { bankOf } from "@/lib/live/ot-flow";
import { OT_TEMPLATE } from "@/lib/live/templates";
import { BeforeYouStart } from "./before-start";
import { Lab, Pills, UCard } from "./bits";
import { useUnified } from "./context";

/* ------------------------------------------------------------------ scenario */

export function ScenarioTab() {
  const { a, f, patch, locked } = useUnified();
  const bank = bankOf(f);
  const areas = bank.sections.filter((s) => s.items?.length);
  const conditions = bank.sections.filter((s) => !s.items?.length);
  const words = [a.profile.reason, a.profile.referral].join(" ");
  const suggested = bank.id === OT_TEMPLATE ? suggestAreas(words) : [];
  const unticked = suggested.filter((id) => !f.scenarios.includes(id));
  const toggle = (id: string) =>
    patch({
      scenarios: f.scenarios.includes(id)
        ? f.scenarios.filter((x) => x !== id)
        : [...f.scenarios, id],
    });
  return (
    <div className="flex flex-col gap-4">
      <UCard
        title="Which areas will you assess?"
        sub="Only the areas you pick are shown in the next step and in the report."
        action={
          <span className="text-small text-ink-500">
            {a.profile.program || a.templateTitle}
            {suggested.length > 0 && " · suggested from the referral"}
          </span>
        }
      >
        {!locked && unticked.length > 0 && !areas.some((s) => f.scenarios.includes(s.id)) && (
          <p className="mb-3 flex flex-wrap items-center gap-2 text-small text-ink-700">
            <RuleMark />
            The referral mentions{" "}
            {areas
              .filter((s) => unticked.includes(s.id))
              .map((s) => s.name.toLowerCase())
              .join(", ")}
            .
            <Button
              variant="soft"
              size="sm"
              onClick={() => patch({ scenarios: [...f.scenarios, ...unticked] })}
            >
              Tick these
            </Button>
          </p>
        )}
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {areas.map(({ id, name, desc }) => {
            const on = f.scenarios.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                disabled={locked}
                onClick={() => toggle(id)}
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
        {conditions.length > 0 && (
          <div className="mt-4">
            <Lab>Also record (optional)</Lab>
            <div className="flex flex-wrap gap-1.5">
              <Pills
                multi
                label="Condition questions to add"
                options={conditions.map((s) => s.name)}
                value={conditions.filter((s) => f.scenarios.includes(s.id)).map((s) => s.name)}
                disabled={locked}
                onChange={(v) =>
                  patch({
                    scenarios: [
                      ...f.scenarios.filter((x) => !conditions.some((s) => s.id === x)),
                      ...conditions.filter((s) => [v].flat().includes(s.name)).map((s) => s.id),
                    ],
                  })
                }
              />
            </div>
          </div>
        )}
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
