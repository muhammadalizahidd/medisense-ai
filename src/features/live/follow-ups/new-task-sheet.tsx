"use client";

import { useState, type ReactNode } from "react";
import { AiIcon } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { DateInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { Sheet, inputClass } from "@/components/ui/sheet";
import type { Category } from "@/lib/live/coord";
import { useNow } from "@/lib/live/client";
import { kinds, type FollowUp, type Kind } from "@/lib/live/follow-ups";
import { ops } from "../ops-bits";
import { businessDaysAfter, dueAtOf, isoDay } from "./dates";
import { Pill } from "./filters-sheet";
import { adminOwner, type TaskOptions } from "./options";
import { kindLook } from "./parts";

const categoryOf: Record<Kind, Category> = {
  Call: "Patient Communication",
  "Check-in call": "Patient Communication",
  "Equipment request": "Clinical Follow-up",
  Booking: "Appointment Request",
  "Home program": "Patient Communication",
  Referral: "Referral",
  "Letter or report": "Documentation",
  Other: "Other",
};

function Block({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-col gap-2">
      <span className="label-caps text-ink-500">{label}</span>
      {children}
      {error && <span className="text-caption font-medium text-over">{error}</span>}
    </div>
  );
}

export function NewTaskSheet({
  options,
  me,
  from,
  onClose,
  onCreated,
}: {
  options: TaskOptions;
  me: { id: string; name: string };
  /** An AI suggestion the form starts from. */
  from?: FollowUp;
  onClose: () => void;
  onCreated: () => void;
}) {
  const now = useNow() ?? 0;
  const [title, setTitle] = useState(from?.title ?? "");
  const [kind, setKind] = useState<Kind>(from?.kind ?? "Call");
  const [clientId, setClientId] = useState(from?.task.clientId ?? "");
  const [linked, setLinked] = useState("");
  const [owner, setOwner] = useState(me.id);
  const [other, setOther] = useState(false);
  const [due, setDue] = useState(from?.dueAt ? isoDay(from.dueAt) : "");
  const [details, setDetails] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const patient = options.participants.find((p) => p.clientId === clientId);
  const admin = adminOwner(options);
  const others = options.staff.filter(
    (s) => s.id !== me.id && (s.role !== "Clinician" || (patient?.team.includes(s.id) ?? false)),
  );
  const links = [...(from ? [from.ref] : []), ...(patient?.links ?? [])];
  const nextVisit = patient?.nextVisit ? isoDay(Date.parse(patient.nextVisit)) : "";
  const quick = [
    { label: "Tomorrow", day: isoDay(now + 86_400_000) },
    { label: "Next visit", day: nextVisit },
    { label: "+2 business days", day: businessDaysAfter(now, 2) },
  ];
  const errors = {
    title: title.trim().length < 3 ? "Write what needs doing." : "",
    patient: patient ? "" : "Choose a patient.",
    due: due ? "" : "Choose a due date.",
  };

  async function create() {
    setTried(true);
    if (!patient || errors.title || errors.due) return;
    setBusy(true);
    const toAdmin = options.staff.find((s) => s.id === owner)?.role !== "Clinician";
    const res = await ops<{ id: string }>(
      "/api/care/coordination",
      {
        title: title.trim(),
        category: toAdmin ? "Administrative Handoff" : categoryOf[kind],
        clientId,
        needId: patient.needs[0]?.id ?? "",
        assigneeId: owner,
        priority: "Normal",
        dueAt: dueAtOf(due),
        noDue: false,
        reminder: "24h Before",
        visibility: "Care Team",
        instructions: details.trim().length >= 5 ? details.trim() : `Task: ${title.trim()}`,
        checklist: [],
        open: true,
        urgentDetail: "",
        followUp: { kind, ref: linked || "Added by hand", refNote: "" },
        ...(from ? { suggestionId: from.id } : {}),
      },
      "Task created",
    );
    setBusy(false);
    if (res) onCreated();
  }

  return (
    <Sheet
      title="New task"
      size="drawer-wide"
      description="A task between visits · every task has an owner and a due date"
      onClose={onClose}
      footer={
        <>
          <p className="mr-auto text-caption text-ink-500">
            {patient
              ? `Shows on Tasks and on ${patient.name.split(" ")[0]}'s profile`
              : "Shows on Tasks"}
          </p>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void create()}>
            Create task
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        {from && (
          <div data-ai-only className="rounded-card p-3 surface-draft">
            <p className="flex items-center gap-2 text-small font-bold text-ink-900">
              <AiIcon className="size-4" /> Filled from an AI suggestion
            </p>
            <p className="mt-1 text-small text-ink-700">{from.refNote}</p>
          </div>
        )}
        <Block label="What needs doing *" error={tried ? errors.title : ""}>
          <input
            aria-label="What needs doing"
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Call the GP about the referral letter"
          />
        </Block>
        <Block label="Type">
          <div role="radiogroup" aria-label="Type" className="flex flex-wrap gap-2">
            {kinds.map((k) => {
              const Icon = kindLook[k].icon;
              return (
                <Pill key={k} radio on={kind === k} onClick={() => setKind(k)}>
                  <Icon className="size-4" aria-hidden="true" />
                  {k}
                </Pill>
              );
            })}
          </div>
        </Block>
        <div className="grid gap-4 sm:grid-cols-2">
          <Block label="Patient *" error={tried ? errors.patient : ""}>
            <Select
              aria-label="Patient"
              value={clientId}
              onChange={(e) => {
                setClientId(e.target.value);
                setLinked("");
                setOwner(me.id);
              }}
            >
              <option value="">Choose a patient</option>
              {options.participants.map((p) => (
                <option key={p.clientId} value={p.clientId}>
                  {p.name}
                </option>
              ))}
            </Select>
            {patient?.program && (
              <span>
                <ProgramTag program={patient.program} />
              </span>
            )}
          </Block>
          <Block label="Linked to">
            <Select
              aria-label="Linked to"
              value={linked}
              onChange={(e) => setLinked(e.target.value)}
            >
              <option value="">Nothing linked</option>
              {links.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </Select>
          </Block>
          <Block label="Owner *">
            <div role="radiogroup" aria-label="Owner" className="flex flex-wrap gap-2">
              <Pill
                radio
                on={!other && owner === me.id}
                onClick={() => {
                  setOwner(me.id);
                  setOther(false);
                }}
              >
                Me ({me.name.split(" ")[0]})
              </Pill>
              {admin && (
                <Pill
                  radio
                  on={!other && owner === admin.id}
                  onClick={() => {
                    setOwner(admin.id);
                    setOther(false);
                  }}
                >
                  Admin team
                </Pill>
              )}
              <Pill radio on={other} onClick={() => setOther(true)}>
                Other
              </Pill>
            </div>
            {other && (
              <Select aria-label="Person" value={owner} onChange={(e) => setOwner(e.target.value)}>
                <option value={me.id}>Choose a person</option>
                {others.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.role}
                  </option>
                ))}
              </Select>
            )}
          </Block>
          <Block label="Due *" error={tried ? errors.due : ""}>
            <DateInput
              aria-label="Due date"
              className={inputClass}
              value={due}
              min={now ? isoDay(now) : undefined}
              onChange={(e) => setDue(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              {quick.map((q) =>
                q.day ? (
                  <Pill key={q.label} radio on={due === q.day} onClick={() => setDue(q.day)}>
                    {q.label}
                  </Pill>
                ) : null,
              )}
            </div>
          </Block>
        </div>
        <Block label="Details">
          <textarea
            aria-label="Details"
            rows={3}
            className={`${inputClass} h-auto py-2`}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Optional"
          />
        </Block>
        {patient && (kind === "Letter or report" || kind === "Referral") && (
          <p className="flex justify-between gap-3 text-small text-ink-700">
            Consent to share
            <b className={patient.consent ? "text-healthy" : "text-watch"}>
              {patient.consent ?? "Not recorded"}
            </b>
          </p>
        )}
      </div>
    </Sheet>
  );
}
