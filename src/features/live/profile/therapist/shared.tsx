"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Sheet, inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, useResource } from "@/lib/live/client";
import type { PatientSummaryDto } from "@/lib/live/patient-summary";
import type { ScheduleRequestDto } from "@/lib/live/schedule-view";
import { todayInput } from "@/lib/live/time";
import type { AppointmentDto, ClientDetailDto } from "@/lib/live/types";
import { RequestSection } from "../../schedule/request-section";
import { TextArea, Tick } from "../../form-bits";

export function Box({
  title,
  icon,
  note,
  aside,
  children,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  note?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0 rounded-card border border-border bg-surface p-5", className)}>
      <header className="mb-2 flex flex-wrap items-center gap-2">
        {icon && <span className="text-ink-700">{icon}</span>}
        <h2 className="text-section font-bold text-ink-900">{title}</h2>
        {note && <span className="text-caption text-ink-500">{note}</span>}
        {aside && <span className="ml-auto">{aside}</span>}
      </header>
      {children}
    </section>
  );
}

const valueTones = {
  default: "text-ink-900",
  healthy: "text-healthy",
  watch: "text-watch",
  over: "text-over",
  muted: "text-ink-500",
};
export type ValueTone = keyof typeof valueTones;
export type FactRow = { name: string; value: ReactNode; tone?: ValueTone };

