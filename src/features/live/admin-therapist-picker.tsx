"use client";

import { useState } from "react";
import { Avatar } from "@/components/ui/premium";
import {
  AppEmpty,
  AppList,
  AppRow,
  AppSearchField,
  AppSheet,
  Glyph,
  IconBadge,
} from "@/features/mobile/ui";

export type PickerTherapist = { id: string; name: string; discipline: string; region: string };

/**
 * Whose visits the schedule shows: a dropdown that opens a searchable list. "" means everyone.
 * Busiest first for the chosen day, so the people with visits are at the top.
 */
export function TherapistPicker({
  therapists,
  value,
  onChange,
  countOf,
  total,
}: {
  therapists: PickerTherapist[];
  value: string;
  onChange: (id: string) => void;
  /** Visits on the chosen day for one therapist. */
  countOf: (id: string) => number;
  total: number;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const chosen = therapists.find((t) => t.id === value);
  const q = query.trim().toLowerCase();
  const found = therapists
    .filter((t) => !q || `${t.name} ${t.discipline} ${t.region}`.toLowerCase().includes(q))
    .sort((a, b) => countOf(b.id) - countOf(a.id) || a.name.localeCompare(b.name));
  const visits = (n: number) => `${n} visit${n === 1 ? "" : "s"}`;
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const pick = (id: string) => {
    onChange(id);
    close();
  };
  const tick = (on: boolean) =>
    on ? <Glyph icon="check" size={20} weight="bold" className="text-accent" /> : false;

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-card border border-border/60 bg-surface px-4 py-3 text-left shadow-lift active:scale-[0.98]"
      >
        {chosen ? (
          <Avatar name={chosen.name} kind="staff" size={40} />
        ) : (
          <IconBadge icon="patients" tone="accent" size={40} />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-caption text-ink-500">Therapist</span>
          <span className="block truncate type-app-row text-ink-900">
            {chosen?.name ?? "All therapists"}
          </span>
        </span>
        <span className="flex-none text-small text-ink-700 tabular-nums">
          {visits(chosen ? countOf(chosen.id) : total)}
        </span>
        <Glyph icon="down" size={18} weight="bold" className="text-ink-500" />
      </button>
      {open && (
        <AppSheet size="large" title="Choose a therapist" onClose={close}>
          <div className="flex flex-col gap-3">
            <AppSearchField
              label="Search by name or discipline"
              value={query}
              onChange={setQuery}
            />
            {!q && (
              <AppList>
                <AppRow
                  icon="patients"
                  tone="accent"
                  title="All therapists"
                  subtitle={visits(total)}
                  trailing={tick(!value)}
                  onClick={() => pick("")}
                />
              </AppList>
            )}
            {found.length === 0 ? (
              <AppEmpty icon="search" title="No therapist matches" compact>
                Try another name or discipline.
              </AppEmpty>
            ) : (
              <AppList label="Therapists">
                {found.map((t) => (
                  <AppRow
                    key={t.id}
                    leading={<Avatar name={t.name} kind="staff" size={40} />}
                    title={t.name}
                    subtitle={`${t.discipline} · ${visits(countOf(t.id))}`}
                    trailing={tick(value === t.id)}
                    onClick={() => pick(t.id)}
                  />
                ))}
              </AppList>
            )}
          </div>
        </AppSheet>
      )}
    </>
  );
}
