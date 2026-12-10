"use client";

import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/premium";
import { SearchField } from "@/components/ui/search-field";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import {
  emptySection,
  toggleSections,
  type BookingClinicianDto,
  type BookingOptionsDto,
  type PatientMatchDto,
  type SectionValues,
  type ToggleSection,
  type VisitSetting,
} from "@/lib/live/intake";
import { slotLabel } from "@/lib/live/time";
import { AllTimes } from "../all-times";

/* Parts shared by the intake form, the referral intake and the first-visit booking. */

/** Clinic visits wait for a clinic site to be set up; these are the settings offered now. */
export const offeredSettings: VisitSetting[] = ["home", "telehealth", "community"];
export const lengths = ["30 min", "45 min", "60 min", "90 min"] as const;

export type Sections = { [K in ToggleSection]: { on: boolean; values: SectionValues[K] } };

export const blankSections = (): Sections => ({
  address: { on: false, values: emptySection("address") },
  representative: { on: false, values: emptySection("representative") },
  funding: { on: false, values: emptySection("funding") },
  referral: { on: false, values: emptySection("referral") },
  clinical: { on: false, values: emptySection("clinical") },
  communication: { on: false, values: emptySection("communication") },
  consents: { on: false, values: emptySection("consents") },
  emergency: { on: false, values: emptySection("emergency") },
});

/** Sets a value at a dotted path inside a plain object, copying along the way. */
export function setPath<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split(".");
  if (head === undefined) return obj;
  const current = obj as Record<string, unknown>;
  return {
    ...current,
    [head]: rest.length ? setPath(current[head], rest.join("."), value) : value,
  } as T;
}

/** The sections that are on, with their values, in the shape the server reads. */
export function onSections(all: Sections, on: Set<ToggleSection>) {
  const out: Partial<SectionValues> = {};
  for (const s of toggleSections) {
    if (on.has(s)) (out as Record<string, unknown>)[s] = all[s].values;
  }
  return out;
}

