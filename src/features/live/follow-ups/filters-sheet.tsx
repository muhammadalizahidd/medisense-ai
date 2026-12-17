"use client";

import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import {
  kinds,
  origins,
  ownerLabel,
  owners,
  stateLabel,
  states,
  visitTypes,
  type Filters,
} from "@/lib/live/follow-ups";
import { mainPrograms, type Program } from "@/lib/live/program";
import { kindLook } from "./parts";

const flip = <T,>(list: T[], id: T) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-border pt-4 first:border-0 first:pt-0">
      <legend className="mb-2.5 label-caps text-ink-500">{title}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

export function Pill({
  on,
  radio = false,
  onClick,
  children,
}: {
  on: boolean;
  radio?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role={radio ? "radio" : "checkbox"}
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-small font-semibold transition-colors",
        on
          ? "border-accent-fill bg-accent-fill text-on-accent"
          : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
      )}
    >
      {children}
    </button>
  );
}

export function FollowUpFilters({
  filters: f,
  set,
  therapies,
  settings,
  selected,
  results,
  onSave,
  onClear,
  onClose,
}: {
  filters: Filters;
  set: (next: Partial<Filters>) => void;
  therapies: string[];
  settings: string[];
  selected: number;
  results: number;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      title="Filters"
      size="drawer"
      description={`${selected} selected`}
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
        <Section title="Type">
          {kinds.map((k) => {
            const Icon = kindLook[k].icon;
            return (
              <Pill
                key={k}
                on={f.types.includes(k)}
                onClick={() => set({ types: flip(f.types, k) })}
              >
                <Icon className="size-4" aria-hidden="true" />
                {k}
              </Pill>
            );
          })}
        </Section>
        <Section title="Owner">
          {owners.map((o) => (
            <Pill key={o} radio on={f.owner === o} onClick={() => set({ owner: o })}>
              {ownerLabel[o]}
            </Pill>
          ))}
        </Section>
        <Section title="Status">
          {states.map((s) => (
            <Pill
              key={s}
              on={f.statuses.includes(s)}
              onClick={() => set({ statuses: flip(f.statuses, s) })}
            >
              {stateLabel[s]}
            </Pill>
          ))}
        </Section>
        <Section title="Came from">
          {origins.map((o) => (
            <Pill key={o} on={f.from.includes(o)} onClick={() => set({ from: flip(f.from, o) })}>
              {o}
            </Pill>
          ))}
        </Section>
        <Section title="Visit type">
          {visitTypes.map((v) => (
            <Pill
              key={v}
              on={f.visits.includes(v)}
              onClick={() => set({ visits: flip(f.visits, v) })}
            >
              {v}
            </Pill>
          ))}
        </Section>
        <Section title="Program">
          {mainPrograms.map((p: Program) => (
            <Pill
              key={p}
              on={f.programs.includes(p)}
              onClick={() => set({ programs: flip(f.programs, p) })}
            >
              {p}
            </Pill>
          ))}
        </Section>
        <Section title="Setting">
          {settings.map((s) => (
            <Pill
              key={s}
              on={f.settings.includes(s)}
              onClick={() => set({ settings: flip(f.settings, s) })}
            >
              {s}
            </Pill>
          ))}
        </Section>
        <Section title="Therapy">
          {therapies.map((t) => (
            <Pill
              key={t}
              on={f.therapies.includes(t)}
              onClick={() => set({ therapies: flip(f.therapies, t) })}
            >
              {t}
            </Pill>
          ))}
        </Section>
      </div>
    </Sheet>
  );
}
