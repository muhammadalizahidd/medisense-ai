"use client";

import { Lock } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { submitterRoles } from "@/lib/live/catalogue";
import type { SectionValues, ToggleSection } from "@/lib/live/intake";
import { accessibilityNeeds, consentStates, languages } from "@/lib/live/participant";
import { cn } from "@/lib/cn";
import { Choice, TextArea, TextField, Tick } from "../form-bits";
import { AddressFields, ClinicalFields, FundingFields } from "../intake-fields";

/*
 * The optional parts of adding a patient. Each sits behind a switch: on, it opens and is checked
 * and saved with the booking; off, it folds away and is saved as a pending intake item.
 */

export type SectionSetter = (key: string, value: unknown) => void;
export type SectionError = (key: string) => string | undefined;

/** One optional section: a header row with its switch, and the fields when it's on. */
export function IntakeToggle({
  title,
  on,
  onToggle,
  summary,
  locked,
  problems,
  notApplicable,
  onNotApplicable,
  children,
}: {
  title: string;
  on: boolean;
  onToggle: () => void;
  /** One line under the title saying what will happen with this section. */
  summary: string;
  /** Why a rule keeps the section on; the switch can't be turned off while set. */
  locked?: string;
  /** How many answers in the section need attention, once a booking has been tried. */
  problems?: number;
  /** The reason it doesn't apply, when staff said so; undefined when they haven't. */
  notApplicable?: string;
  /** Present only where marking the section not applicable is allowed. */
  onNotApplicable?: (reason: string | undefined) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={`${id}-title`}
      className={cn(
        "rounded-card border bg-surface",
        problems ? "border-over" : on ? "border-border-strong" : "border-border",
      )}
    >
      <div className="flex items-start gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h3 id={`${id}-title`} className="text-small font-semibold text-ink-900">
            {title}
          </h3>
          <p className={cn("text-caption", problems ? "text-over" : "text-ink-500")}>
            {problems
              ? `${problems} ${problems === 1 ? "answer needs" : "answers need"} attention`
              : summary}
          </p>
          {locked && (
            <p className="mt-1 flex items-center gap-1 text-caption font-medium text-ink-700">
              <Lock className="size-3.5" aria-hidden="true" />
              {locked}
            </p>
          )}
        </div>
        <Switch
          on={on}
          label={`${title}: add now`}
          onToggle={onToggle}
          disabled={Boolean(locked)}
        />
      </div>
      {on && (
        <div className="border-t border-border px-4 py-4">
          <div className="grid gap-4 md:grid-cols-2">{children}</div>
        </div>
      )}
      {!on && onNotApplicable && <NotApplicable value={notApplicable} onChange={onNotApplicable} />}
    </section>
  );
}

function NotApplicable({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (reason: string | undefined) => void;
}) {
  const [open, setOpen] = useState(value !== undefined);
  if (!open) {
    return (
      <div className="border-t border-border px-4 py-2">
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            onChange("");
          }}
          className="cursor-pointer text-caption font-semibold text-accent"
        >
          Doesn&apos;t apply to this patient
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-end gap-2 border-t border-border px-4 py-3">
      <div className="min-w-0 flex-1">
        <TextField
          label="Why it doesn't apply"
          required
          value={value ?? ""}
          onChange={onChange}
          placeholder="For example: declined to give one"
        />
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          setOpen(false);
          onChange(undefined);
        }}
      >
        Undo
      </Button>
    </div>
  );
}

type Props<K extends ToggleSection> = {
  value: SectionValues[K];
  set: SectionSetter;
  err: SectionError;
};

export function AddressSection({ value, set, err }: Props<"address">) {
  return (
    <>
      <AddressFields value={value} set={set} err={err} />
      <TextField
        label="Access notes"
        value={value.accessNotes}
        onChange={(v) => set("accessNotes", v)}
        placeholder="Gate code, stairs, pets"
      />
      <TextField label="Parking" value={value.parking} onChange={(v) => set("parking", v)} />
    </>
  );
}

export function RepresentativeSection({ value, set, err }: Props<"representative">) {
  return (
    <>
      <TextField
        label="Name"
        required
        value={value.name}
        onChange={(v) => set("name", v)}
        error={err("name")}
      />
      <TextField
        label="Relationship to the patient"
        required
        value={value.relationship}
        onChange={(v) => set("relationship", v)}
        error={err("relationship")}
        placeholder="Mother, guardian, carer"
      />
      <TextField
        label="Phone"
        type="tel"
        value={value.phone}
        onChange={(v) => set("phone", v)}
        error={err("phone")}
      />
      <TextField
        label="Email"
        type="email"
        value={value.email}
        onChange={(v) => set("email", v)}
        error={err("email")}
      />
      <Tick checked={value.mayBook} onChange={(v) => set("mayBook", v)}>
        May book and change visits
      </Tick>
      <Tick checked={value.mayReceiveReports} onChange={(v) => set("mayReceiveReports", v)}>
        May receive approved reports
      </Tick>
      <p className="text-caption text-ink-500 md:col-span-2">
        Their authority is verified by intake before they can act for the patient.
      </p>
    </>
  );
}

export function FundingSection({ value, set, err, today }: Props<"funding"> & { today: string }) {
  const planEnded =
    value.source === "NDIS" &&
    Boolean(today) &&
    Boolean(value.planEndDate) &&
    value.planEndDate < today;
  return (
    <FundingFields
      value={value}
      set={set}
      err={err}
      clearError={() => undefined}
      planEnded={planEnded}
    />
  );
}