export function Group({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
      <div>
        <h3 className="text-section font-semibold text-ink-900">{title}</h3>
        {description && <p className="mt-0.5 text-small text-ink-700">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** One answer from a short list, as pills. */
export function Pills<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-caption font-semibold text-ink-700">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            className={cn(
              "h-9 cursor-pointer rounded-full border px-3.5 text-small transition-colors duration-140 active:scale-[0.98]",
              value === id
                ? "border-accent-fill bg-accent-fill font-semibold text-on-accent"
                : "border-border-strong bg-surface text-ink-900 hover:border-accent hover:bg-accent-tint",
            )}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PatientFinder({
  patient,
  onPick,
  error,
  locked,
  searchPath,
}: {
  searchPath: string;
  patient: PatientMatchDto | null;
  onPick: (p: PatientMatchDto | null) => void;
  error?: string;
  locked: boolean;
}) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PatientMatchDto[] | null>(null);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) return undefined;
    const timer = setTimeout(() => {
      api<PatientMatchDto[]>(`${searchPath}?q=${encodeURIComponent(text)}`)
        .then(setFound)
        .catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [q, searchPath]);

  if (patient) {
    return (
      <div className="flex items-center gap-3 rounded-control border border-accent-fill bg-accent-tint px-3 py-2">
        <Avatar name={patient.name} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-small font-semibold text-ink-900">
            {patient.name}
          </span>
          <span className="block truncate text-caption text-ink-500">
            {[
              patient.mrn,
              patient.dateOfBirth && `born ${patient.dateOfBirth.split("-").reverse().join("/")}`,
              patient.suburb,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        {patient.pendingIntake > 0 && (
          <Tag tone="watch">Intake: {patient.pendingIntake} to complete</Tag>
        )}
        {!locked && (
          <button
            type="button"
            onClick={() => onPick(null)}
            className="cursor-pointer text-caption font-semibold text-accent"
          >
            Change
          </button>
        )}
      </div>
    );
  }
  const shown = q.trim().length >= 2 ? found : null;
  return (
    <div>
      <label className="relative block">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500"
          aria-hidden="true"
        />
        <input
          aria-label="Find a patient"
          aria-invalid={Boolean(error)}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name, MRN, phone or date of birth (DD/MM/YYYY)"
          className={cn(inputClass, "pl-9", error && "border-over")}
        />
      </label>
      {error && <p className="mt-1 text-caption font-medium text-over">{error}</p>}
      {shown && (
        <div className="mt-2 grid gap-1.5" role="list" aria-label="Matching patients">
          {shown.map((p) => (
            <button
              key={p.id}
              type="button"
              role="listitem"
              onClick={() => onPick(p)}
              className="flex cursor-pointer items-center gap-3 rounded-control border border-border bg-surface px-3 py-2 text-left hover:border-accent-fill"
            >
              <Avatar name={p.name} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small font-semibold text-ink-900">
                  {p.name}
                </span>
                <span className="block truncate text-caption text-ink-500">
                  {[
                    p.mrn,
                    p.dateOfBirth && `born ${p.dateOfBirth.split("-").reverse().join("/")}`,
                    p.suburb,
                    p.phone && `phone ends ${p.phone.replace(/\D/g, "").slice(-3)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {p.pendingIntake > 0 && <Tag tone="watch">Intake pending</Tag>}
            </button>
          ))}
          {shown.length === 0 && (
            <p className="rounded-control border border-dashed border-border p-3 text-small text-ink-500">
              No patient matches. Use New patient to add them.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function ClinicianPicker({
  openTimesPath,
  loading,
  clinicians,
  discipline,
  therapistId,
  start,
  onPick,
  onStart,
  error,
}: {
  openTimesPath: (id: string) => string;
  loading: boolean;
  clinicians: BookingOptionsDto["clinicians"];
  discipline: string;
  therapistId: string;
  start: string;
  onPick: (id: string) => void;
  onStart: (s: string) => void;
  error?: string;
}) {
  const [q, setQ] = useState("");
  if (loading) return <div className="h-40 animate-pulse rounded-card bg-sunken" />;
  if (!discipline) {
    return (
      <p
        className={cn(
          "rounded-control border border-dashed p-3 text-small text-ink-500",
          error ? "border-over" : "border-border",
        )}
      >
        Select a therapy type to see clinicians and their free times.
      </p>
    );
  }
  // The chosen clinician stays on screen while the search narrows the rest.
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? clinicians.filter(
        (c) =>
          c.id === therapistId ||
          `${c.name} ${c.region} ${c.discipline}`.toLowerCase().includes(needle),
      )
    : clinicians;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-caption font-semibold text-ink-700">Clinician and time</span>
        <span className="text-caption text-ink-500" aria-live="polite">
          {shown.length} of {clinicians.length} {discipline.toLowerCase()} clinicians
        </span>
      </div>
      <SearchField
        label="Search clinicians"
        placeholder="Search by name or region"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="w-full"
      />
      <div
        className="grid max-h-[26rem] gap-1.5 overflow-y-auto overscroll-contain pr-1"
        role="radiogroup"
        aria-label="Clinician"
        aria-invalid={Boolean(error)}
      >
        {shown.map((c) => (
          <div key={c.id}>
            <button
              type="button"
              role="radio"
              aria-checked={therapistId === c.id}
              onClick={() => onPick(c.id)}
              className={cn(
                "flex w-full cursor-pointer items-center gap-3 rounded-control border px-3 py-2 text-left transition-colors duration-140",
                therapistId === c.id
                  ? "rounded-b-none border-accent-fill bg-accent-tint"
                  : "border-border bg-surface hover:border-accent-fill",
              )}
            >
              <Avatar name={c.name} kind="staff" size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small font-semibold text-ink-900">
                  {c.name}
                </span>
                <span className="block truncate text-caption text-ink-500">{c.region}</span>
              </span>
              <span className="text-caption font-semibold text-accent">
                {c.slots[0] ? `Next ${slotLabel(c.slots[0]).split(",")[0]}` : "No free times"}
              </span>
            </button>
            {therapistId === c.id && (
              <div className="rounded-b-control border border-t-0 border-accent-fill bg-surface p-3">
                {c.slots.length === 0 ? (
                  <p className="text-small text-ink-500">
                    No free times of this length in the next two weeks. Try a shorter visit or
                    another clinician.
                  </p>
                ) : (
                  <div
                    className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                    role="radiogroup"
                    aria-label="Free times"
                  >
                    {c.slots.map((s) => (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={start === s}
                        onClick={() => onStart(s)}
                        className={cn(
                          "cursor-pointer rounded-control border px-2 py-2 text-caption font-semibold",
                          start === s
                            ? "border-accent-fill bg-accent-fill text-on-accent"
                            : "border-border bg-surface text-ink-900 hover:border-accent-fill",
                        )}
                      >
                        {slotLabel(s)}
                      </button>
                    ))}
                  </div>
                )}
                <AllTimes
                  endpoint={openTimesPath(c.id)}
                  therapistId={c.id}
                  therapistName={c.name}
                  selected={start}
                  onPick={onStart}
                />
              </div>
            )}
          </div>
        ))}
        {clinicians.length === 0 && (
          <p className="rounded-control border border-dashed border-border p-3 text-small text-ink-500">
            No {discipline} clinician is working at the moment.
          </p>
        )}
        {clinicians.length > 0 && shown.length === 0 && (
          <p className="rounded-control border border-dashed border-border p-3 text-small text-ink-500">
            No clinician matches &quot;{q.trim()}&quot;.
          </p>
        )}
      </div>
      {error && <p className="text-caption font-medium text-over">{error}</p>}
    </div>
  );
}

/**
 * When the chosen time went to someone else: the clinician's next three free times, and the next
 * free time with other clinicians of the same discipline, nearest region first.
 */
export function SlotAlternatives({
  clinicians,
  therapistId,
  discipline,
  onPick,
}: {
  clinicians: BookingClinicianDto[];
  therapistId: string;
  discipline: string;
  onPick: (therapistId: string, start: string) => void;
}) {
  const same = clinicians.find((c) => c.id === therapistId);
  const others = clinicians
    .filter((c) => c.id !== therapistId && c.discipline === discipline && c.slots[0])
    .sort(
      (a, b) =>
        Number(b.region === same?.region) - Number(a.region === same?.region) ||
        (a.slots[0] ?? "").localeCompare(b.slots[0] ?? ""),
    )
    .slice(0, 2);
  const options = [
    ...(same?.slots.slice(0, 3).map((s) => ({ id: same.id, name: same.name, start: s })) ?? []),
    ...others.map((c) => ({ id: c.id, name: c.name, start: c.slots[0] ?? "" })),
  ];
  if (!options.length) {
    return (
      <p className="text-caption text-ink-500">
        No other free times in the next few weeks. Try another discipline or add them to the
        waitlist.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-caption font-semibold text-ink-700">Next free times</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={`${o.id}-${o.start}`}
            type="button"
            onClick={() => onPick(o.id, o.start)}
            className="cursor-pointer rounded-control border border-border-strong bg-surface px-3 py-1.5 text-left text-small text-ink-900 hover:border-accent hover:bg-accent-tint"
          >
            {slotLabel(o.start)}
            <span className="block text-caption text-ink-500">{o.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
