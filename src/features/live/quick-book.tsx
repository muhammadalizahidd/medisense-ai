"use client";

import { UserRound, UserRoundPlus } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import type { AddPatientResult } from "@/lib/live/intake";
import { AddPatientForm, type IntakeMode } from "./intake/add-patient-form";

export type BookFor = "existing" | "new";

/** Existing patient or someone new: the two ways in to booking a visit. */
export function BookForTabs({
  value,
  onChange,
}: {
  value: BookFor;
  onChange: (v: BookFor) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Who the visit is for"
      className="grid grid-cols-2 gap-1 rounded-card border border-border bg-sunken p-1"
    >
      {(
        [
          ["existing", "Existing patient", UserRound],
          ["new", "New to Medisense", UserRoundPlus],
        ] as const
      ).map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "flex cursor-pointer items-center justify-center gap-1.5 rounded-control px-3 py-1.5 text-small font-semibold transition-colors duration-140",
            value === id
              ? "bg-surface text-ink-900 ring-1 ring-border"
              : "text-ink-500 hover:text-ink-900",
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Booking a visit, for drawers, the assistant and the admin app: find the patient or add someone
 * new, with the rest of intake in optional sections (docs/patient-intake-plan.md).
 */
export function BookVisitPanel({
  mode = "book",
  startWith,
  sectionsOn,
  fill,
  patient,
  prefill,
  onDone,
}: {
  mode?: IntakeMode;
  /** In `book` mode, which tab opens first. */
  startWith?: "new" | "existing";
  sectionsOn?: ComponentProps<typeof AddPatientForm>["sectionsOn"];
  fill?: ComponentProps<typeof AddPatientForm>["fill"];
  /** Opened from a patient's row or record: book for them straight away. */
  patient?: { id: string; name: string; mrn: string | null };
  /** Opened from a free time on the Calendar: that clinician, from that moment. */
  prefill?: ComponentProps<typeof AddPatientForm>["prefill"];
  onDone?: (r: AddPatientResult) => void;
}) {
  // "Add patient" entry points add someone new and offer a visit, on by default but optional;
  // picking an older patient belongs to Book visit.
  return (
    <AddPatientForm
      mode={mode}
      {...(startWith ? { startWith } : {})}
      {...(sectionsOn ? { sectionsOn } : {})}
      {...(fill ? { fill } : {})}
      patient={patient}
      prefill={prefill}
      onDone={onDone}
    />
  );
}