/** Name on the left, value on the right, a dashed line between rows. */
export function Facts({ rows }: { rows: FactRow[] }) {
  return (
    <dl className="divide-y divide-dashed divide-border text-small">
      {rows.map((r, i) => (
        <div key={`${r.name}-${i}`} className="flex items-start justify-between gap-4 py-2">
          <dt className="text-ink-700">{r.name}</dt>
          <dd
            data-no-photo
            className={cn("text-right font-semibold", valueTones[r.tone ?? "default"])}
          >
            {r.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export const consentTone = (state: string): ValueTone =>
  state === "Given" ? "healthy" : state === "Refused" || state === "Withdrawn" ? "over" : "muted";

/** The consents the therapist needs at a glance, in their own short words. */
export const consentShort: Record<string, string> = {
  "general-care": "Care and assessment",
  telehealth: "Telehealth",
  recording: "Recording clips",
  "ai-scribe": "AI note drafting",
  "share-coordinator": "Share with coordinator",
  photos: "Photos and school sharing",
};

export const consentRows = (summary: PatientSummaryDto | undefined, keys: string[]): FactRow[] =>
  keys.flatMap((key) => {
    const c = summary?.consents.find((x) => x.key === key);
    return c
      ? [{ name: consentShort[key] ?? c.label, value: c.state, tone: consentTone(c.state) }]
      : [];
  });

/** The person to ring: a current parent or guardian first, else whoever is on file. */
export function mainContact(summary: PatientSummaryDto | undefined) {
  const live = (summary?.contacts ?? []).filter((c) => c.state !== "Expired");
  return (
    live.find((c) => ["Parent", "Guardian", "Nominee"].includes(c.role)) ??
    live.find((c) => c.responsibilities.length > 0) ??
    live[0] ??
    null
  );
}

export const firstName = (name: string) => name.split(/\s+/)[0] ?? name;

export const isMine = (name: string | null | undefined, me: string | undefined) =>
  Boolean(me) && name === me;

export const settingOf = (v: AppointmentDto, p: ClientDetailDto) =>
  v.modality === "Telehealth"
    ? "Telehealth"
    : (p.needs.find((n) => n.discipline === v.discipline)?.location ?? "Home");

export const shortTherapy = (discipline: string) =>
  discipline === "Occupational Therapy" ? "OT" : discipline;

export const noteState = (v: AppointmentDto) =>
  !v.note ? "No note yet" : v.note.status === "Draft" ? "Note in draft" : "Note signed";

async function send(run: () => Promise<unknown>, done: string, after: () => void) {
  try {
    await run();
    toast(done, { tone: "success" });
    after();
  } catch (e) {
    toast("That didn't save", { tone: "error", detail: e instanceof Error ? e.message : "" });
  }
}

/** A task the therapist keeps for themselves about this patient. */
export function TaskSheet({
  clientId,
  name,
  needId,
  assigneeId,
  onClose,
  onDone,
}: {
  clientId: string;
  name: string;
  needId: string;
  assigneeId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [due, setDue] = useState(todayInput());
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title="New task"
      description={`About ${name}. It goes on your task list.`}
      onClose={onClose}
      size="sm"
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={title.trim().length < 3 || !due}
          onClick={async () => {
            setBusy(true);
            await send(
              () =>
                api("/api/care/coordination", {
                  body: {
                    title: title.trim(),
                    category: "Care Coordination",
                    clientId,
                    needId,
                    assigneeId,
                    priority: "Normal",
                    dueAt: `${due}T17:00:00+10:00`,
                    noDue: false,
                    reminder: "At Due",
                    visibility: "Care Team",
                    instructions:
                      notes.trim().length >= 5 ? notes.trim() : title.trim().padEnd(5, "."),
                    checklist: [],
                    open: true,
                    urgentDetail: "",
                  },
                }),
              "Task added",
              () => {
                onDone();
                onClose();
              },
            );
            setBusy(false);
          }}
        >
          Add task
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="What needs doing">
          <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Due">
          <input
            type="date"
            className={inputClass}
            value={due}
            min={todayInput()}
            onChange={(e) => setDue(e.target.value)}
          />
        </Field>
        <TextArea label="Notes (optional)" rows={3} value={notes} onChange={setNotes} />
      </div>
    </Sheet>
  );
}

/** Admin books visits and keeps personal details, so the therapist asks them. */
export function AskAdminSheet({
  clientId,
  kind,
  start,
  onClose,
  onDone,
}: {
  clientId: string;
  kind: "details" | "review";
  /** Words to begin from. */
  start: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [note, setNote] = useState(start);
  const [busy, setBusy] = useState(false);
  const review = kind === "review";
  return (
    <Sheet
      title={review ? "Book a plan review" : "Ask admin to update"}
      description={
        review
          ? "Admin books visits. This sends them a task."
          : "Admin keeps personal and contact details. This sends them a task."
      }
      onClose={onClose}
      size="sm"
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={note.trim().length < 5}
          onClick={async () => {
            setBusy(true);
            await send(
              () =>
                api(`/api/care/patients/${clientId}/admin-request`, {
                  body: { kind, note: note.trim() },
                }),
              "Sent to admin",
              () => {
                onDone();
                onClose();
              },
            );
            setBusy(false);
          }}
        >
          Send to admin
        </Button>
      }
    >
      <TextArea
        label={review ? "When suits, and anything they should know" : "What needs to change?"}
        required
        rows={4}
        value={note}
        onChange={setNote}
      />
    </Sheet>
  );
}

export function ClinicalSheet({
  p,
  summary,
  review,
  onClose,
  onDone,
}: {
  p: ClientDetailDto;
  summary: PatientSummaryDto;
  /** Opened to review risks: the tick starts on. */
  review: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [risks, setRisks] = useState(p.precautions ?? "");
  const [diagnosis, setDiagnosis] = useState(summary.clinical.diagnosis);
  const [medicines, setMedicines] = useState(summary.clinical.medicines);
  const [allergies, setAllergies] = useState(summary.clinical.allergies);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title={review ? "Review risks" : "Edit clinical context"}
      description="Every change is recorded in History."
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={review && !reviewed}
          onClick={async () => {
            setBusy(true);
            await send(
              () =>
                api(`/api/care/patients/${p.id}/clinical-context`, {
                  body: { risks, diagnosis, medicines, allergies, risksReviewed: reviewed },
                }),
              reviewed ? "Risks reviewed" : "Saved",
              () => {
                onDone();
                onClose();
              },
            );
            setBusy(false);
          }}
        >
          Save
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <TextArea label="Risks and precautions" rows={3} value={risks} onChange={setRisks} />
        <TextArea label="Diagnosis" rows={2} value={diagnosis} onChange={setDiagnosis} />
        <TextArea label="Medicines" rows={2} value={medicines} onChange={setMedicines} />
        <TextArea label="Allergies" rows={2} value={allergies} onChange={setAllergies} />
        <Tick checked={reviewed} onChange={setReviewed}>
          I have reviewed the risks for this patient
        </Tick>
      </div>
    </Sheet>
  );
}

export function UploadSheet({
  clientId,
  onClose,
  onDone,
}: {
  clientId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title="Upload a document"
      description="PDF, Word, JPG or PNG, up to 5 MB."
      onClose={onClose}
      size="sm"
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={!file}
          onClick={async () => {
            if (!file) return;
            setBusy(true);
            await send(
              async () => {
                const form = new FormData();
                form.set("file", file);
                const res = await fetch(`/api/care/patients/${clientId}/documents`, {
                  method: "POST",
                  body: form,
                });
                if (!res.ok) {
                  const data = (await res.json().catch(() => ({}))) as { error?: string };
                  throw new Error(data.error ?? "Try again.");
                }
              },
              "Document uploaded",
              () => {
                onDone();
                onClose();
              },
            );
            setBusy(false);
          }}
        >
          Upload
        </Button>
      }
    >
      <Field label="File">
        <input
          type="file"
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
          className={cn(inputClass, "py-2")}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </Field>
    </Sheet>
  );
}

/** A family's request on one visit, answered with the same rules as the schedule. */
export function RequestSheet({
  appointmentId,
  start,
  onClose,
  onDone,
}: {
  appointmentId: string;
  start: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const day = todayInput(new Date(start));
  const res = useResource<{ requests: ScheduleRequestDto[] }>(
    `/api/care/schedule/mine?from=${day}&to=${day}`,
    (e) => e.type === "care",
  );
  const mine = (res.data?.requests ?? []).filter((r) => r.appointmentId === appointmentId);
  return (
    <Sheet title="Change request" onClose={onClose}>
      {res.error && !res.data ? (
        <p className="text-small text-over">{res.error}</p>
      ) : !res.data ? (
        <p role="status" className="text-small text-ink-500">
          Loading the request…
        </p>
      ) : mine.length === 0 ? (
        <p className="text-small text-ink-700">This request has been answered.</p>
      ) : (
        <RequestSection
          requests={mine}
          onDone={() => {
            res.reload();
            onDone();
          }}
        />
      )}
    </Sheet>
  );
}
