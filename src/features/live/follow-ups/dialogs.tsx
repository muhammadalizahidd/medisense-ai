"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateTimeInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { Field, Sheet, inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api, useResource } from "@/lib/live/client";
import { needsOutcome, type TaskAction, type TaskFull } from "@/lib/live/coord";
import type { FollowUp } from "@/lib/live/follow-ups";
import { nowInput } from "@/lib/live/time";

const count = (n: number) => `${n} follow-up${n === 1 ? "" : "s"}`;

/** Runs one action on each follow-up and reports the result once. */
export async function act(items: FollowUp[], action: (i: FollowUp) => TaskAction, ok: string) {
  let worked = 0;
  let problem = "";
  for (const i of items) {
    try {
      await api(`/api/care/coordination/${i.id}`, { body: action(i) });
      worked += 1;
    } catch (e) {
      problem = e instanceof Error ? e.message : "";
    }
  }
  if (worked) toast(ok, { tone: "success", detail: count(worked) });
  if (problem) toast("Couldn't do that", { tone: "error", detail: problem });
  return worked;
}

export const completeAction = (outcome: string): TaskAction => ({
  type: "status",
  to: "Completed",
  reason: "",
  outcome,
});

export const asksOutcome = (items: FollowUp[]) =>
  items.some((i) => needsOutcome.includes(i.task.category) || i.task.category === "Documentation");

type Props = { items: FollowUp[]; onClose: () => void; onSaved: () => void };

export function DoneSheet({ items, onClose, onSaved }: Props) {
  const [outcome, setOutcome] = useState("Completed as planned.");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title={items.length === 1 ? "Mark done" : `Mark ${items.length} done`}
      description={items.length === 1 ? items[0]?.title : "The same outcome is recorded on each."}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={outcome.trim().length < 5}
          onClick={async () => {
            setBusy(true);
            await act(items, () => completeAction(outcome.trim()), "Marked done");
            onSaved();
          }}
        >
          Mark done
        </Button>
      }
    >
      <Field label="What happened?">
        <textarea
          rows={3}
          value={outcome}
          onChange={(e) => setOutcome(e.target.value)}
          className={`${inputClass} h-auto py-2`}
        />
      </Field>
      <p className="mt-2 text-caption text-ink-500">Kept in the follow-up&rsquo;s history.</p>
    </Sheet>
  );
}

export function ReassignSheet({ items, onClose, onSaved }: Props) {
  // Who may own it depends on the patient's record; the server checks each one again.
  const detail = useResource<{ task: TaskFull }>(
    items[0] ? `/api/care/coordination/${items[0].id}` : null,
  );
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const people = detail.data?.task.assignable ?? [];
  return (
    <Sheet
      title={`Reassign ${count(items.length)}`}
      description="The new owner is notified."
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={!who}
          onClick={async () => {
            setBusy(true);
            await act(items, () => ({ type: "assign", assigneeId: who, reason: "" }), "Reassigned");
            onSaved();
          }}
        >
          Reassign
        </Button>
      }
    >
      <Field label="New owner">
        <Select value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">{detail.loading ? "Loading…" : "Choose a person"}</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.role}
            </option>
          ))}
        </Select>
      </Field>
    </Sheet>
  );
}

export function DueSheet({ items, onClose, onSaved }: Props) {
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title={`Change due date · ${count(items.length)}`}
      description="Every follow-up keeps a due date."
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={!due}
          onClick={async () => {
            setBusy(true);
            await act(
              items,
              () => ({ type: "due", dueAt: new Date(due).toISOString() }),
              "Date changed",
            );
            onSaved();
          }}
        >
          Save date
        </Button>
      }
    >
      <Field label="New due date">
        <DateTimeInput value={due} min={nowInput()} onChange={(e) => setDue(e.target.value)} />
      </Field>
    </Sheet>
  );
}
