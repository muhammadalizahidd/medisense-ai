"use client";

import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/ui/sheet";
import { supportInfo, type Discipline } from "@/lib/live/catalogue";
import { useResource } from "@/lib/live/client";
import {
  visitPurposeLabel,
  visitPurposes,
  visitSettingLabel,
  type BookingOptionsDto,
  type VisitPurpose,
} from "@/lib/live/intake";
import type { VisitSetting } from "@/lib/live/intake";
import type { ReferralSupportInput } from "@/lib/live/referral";
import { TextField } from "../form-bits";
import { ClinicianPicker, Group, Pills, lengths, offeredSettings } from "./add-patient-form";

export type FirstVisit = {
  on: boolean;
  serviceIndex: number;
  therapistId: string;
  start: string;
  minutes: number;
  visitPurpose: VisitPurpose;
  setting: VisitSetting;
  reason: string;
  placeName: string;
  placeAddress: string;
  /** Made once when the form opens, so a retry returns the booking already made. */
  key: string;
};

export const blankVisit = (): FirstVisit => ({
  on: false,
  serviceIndex: -1,
  therapistId: "",
  start: "",
  minutes: 60,
  visitPurpose: "first-visit",
  setting: "home",
  reason: "",
  placeName: "",
  placeAddress: "",
  key: crypto.randomUUID(),
});

/** The accepted supports a visit could be for, with the therapy type that delivers each. */
export function visitChoices(
  supports: readonly ReferralSupportInput[],
  accepted: (i: number) => boolean,
  others: Record<string, Discipline>,
) {
  return supports.flatMap((s, i) => {
    if (!accepted(i)) return [];
    const discipline = supportInfo(s.support).discipline ?? others[String(i)];
    return discipline
      ? [{ index: i, label: s.details ? `${s.support}: ${s.details}` : s.support, discipline }]
      : [];
  });
}

/** Errors for a first visit that is switched on; empty when it is off or complete. */
export function visitIssues(v: FirstVisit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!v.on) return out;
  if (v.serviceIndex < 0) out["visit.service"] = "Choose the service the visit is for";
  if (!v.therapistId) out["visit.therapistId"] = "Choose a clinician";
  else if (!v.start) out["visit.start"] = "Choose a time";
  if (!v.reason.trim()) out["visit.reason"] = "Enter the reason in the patient's words";
  if (v.setting === "community") {
    if (!v.placeName.trim()) out["visit.place"] = "Enter the place";
    else if (!v.placeAddress.trim()) out["visit.place"] = "Enter the address of the place";
  }
  return out;
}

/**
 * Book the first visit in the same step as accepting. Optional: left off, the accepted services
 * wait for a therapist on the care board. A booking needs a verified clinician with a free time.
 */
export function FirstVisitGroup({
  visit,
  onChange,
  choices,
  error,
}: {
  visit: FirstVisit;
  onChange: (patch: Partial<FirstVisit>) => void;
  choices: { index: number; label: string; discipline: Discipline }[];
  error: (path: string) => string | undefined;
}) {
  const options = useResource<BookingOptionsDto>(
    visit.on ? `/api/care/patients/book?minutes=${visit.minutes}` : null,
  );
  const chosen = choices.find((c) => c.index === visit.serviceIndex);
  const clinicians = (options.data?.clinicians ?? []).filter(
    (c) => !chosen || c.discipline === chosen.discipline,
  );
  return (
    <Group
      title="First visit"
      description="Optional. Book the first visit now, or leave it and a therapist is allotted from the care board."
    >
      <div className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-small font-semibold text-ink-900">
            Book the first visit now
          </span>
          <span className="block text-caption text-ink-500">
            {choices.length
              ? "Pick the service, a clinician and a free time."
              : "Accept a service with a set therapy type to book a visit for it."}
          </span>
        </span>
        <Switch
          on={visit.on && choices.length > 0}
          label="Book the first visit now"
          disabled={choices.length === 0}
          onToggle={() =>
            onChange({
              on: !visit.on,
              ...(visit.serviceIndex < 0 && choices[0] ? { serviceIndex: choices[0].index } : {}),
            })
          }
        />
      </div>
      {visit.on && choices.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Service" error={error("visit.service")}>
              <Select
                aria-label="Service for the first visit"
                value={String(visit.serviceIndex)}
                onChange={(e) =>
                  onChange({ serviceIndex: Number(e.target.value), therapistId: "", start: "" })
                }
              >
                {choices.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Pills
              label="Length"
              options={lengths.map((l) => [l, l] as const)}
              value={`${visit.minutes} min` as (typeof lengths)[number]}
              onChange={(v) => onChange({ minutes: Number.parseInt(v, 10), start: "" })}
            />
            <Pills
              label="Purpose"
              options={visitPurposes.map((p) => [p, visitPurposeLabel[p]] as const)}
              value={visit.visitPurpose}
              onChange={(v) => onChange({ visitPurpose: v })}
            />
            <Pills
              label="Where"
              options={offeredSettings.map((s) => [s, visitSettingLabel[s]] as const)}
              value={visit.setting}
              onChange={(v) => onChange({ setting: v })}
            />
            {visit.setting === "community" && (
              <>
                <TextField
                  label="Place"
                  required
                  value={visit.placeName}
                  onChange={(v) => onChange({ placeName: v })}
                  error={error("visit.place")}
                  placeholder="School or centre name"
                />
                <TextField
                  label="Address of the place"
                  required
                  value={visit.placeAddress}
                  onChange={(v) => onChange({ placeAddress: v })}
                />
              </>
            )}
            <div className="md:col-span-2">
              <TextField
                label="Reason, in the patient's words"
                required
                value={visit.reason}
                onChange={(v) => onChange({ reason: v })}
                error={error("visit.reason")}
                placeholder="Getting dressed has become hard since the fall"
              />
            </div>
          </div>
          <ClinicianPicker
            openTimesPath={(id) => `/api/care/therapists/${id}/open-times?days=120`}
            loading={!options.data}
            clinicians={clinicians}
            discipline={chosen?.discipline ?? ""}
            therapistId={visit.therapistId}
            start={visit.start}
            onPick={(id) => onChange({ therapistId: id, start: "" })}
            onStart={(s) => onChange({ start: s })}
            {...(error("visit.therapistId") || error("visit.start")
              ? { error: error("visit.therapistId") ?? error("visit.start") ?? "" }
              : {})}
          />
        </div>
      )}
    </Group>
  );
}
