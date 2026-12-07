"use client";

import { CalendarPlus, Flag } from "lucide-react";
import { useState } from "react";
import { Signature } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import {
  closureChoices,
  closureLabel,
  closureOwners,
  closureRules,
  openClosures,
  serviceDeliveredLabel,
  servicesDelivered,
  type ClosureChoice,
  type ServiceDelivered,
} from "@/lib/live/intake";
import type { SessionFull } from "@/lib/live/sessions";
import { slotLabel } from "@/lib/live/time";
import { DateField, TextArea } from "../form-bits";
import { FCard } from "../funding-bits";
import { AddPatientForm } from "./add-patient-form";

type Post = (body: unknown, ok: string, detail?: string) => Promise<boolean>;

/** Choices that only make sense once a care plan exists, or before one does. */
const choicesFor = (p: SessionFull): ClosureChoice[] =>
  closureChoices.filter((c) =>
    c === "continue-plan" ? Boolean(p.planId) : c === "start-plan" ? !p.planId : true,
  );

/**
 * After signing: what the visit actually was, and what happens next. Open next actions become a
 * task with an owner and a due date; a follow-up can be booked straight away and stays linked.
 */
export function VisitClosure({ p, post }: { p: SessionFull; post: Post }) {
  // An assessment chosen at the visit makes "Assessment" the starting answer; the clinician decides.
  const [delivered, setDelivered] = useState<ServiceDelivered>(
    p.assessmentChoice && ["formal", "only"].includes(p.assessmentChoice.choice)
      ? "assessment"
      : "therapy",
  );
  const [choice, setChoice] = useState<ClosureChoice>("none");
  const [focus, setFocus] = useState("");
  const [owner, setOwner] = useState<(typeof closureOwners)[number]>("Scheduling");
  const [due, setDue] = useState("");
  const [tried, setTried] = useState(false);
  const [booking, setBooking] = useState(false);
  const c = p.closure;

  if (c) {
    const needsBooking = c.choice === "book-follow-up" && !c.nextAppointment;
    return (
      <FCard
        icon={Flag}
        title="Next action"
        sub="Recorded at sign-off. Tasks and visits it led to stay linked to this visit."
        footer={
          needsBooking &&
          p.canEdit && (
            <Button size="sm" variant="primary" onClick={() => setBooking(true)}>
              <CalendarPlus className="size-3.5" aria-hidden="true" />
              Book the follow-up now
            </Button>
          )
        }
      >
        <div className="flex flex-col gap-2 text-small text-ink-700">
          <p className="flex flex-wrap items-center gap-2">
            <Tag tone="outline">{serviceDeliveredLabel[c.serviceDelivered]}</Tag>
            <Tag tone={openClosures.includes(c.choice) && !c.nextAppointment ? "watch" : "healthy"}>
              {closureLabel[c.choice]}
            </Tag>
          </p>
          {c.nextFocus && <p className="text-ink-900">{c.nextFocus}</p>}
          {c.owner && c.dueDate && (
            <p>
              {c.owner} team, due {c.dueDate.split("-").reverse().join("/")}
            </p>
          )}
          {c.taskId && (
            <ButtonLink size="sm" variant="ghost" href={`/care/operations/tasks/${c.taskId}`}>
              Open the task
            </ButtonLink>
          )}
          {c.nextAppointment && (
            <p>
              Follow-up booked: <span className="font-mono">{c.nextAppointment.ref}</span>,{" "}
              {slotLabel(c.nextAppointment.start)}
            </p>
          )}
          <Signature name={c.byName} when={slotLabel(c.at)} label="Closed by" />
        </div>
        {booking && (
          <Sheet
            title="Book the follow-up"
            description="Linked to this visit. When it's booked, the follow-up task is marked done."
            onClose={() => setBooking(false)}
            size="lg"
            fluid
          >
            <AddPatientForm
              mode="book"
              scope="therapist"
              patient={{ id: p.clientId, name: p.participant, mrn: p.participantId || null }}
              prefill={{
                discipline: p.discipline,
                therapistId: p.therapistId,
                visitPurpose: "follow-up",
                reason: c.nextFocus,
                followUpOf: p.id,
              }}
            />
          </Sheet>
        )}
      </FCard>
    );
  }

  if (!p.canEdit) return null;
  const open = openClosures.includes(choice);
  const problems = Object.fromEntries(
    closureRules({ choice, dueDate: due, nextFocus: focus }).map((i) => [
      i.path.join("."),
      i.message,
    ]),
  );
  return (
    <FCard
      icon={Flag}
      title="What happens next"
      sub="Record what the visit was and the next action. Nothing is booked or changed without you."
      footer={
        <Button
          variant="primary"
          onClick={() => {
            setTried(true);
            if (Object.keys(problems).length) return;
            void post(
              {
                type: "closure",
                serviceDelivered: delivered,
                choice,
                nextFocus: focus,
                owner,
                dueDate: open ? due : "",
              },
              "Next action recorded",
              open ? `A task goes to the ${owner.toLowerCase()} team` : undefined,
            );
          }}
        >
          Record next action
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Pills
          label="What the visit was"
          options={servicesDelivered.map((s) => [s, serviceDeliveredLabel[s]] as const)}
          value={delivered}
          onChange={setDelivered}
        />
        <Pills
          label="Next action"
          options={choicesFor(p).map((x) => [x, closureLabel[x]] as const)}
          value={choice}
          onChange={setChoice}
        />
        <TextArea
          label={
            choice === "assessment-needed" ? "Why a fuller assessment is needed" : "Next focus"
          }
          required={choice === "assessment-needed"}
          value={focus}
          onChange={setFocus}
          rows={2}
          error={tried ? problems.nextFocus : undefined}
        />
        {open && (
          <div className="grid gap-4 md:grid-cols-2">
            <Pills
              label="Owner"
              options={closureOwners.map((o) => [o, `${o} team`] as const)}
              value={owner}
              onChange={setOwner}
            />
            <DateField
              label="Due"
              required
              value={due}
              onChange={setDue}
              error={tried ? problems.dueDate : undefined}
            />
          </div>
        )}
      </div>
    </FCard>
  );
}

function Pills<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-caption font-semibold text-ink-700">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            className={
              value === id
                ? "h-9 cursor-pointer rounded-full border border-accent-fill bg-accent-fill px-3.5 text-small font-semibold text-on-accent"
                : "h-9 cursor-pointer rounded-full border border-border-strong bg-surface px-3.5 text-small text-ink-900 hover:border-accent hover:bg-accent-tint"
            }
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