export function ReferralSection({ value, set, err }: Props<"referral">) {
  return (
    <>
      <div className="md:col-span-2">
        <Choice
          label="Referred by"
          options={submitterRoles}
          value={value.role}
          onChange={(v) => set("role", v)}
        />
      </div>
      <TextField
        label="Referrer's name"
        required
        value={value.name}
        onChange={(v) => set("name", v)}
        error={err("name")}
      />
      <TextField
        label="Organisation"
        value={value.organisation}
        onChange={(v) => set("organisation", v)}
      />
      <TextField
        label="Phone"
        type="tel"
        value={value.phone}
        onChange={(v) => set("phone", v)}
        error={err("phone")}
      />
      <TextField
        label="Email"
        type="email"
        value={value.email}
        onChange={(v) => set("email", v)}
        error={err("email")}
      />
      <div className="md:col-span-2">
        <TextArea
          label="Still to come"
          value={value.outstanding}
          onChange={(v) => set("outstanding", v)}
          rows={2}
          hint="Letters, plans or answers intake is waiting for."
        />
      </div>
    </>
  );
}

export function ClinicalSection({ value, set, err }: Props<"clinical">) {
  return (
    <>
      <div className="flex flex-col gap-5 md:col-span-2">
        <ClinicalFields value={value} set={set} err={err} />
      </div>
      <div className="md:col-span-2">
        <TextArea
          label="Precautions for visiting clinicians"
          value={value.precautions}
          onChange={(v) => set("precautions", v)}
          rows={2}
        />
      </div>
      <div className="md:col-span-2">
        <TextField
          label="Allergies or medicines that affect care"
          value={value.allergies}
          onChange={(v) => set("allergies", v)}
        />
      </div>
    </>
  );
}

export function CommunicationSection({ value, set }: Props<"communication">) {
  return (
    <>
      <Field label="Preferred language">
        <Select value={value.language} onChange={(e) => set("language", e.target.value)}>
          {languages.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </Select>
      </Field>
      <TextField
        label="Best time to contact"
        value={value.contactTime}
        onChange={(v) => set("contactTime", v)}
        placeholder="Weekday mornings"
      />
      <div className="md:col-span-2">
        <Tick checked={value.interpreter} onChange={(v) => set("interpreter", v)}>
          Needs an interpreter
        </Tick>
      </div>
      <fieldset className="flex flex-col gap-2 md:col-span-2">
        <legend className="mb-1.5 text-caption font-semibold text-ink-700">Access needs</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {accessibilityNeeds.map((need) => (
            <Tick
              key={need}
              checked={value.accessibility.includes(need)}
              onChange={(v) =>
                set(
                  "accessibility",
                  v
                    ? [...value.accessibility, need]
                    : value.accessibility.filter((n) => n !== need),
                )
              }
            >
              {need}
            </Tick>
          ))}
        </div>
      </fieldset>
      <div className="md:col-span-2">
        <TextArea
          label="Cultural or communication preferences"
          value={value.notes}
          onChange={(v) => set("notes", v)}
          rows={2}
        />
      </div>
    </>
  );
}

export function ConsentsSection({ value, set, err }: Props<"consents">) {
  return (
    <>
      <div className="md:col-span-2">
        <Choice
          label="Agrees to assessment and therapy"
          options={consentStates}
          value={value.generalCare}
          onChange={(v) => set("generalCare", v)}
        />
      </div>
      <div className="md:col-span-2">
        <Choice
          label="Privacy notice explained"
          options={consentStates}
          value={value.privacyNotice}
          onChange={(v) => set("privacyNotice", v)}
        />
      </div>
      <TextField
        label="Who answered"
        required
        value={value.respondent}
        onChange={(v) => set("respondent", v)}
        error={err("respondent")}
        placeholder="The patient, or their representative"
      />
      <p className="self-end text-caption text-ink-500">
        Recording stays off. It is asked for separately, at the visit.
      </p>
    </>
  );
}

export function EmergencySection({ value, set, err }: Props<"emergency">) {
  return (
    <>
      <TextField
        label="Name"
        required
        value={value.name}
        onChange={(v) => set("name", v)}
        error={err("name")}
      />
      <TextField
        label="Relationship"
        required
        value={value.relationship}
        onChange={(v) => set("relationship", v)}
        error={err("relationship")}
      />
      <TextField
        label="Phone"
        type="tel"
        required
        value={value.phone}
        onChange={(v) => set("phone", v)}
        error={err("phone")}
      />
    </>
  );
}

export type AllSectionValues = { [K in ToggleSection]: SectionValues[K] };

/** The fields for one section, whichever it is. */
export function SectionBody({
  section: s,
  values,
  set,
  err,
  today,
}: {
  section: ToggleSection;
  values: AllSectionValues;
  set: SectionSetter;
  err: SectionError;
  today: string;
}) {
  switch (s) {
    case "address":
      return <AddressSection value={values.address} set={set} err={err} />;
    case "representative":
      return <RepresentativeSection value={values.representative} set={set} err={err} />;
    case "funding":
      return <FundingSection value={values.funding} set={set} err={err} today={today} />;
    case "referral":
      return <ReferralSection value={values.referral} set={set} err={err} />;
    case "clinical":
      return <ClinicalSection value={values.clinical} set={set} err={err} />;
    case "communication":
      return <CommunicationSection value={values.communication} set={set} err={err} />;
    case "consents":
      return <ConsentsSection value={values.consents} set={set} err={err} />;
    case "emergency":
      return <EmergencySection value={values.emergency} set={set} err={err} />;
  }
}
