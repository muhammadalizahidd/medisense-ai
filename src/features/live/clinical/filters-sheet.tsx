"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import {
  dateIds,
  dateLabel,
  statusIds,
  statusLabel,
  workLabel,
  workTypes,
  type DateId,
  type Filters,
  type StatusId,
  type WorkType,
} from "@/lib/live/clinical-list";
import { mainPrograms, type Program } from "@/lib/live/program";

const SETTINGS = ["Home", "Telehealth", "School", "Daycare", "Day Program", "Community"];

type Counter = {
  types: (id: WorkType) => number;
  statuses: (id: StatusId) => number;
  programs: (id: Program) => number;
  settings: (id: string) => number;
  date: (id: DateId) => number;
  therapies: (id: string) => number;
  anyDate: () => number;
  owner: (id: "me" | "shared") => number;
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-border pt-4 first:border-0 first:pt-0">
      <legend className="mb-2.5 label-caps text-ink-500">{title}</legend>
      <div className="flex flex-col gap-0.5">{children}</div>
    </fieldset>
  );
}

function Option({
  label,
  count,
  on,
  radio = false,
  note,
  onClick,
}: {
  label: string;
  count: number;
  on: boolean;
  radio?: boolean;
  note?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role={radio ? "radio" : "checkbox"}
      aria-checked={on}
      onClick={onClick}
      className="flex min-h-9 w-full cursor-pointer items-center gap-3 rounded-control px-2 text-left text-small text-ink-900 hover:bg-sunken"
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-4.5 flex-none items-center justify-center border",
          radio ? "rounded-full" : "rounded-[4px]",
          on ? "border-accent-fill bg-accent-fill text-on-accent" : "border-border-strong",
        )}
      >
        {on && <Check className="size-3" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        {label}
        {note && <span className="ml-1.5 text-caption text-ink-500">{note}</span>}
      </span>
      <span className="text-caption text-ink-500 tabular-nums">{count}</span>
    </button>
  );
}

const toggle = <T extends string>(list: T[], id: T) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

export function FiltersSheet({
  filters,
  set,
  counts,
  therapies,
  ownTherapy,
  results,
  onSave,
  onClear,
  onClose,
}: {
  filters: Filters;
  set: (next: Partial<Filters>) => void;
  counts: Counter;
  therapies: { id: string; label: string; therapist: string }[];
  ownTherapy: string;
  results: number;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const f = filters;
  return (
    <Sheet
      title="Filters"
      description="Every option shows how many items it matches."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClear}>Clear all</Button>
          <Button onClick={onSave}>Save as view</Button>
          <Button variant="primary" onClick={onClose}>
            Show {results} {results === 1 ? "result" : "results"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <label className="flex flex-col gap-1.5 text-small font-semibold text-ink-900">
          Patient
          <input
            type="search"
            value={f.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="Name, MRN or suburb"
            className="h-10 rounded-control border border-border-strong bg-surface px-3 text-small font-normal text-ink-900 placeholder:text-ink-500"
          />
        </label>
        <Section title="Date">
          <div role="radiogroup" aria-label="Date" className="flex flex-col gap-0.5">
            {dateIds.map((id) => (
              <Option
                key={id}
                radio
                label={dateLabel[id]}
                count={counts.date(id)}
                on={f.date === id}
                onClick={() => set({ date: f.date === id ? "" : id })}
              />
            ))}
            <Option
              radio
              label="Any date"
              count={counts.anyDate()}
              on={f.date === ""}
              onClick={() => set({ date: "" })}
            />
          </div>
          {f.date === "custom" && (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="date"
                aria-label="From"
                value={f.from}
                onChange={(e) => set({ from: e.target.value })}
                className="h-9 flex-1 rounded-control border border-border-strong bg-surface px-2 text-small"
              />
              <span className="text-ink-500">to</span>
              <input
                type="date"
                aria-label="To"
                value={f.to}
                onChange={(e) => set({ to: e.target.value })}
                className="h-9 flex-1 rounded-control border border-border-strong bg-surface px-2 text-small"
              />
            </div>
          )}
        </Section>
        <Section title="Work type">
          {workTypes.map((id) => (
            <Option
              key={id}
              label={workLabel[id]}
              count={counts.types(id)}
              on={f.types.includes(id)}
              onClick={() => set({ types: toggle(f.types, id), tab: "all" })}
            />
          ))}
        </Section>
        <Section title="Therapy">
          {therapies.map((t) => (
            <Option
              key={t.id}
              label={t.label}
              note={t.id === ownTherapy ? "yours, can edit" : `${t.therapist}, view only`}
              count={counts.therapies(t.id)}
              on={f.therapies.includes(t.id)}
              onClick={() => set({ therapies: toggle(f.therapies, t.id) })}
            />
          ))}
        </Section>
        <Section title="Status">
          {statusIds.map((id) => (
            <Option
              key={id}
              label={statusLabel[id]}
              count={counts.statuses(id)}
              on={f.statuses.includes(id)}
              onClick={() => set({ statuses: toggle(f.statuses, id) })}
            />
          ))}
        </Section>
        <Section title="Program">
          {mainPrograms.map((id) => (
            <Option
              key={id}
              label={id}
              count={counts.programs(id)}
              on={f.programs.includes(id)}
              onClick={() => set({ programs: toggle(f.programs, id) })}
            />
          ))}
        </Section>
        <Section title="Setting">
          {SETTINGS.map((id) => (
            <Option
              key={id}
              label={id}
              count={counts.settings(id)}
              on={f.settings.includes(id)}
              onClick={() => set({ settings: toggle(f.settings, id) })}
            />
          ))}
        </Section>
        <Section title="Owner">
          <div role="radiogroup" aria-label="Owner" className="flex flex-col gap-0.5">
            <Option
              radio
              label="Me"
              count={counts.owner("me")}
              note="my work"
              on={f.owner === "me"}
              onClick={() => set({ owner: "me" })}
            />
            <Option
              radio
              label="Shared with me"
              count={counts.owner("shared")}
              note="team, view only"
              on={f.owner === "shared"}
              onClick={() => set({ owner: "shared" })}
            />
          </div>
        </Section>
      </div>
    </Sheet>
  );
}
