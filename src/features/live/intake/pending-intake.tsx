"use client";

import { ClipboardCheck, Settings2 } from "lucide-react";
import { useState } from "react";
import { RuleMark } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { disciplines, fundingStreams, type Discipline } from "@/lib/live/catalogue";
import { api, useResource, useToday } from "@/lib/live/client";
import { clinicalRules, fundingRules } from "@/lib/live/form-schemas";
import {
  completeIntakeSchema,
  emptySection,
  intakeSectionInfo,
  pendingSummary,
  toggleSections,
  type IntakeSection,
  type IntakeSettings,
  type IntakeSettingsDto,
  type PendingIntakeDto,
  type ToggleSection,
} from "@/lib/live/intake";
import { slotLabel } from "@/lib/live/time";
import { Skeleton } from "../bits";
import { DateField, TextField } from "../form-bits";
import { IntakeToggle, SectionBody, type AllSectionValues } from "./intake-sections";

const ENDPOINT = "/api/care/patients/intake";

/**
 * Patients booked with details still to come. Intake works down the list, soonest visit first,
 * and finishes each record with the same sections the booking form uses.
 */
export function PendingIntake() {
  const list = useResource<{ patients: PendingIntakeDto[] }>(ENDPOINT, (e) => e.type === "care");
  const rules = useResource<IntakeSettingsDto>("/api/care/intake/settings");
  const [open, setOpen] = useState<PendingIntakeDto | null>(null);
  const [editRules, setEditRules] = useState(false);
  const rows = list.data?.patients ?? [];

  return (
    <div className="flex flex-col gap-4">
      {rules.data && <IntakeRulesSummary dto={rules.data} onEdit={() => setEditRules(true)} />}
      <section className="rounded-card border border-border bg-surface">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-section font-semibold text-ink-900">Records to finish</h2>
            <p className="text-small text-ink-700">
              Booked with only the basics. Finish each record before the visit, soonest first.
            </p>
          </div>
          <RuleMark>Rule</RuleMark>
        </header>
        {list.error && !list.data ? (
          <div className="flex items-center gap-3 px-5 py-4 text-small text-over">
            {list.error}
            <Button size="sm" onClick={list.reload}>
              Retry
            </Button>
          </div>
        ) : !list.data ? (
          <div className="p-5">
            <Skeleton className="h-40" />
          </div>
        ) : rows.length === 0 ? (
          <div className="m-5 rounded-card border border-dashed border-border p-6 text-center text-small text-ink-500">
            Every booked patient&apos;s intake is complete.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-small">
              <thead className="bg-sunken">
                <tr>
                  {["Patient", "Still to complete", "Next visit", "Booked by", ""].map((h) => (
                    <th key={h} className="px-5 py-2 text-left label-caps text-ink-500">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.clientId} className="border-t border-border">
                    <td className="px-5 py-3">
                      <a
                        href={`/care/${r.clientId}`}
                        className="font-semibold text-ink-900 hover:text-accent"
                      >
                        {r.name}
                      </a>
                      {r.mrn && (
                        <span className="block font-mono text-caption text-ink-500">{r.mrn}</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <span className="flex flex-wrap gap-1">
                        {r.pending.map((s) => (
                          <span
                            key={s}
                            className="rounded-tag border border-border-strong px-1.5 py-0.5 text-caption text-ink-700"
                          >
                            {intakeSectionInfo[s].pending}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-ink-700">
                      {r.nextVisit ? (
                        <>
                          {slotLabel(r.nextVisit.start)}
                          <span className="block text-caption text-ink-500">
                            {r.nextVisit.therapist} ·{" "}
                            <span className="font-mono">{r.nextVisit.ref}</span>
                          </span>
                        </>
                      ) : (
                        <span className="text-ink-500">No visit booked</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-ink-700">
                      {r.bookedBy}
                      <span className="block text-caption text-ink-500">
                        {new Date(r.bookedAt).toLocaleDateString("en-AU", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          timeZone: "Australia/Brisbane",
                        })}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button size="sm" onClick={() => setOpen(r)}>
                        <ClipboardCheck className="size-3.5" aria-hidden="true" />
                        Complete intake
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {open && (
        <CompleteIntakeSheet
          patient={open}
          canClinical={rules.data?.canClinical ?? false}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            list.reload();
          }}
        />
      )}
      {editRules && rules.data && (
        <IntakeRulesSheet
          dto={rules.data}
          onClose={() => setEditRules(false)}
          onSaved={() => {
            setEditRules(false);
            rules.reload();
          }}
        />
      )}
    </div>
  );
}

const blankValues = (): AllSectionValues => ({
  address: emptySection("address"),
  representative: emptySection("representative"),
  funding: emptySection("funding"),
  referral: emptySection("referral"),
  clinical: emptySection("clinical"),
  communication: emptySection("communication"),
  consents: emptySection("consents"),
  emergency: emptySection("emergency"),
});

function setPath<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split(".");
  if (head === undefined) return obj;
  const current = obj as Record<string, unknown>;
  return {
    ...current,
    [head]: rest.length ? setPath(current[head], rest.join("."), value) : value,
  } as T;
}

/**
 * Finishes one patient's intake. Only what is still pending is offered; each section is switched
 * on to record it, or marked as not applicable with a reason.
 */
export function CompleteIntakeSheet({
  patient,
  canClinical,
  onClose,
  onDone,
}: {
  patient: Pick<PendingIntakeDto, "clientId" | "name" | "pending">;
  canClinical: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const today = useToday() ?? "";
  const offered = toggleSections.filter(
    (s) => patient.pending.includes(s) && (s !== "clinical" || canClinical),
  );
  const [on, setOn] = useState<Set<ToggleSection>>(new Set());
  const [values, setValues] = useState<AllSectionValues>(blankValues);
  const [na, setNa] = useState<Partial<Record<ToggleSection, string>>>({});
  const [dob, setDob] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const payload = {
    sections: Object.fromEntries([...on].map((s) => [s, values[s]])),
    notApplicable: Object.fromEntries(
      Object.entries(na).filter(([s]) => !on.has(s as ToggleSection)),
    ),
    dateOfBirth: dob,
  };
  const errors: Record<string, string> = {};
  const parsed = completeIntakeSchema.safeParse(payload);
  for (const i of parsed.success ? [] : parsed.error.issues) {
    errors[i.path.map(String).join(".")] ??= i.message;
  }
  if (on.has("funding")) {
    for (const i of fundingRules(values.funding, ["sections", "funding"])) {
      errors[i.path.join(".")] ??= i.message;
    }
  }
  if (on.has("clinical")) {
    for (const i of clinicalRules(values.clinical, ["sections", "clinical"])) {
      errors[i.path.join(".")] ??= i.message;
    }
  }
  for (const [s, reason] of Object.entries(payload.notApplicable)) {
    if (!String(reason).trim()) errors[`notApplicable.${s}`] = "Say why it doesn't apply";
  }
  if (dob && today && dob > today) errors.dateOfBirth = "The date of birth can't be in the future";
  const nothing = on.size === 0 && Object.keys(payload.notApplicable).length === 0 && !dob;
  const err = (k: string) => (tried ? errors[k] : undefined);
  const problems = (s: ToggleSection) =>
    tried ? Object.keys(errors).filter((k) => k.startsWith(`sections.${s}.`)).length : 0;

  async function save() {
    setTried(true);
    setError(null);
    if (Object.keys(errors).length || nothing) return;
    setBusy(true);
    try {
      const r = await api<{ state: string; pending: IntakeSection[] }>(
        `/api/care/patients/${patient.clientId}/intake`,
        { body: payload },
      );
      toast(r.state === "complete" ? "Intake complete" : "Intake saved", {
        tone: "success",
        detail: r.pending.length
          ? `Still to complete: ${pendingSummary(r.pending).toLowerCase()}.`
          : `${patient.name}'s record is complete.`,
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={`Complete intake: ${patient.name}`}
      description="Switch on each part you now have. Anything that doesn't apply can be marked so, with a reason."
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save intake"}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {tried && nothing && (
            <span className="text-caption text-over">Switch on or mark at least one part.</span>
          )}
          {tried && Object.keys(errors).length > 0 && (
            <span role="alert" className="text-caption text-over">
              {Object.keys(errors).length} answer{Object.keys(errors).length === 1 ? "" : "s"} need
              attention.
            </span>
          )}
          {error && (
            <span role="alert" className="text-caption text-over">
              {error}
            </span>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {patient.pending.includes("dateOfBirth") && (
          <div className="rounded-card border border-border bg-surface px-4 py-3">
            <DateField
              label="Date of birth"
              value={dob}
              onChange={setDob}
              error={err("dateOfBirth")}
            />
          </div>
        )}
        {offered.map((s) => (
          <div key={s}>
            <IntakeToggle
              title={intakeSectionInfo[s].title}
              on={on.has(s)}
              onToggle={() =>
                setOn((all) => {
                  const next = new Set(all);
                  if (next.has(s)) next.delete(s);
                  else next.add(s);
                  return next;
                })
              }
              summary={
                on.has(s)
                  ? "Saved as complete"
                  : na[s] !== undefined
                    ? "Will be marked as not applicable"
                    : "Still pending"
              }
              problems={problems(s)}
              notApplicable={na[s]}
              onNotApplicable={(reason) =>
                setNa((all) => {
                  const next = { ...all };
                  if (reason === undefined) delete next[s];
                  else next[s] = reason;
                  return next;
                })
              }
            >
              <SectionBody
                section={s}
                values={values}
                set={(path, v) => setValues((all) => ({ ...all, [s]: setPath(all[s], path, v) }))}
                err={(path) => err(`sections.${s}.${path}`)}
                today={today}
              />
            </IntakeToggle>
            {err(`notApplicable.${s}`) && (
              <p className="mt-1 text-caption font-medium text-over">{err(`notApplicable.${s}`)}</p>
            )}
          </div>
        ))}
        {patient.pending.includes("clinical") && !canClinical && (
          <p className="rounded-card border border-dashed border-border px-4 py-3 text-caption text-ink-500">
            Clinical and safety details are recorded by intake staff.
          </p>
        )}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ intake rules */

const ruleSections: ToggleSection[] = [
  "address",
  "representative",
  "consents",
  "emergency",
  "communication",
];

function IntakeRulesSummary({ dto, onEdit }: { dto: IntakeSettingsDto; onEdit: () => void }) {
  const s = dto.settings;
  const byFunding = Object.entries(s.requiredByFunding).filter(([, list]) => list?.length);
  return (
    <section className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-border bg-surface px-5 py-4">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-small font-semibold text-ink-900">
          Intake rules for booking <RuleMark>Rule</RuleMark>
        </p>
        <ul className="mt-1 flex flex-col gap-0.5 text-caption text-ink-700">
          <li>
            {s.directVisits === "all"
              ? "Every discipline can be booked without a referral."
              : `Booked without a referral: ${s.directVisits.join(", ") || "none"}.`}
          </li>
          <li>
            {s.allowDobSkip
              ? "A booking can go ahead without a date of birth, with a reason."
              : "A date of birth is needed to book."}
          </li>
          <li>
            {s.clinicSite?.name.trim()
              ? `Clinic visits are booked at ${s.clinicSite.name}.`
              : "No clinic site is set, so clinic visits can't be booked."}
          </li>
          {s.requiredAlways.length > 0 && (
            <li>Needed for every booking: {pendingSummary(s.requiredAlways).toLowerCase()}.</li>
          )}
          {byFunding.map(([stream, list]) => (
            <li key={stream}>
              Needed for {stream} patients: {pendingSummary(list ?? []).toLowerCase()}.
            </li>
          ))}
        </ul>
        {dto.updatedBy && (
          <p className="mt-1 text-caption text-ink-500">Last changed by {dto.updatedBy}.</p>
        )}
      </div>
      {dto.canChange ? (
        <Button size="sm" onClick={onEdit}>
          <Settings2 className="size-3.5" aria-hidden="true" />
          Change rules
        </Button>
      ) : (
        <span className="text-caption text-ink-500">Set by the clinical lead</span>
      )}
    </section>
  );
}

function IntakeRulesSheet({
  dto,
  onClose,
  onSaved,
}: {
  dto: IntakeSettingsDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [s, setS] = useState<IntakeSettings>(dto.settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const some = s.directVisits === "all" ? null : s.directVisits;

  const toggleIn = <T,>(list: readonly T[], item: T) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/care/intake/settings", { method: "PUT", body: s });
      toast("Intake rules saved", { tone: "success" });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save.");
    } finally {
      setBusy(false);
    }
  }

  const row = (
    label: string,
    list: readonly ToggleSection[],
    onChange: (l: ToggleSection[]) => void,
  ) => (
    <tr key={label} className="border-t border-border">
      <th scope="row" className="py-2 pr-3 text-left text-small font-medium text-ink-900">
        {label}
      </th>
      {ruleSections.map((sec) => (
        <td key={sec} className="px-2 py-2 text-center">
          <input
            type="checkbox"
            aria-label={`${label}: ${intakeSectionInfo[sec].title}`}
            checked={list.includes(sec)}
            onChange={() => onChange(toggleIn(list, sec))}
            className="size-4 accent-(--color-accent-fill)"
          />
        </td>
      ))}
    </tr>
  );

  return (
    <Sheet
      title="Intake rules for booking"
      description="What a booking needs before it can be confirmed. Anything not required here can be left for intake to complete."
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save rules"}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {error && (
            <span role="alert" className="text-caption text-over">
              {error}
            </span>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <section className="flex items-start justify-between gap-4 rounded-card border border-border bg-surface px-4 py-3">
          <div>
            <p className="text-small font-semibold text-ink-900">
              Allow booking without a date of birth
            </p>
            <p className="text-caption text-ink-500">
              Staff give a reason, and the date of birth stays on the pending list.
            </p>
          </div>
          <Switch
            on={s.allowDobSkip}
            label="Allow booking without a date of birth"
            onToggle={() => setS({ ...s, allowDobSkip: !s.allowDobSkip })}
          />
        </section>

        <section className="rounded-card border border-border bg-surface px-4 py-3">
          <p className="text-small font-semibold text-ink-900">Clinic site</p>
          <p className="text-caption text-ink-500">
            Where clinic visits happen. Leave it blank and clinic visits can&apos;t be booked.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <TextField
              label="Clinic name"
              value={s.clinicSite?.name ?? ""}
              onChange={(v) =>
                setS({ ...s, clinicSite: { name: v, address: s.clinicSite?.address ?? "" } })
              }
            />
            <TextField
              label="Clinic address"
              value={s.clinicSite?.address ?? ""}
              onChange={(v) =>
                setS({ ...s, clinicSite: { name: s.clinicSite?.name ?? "", address: v } })
              }
            />
          </div>
        </section>

        <section className="rounded-card border border-border bg-surface px-4 py-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-small font-semibold text-ink-900">
                Every discipline can be booked without a referral
              </p>
              <p className="text-caption text-ink-500">
                Switch off to choose which disciplines can. The others need the referral section.
              </p>
            </div>
            <Switch
              on={!some}
              label="Every discipline can be booked without a referral"
              onToggle={() => setS({ ...s, directVisits: some ? "all" : [...disciplines] })}
            />
          </div>
          {some && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {disciplines.map((d) => (
                <label
                  key={d}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-control border px-3 py-2 text-small",
                    some.includes(d) ? "border-accent bg-accent-tint" : "border-border",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={some.includes(d)}
                    onChange={() => setS({ ...s, directVisits: toggleIn<Discipline>(some, d) })}
                    className="size-4 accent-(--color-accent-fill)"
                  />
                  {d}
                </label>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-card border border-border bg-surface px-4 py-3">
          <p className="text-small font-semibold text-ink-900">
            Needed before a booking is confirmed
          </p>
          <p className="text-caption text-ink-500">
            Ticked parts lock on in the booking form, with the reason shown.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="pb-1 text-left label-caps text-ink-500">Patients</th>
                  {ruleSections.map((sec) => (
                    <th key={sec} className="px-2 pb-1 text-center label-caps text-ink-500">
                      {intakeSectionInfo[sec].pending}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {row("Every patient", s.requiredAlways, (l) => setS({ ...s, requiredAlways: l }))}
                {fundingStreams.map((stream) =>
                  row(`${stream}`, s.requiredByFunding[stream] ?? [], (l) =>
                    setS({ ...s, requiredByFunding: { ...s.requiredByFunding, [stream]: l } }),
                  ),
                )}
              </tbody>
            </table>
          </div>
        </section>
        <p className="flex items-center gap-2 text-caption text-ink-500">
          <Tag tone="outline">Rule</Tag> These are configured rules, applied the same way to every
          booking. They never decide anything clinical.
        </p>
      </div>
    </Sheet>
  );
}
