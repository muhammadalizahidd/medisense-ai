"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateTimeInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { Field, Sheet, inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api, useResource } from "@/lib/live/client";
import type { TaskAction, TaskFull } from "@/lib/live/coord";
import { finishResults, type FinishResult, type FollowUp } from "@/lib/live/follow-ups";
import { nowInput } from "@/lib/live/time";

const count = (n: number) => `${n} task${n === 1 ? "" : "s"}`;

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

export const finishAction = (result: FinishResult, note: string): TaskAction => ({
  type: "finish",
  result,
  note,
  dueAt: "",
  next: null,
});

type Props = { items: FollowUp[]; onClose: () => void; onSaved: () => void };

/** One outcome for several tasks. "Couldn't reach" needs its own date, so it is one at a time. */
export function DoneSheet({ items, onClose, onSaved }: Props) {
  const [result, setResult] = useState<FinishResult>("Done");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title={`Mark ${items.length} done`}
      description="The same outcome is recorded on each."
      onClose={onClose}
      above
      footer={
        <Button
          variant="primary"
          loading={busy}
          disabled={note.trim().length < 3}
          onClick={async () => {
            setBusy(true);
            await act(items, () => finishAction(result, note.trim()), "Marked done");
            onSaved();
          }}
        >
          Mark done
        </Button>
      }
    >
      <Field label="Outcome">
        <Select value={result} onChange={(e) => setResult(e.target.value as FinishResult)}>
          {finishResults
            .filter((r) => r !== "Couldn't reach")
            .map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
        </Select>
      </Field>
      <div className="mt-3">
        <Field label="What happened?">
          <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
        </Field>
      </div>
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
      above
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
      description="Every task keeps a due date."
      onClose={onClose}
      above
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
