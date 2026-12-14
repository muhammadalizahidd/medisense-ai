import type { ReactNode } from "react";
import { ProgramTag, SettingTag, visitKindOf, visitKinds } from "@/components/ui/care-tags";
import { Tag, type TagTone } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import type { Program } from "@/lib/live/program";

const disciplineShort: Record<string, string> = {
  "Occupational Therapy": "OT",
  "Speech Pathology": "Speech",
  Physiotherapy: "Physio",
  "Exercise Physiology": "EP",
  Psychology: "Psych",
};

/** The therapy as it fits under a visit's kind. */
export const shortDiscipline = (discipline: string) => disciplineShort[discipline] ?? discipline;

/** One visit on Today and Schedule: when, what kind, who, and the one thing to do next. */
export function VisitRow({
  time,
  length,
  purpose,
  meta,
  name,
  program,
  readiness,
  line,
  mode,
  action,
  selected = false,
  onOpen,
}: {
  time: string;
  length: string;
  purpose: string;
  /** "3 of 8 · OT" under the kind. */
  meta: string;
  name: string;
  program: Program | null;
  readiness: { label: string; tone: TagTone } | null;
  line: string;
  /** Left out for a visit that isn't booked yet. */
  mode?: string;
  action?: ReactNode;
  selected?: boolean;
  onOpen?: () => void;
}) {
  const kind = visitKinds[visitKindOf(purpose)];
  const Icon = kind.icon;
  return (
    <article
      aria-current={selected || undefined}
      className={cn(
        "relative flex flex-wrap items-center gap-x-4 gap-y-2 overflow-hidden rounded-control border py-3 pr-4 pl-5",
        selected ? "border-accent-fill bg-accent-tint" : "border-transparent bg-sunken",
        onOpen && "transition-shadow duration-(--duration-fast) hover:shadow-lift",
      )}
    >
      <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1.25", kind.bar)} />
      <div className="w-20 flex-none">
        <p className="text-body font-bold text-ink-900">{time}</p>
        <p className="text-small text-ink-500">{length}</p>
      </div>
      <div className="flex w-38 flex-none items-start gap-2">
        <Icon className={cn("mt-0.5 size-4 flex-none", kind.text)} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-small font-semibold text-ink-900">{kind.label}</p>
          <p className="text-small text-ink-500">{meta}</p>
        </div>
      </div>
      <div className="min-w-48 flex-1">
        <div data-no-photo className="flex flex-wrap items-center gap-2">
          {onOpen ? (
            // The name opens the visit; its hit area covers the row, under the action.
            <button
              type="button"
              onClick={onOpen}
              className="cursor-pointer text-left text-body font-bold text-ink-900 after:absolute after:inset-0"
            >
              {name}
            </button>
          ) : (
            <p className="text-body font-bold text-ink-900">{name}</p>
          )}
          {program && <ProgramTag program={program} />}
          {readiness && <Tag tone={readiness.tone}>{readiness.label}</Tag>}
        </div>
        <p className="mt-0.5 text-small text-ink-500">{line}</p>
      </div>
      <div className="relative z-10 flex flex-none items-center gap-3">
        {mode && <SettingTag mode={mode} />}
        {action}
      </div>
    </article>
  );
}
