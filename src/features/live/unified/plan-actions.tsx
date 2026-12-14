"use client";

import { Check, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { actionOwners, homeProgramOptions } from "@/lib/live/ot-flow";
import type { PlanFullDto } from "@/lib/live/tplan";
import { AddPill, Lab, Pills, SaveText, fieldHeight } from "./bits";
import { useUnified } from "./context";
import { planDay } from "./plan-bits";

/** Who does what, and what the patient does at home. These may change after the plan is signed. */
export function ActionsFields({ p }: { p: PlanFullDto }) {
  const { planAct } = useUnified();
  const [text, setText] = useState("");
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  const [goalId, setGoalId] = useState("");
  const goals = p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const goalNumber = (id?: string) => goals.findIndex((g) => g.id === id) + 1;
  return (
    <>
      <Lab>Actions · become follow-ups with an owner and due date</Lab>
      {p.ot.actions.length > 0 && (
        <ul className="mb-2.5 divide-y divide-dashed divide-border-strong">
          {p.ot.actions.map((x) => (
            <li
              key={x.id}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-3 py-2 text-small sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.7fr)_auto_auto]"
            >
              <span className="text-ink-900">
                {goalNumber(x.goalId) > 0 && <b className="mr-1.5">G{goalNumber(x.goalId)}</b>}
                {x.text}
              </span>
              <span>
                <span className="inline-flex min-h-8 items-center rounded-full bg-select px-3.5 text-small font-semibold text-on-select">
                  {x.owner || "Not assigned"}
                </span>
              </span>
              <span className="text-caption text-ink-500 max-sm:hidden">
                {x.due ? `Due ${planDay(x.due)}` : "No due date"}
              </span>
              <button
                type="button"
                aria-pressed={x.status === "Done"}
                aria-label={`${x.text}: done`}
                title={x.status === "Done" ? "Done" : "Mark done"}
                className={cn(
                  "flex size-9 cursor-pointer items-center justify-center rounded-control hover:bg-sunken",
                  x.status === "Done" ? "bg-healthy-bg text-healthy" : "text-ink-500",
                )}
                onClick={() =>
                  planAct(
                    {
                      type: "ot-plan",
                      actions: p.ot.actions.map((y) => {
                        if (y.id !== x.id) return y;
                        const { status, ...rest } = y;
                        return status ? rest : { ...rest, status: "Done" as const };
                      }),
                    },
                    "Action updated",
                  )
                }
              >
                <Check className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Remove ${x.text}`}
                className="flex size-9 cursor-pointer items-center justify-center rounded-control text-ink-700 hover:bg-sunken hover:text-over"
                onClick={() =>
                  planAct(
                    { type: "ot-plan", actions: p.ot.actions.filter((y) => y.id !== x.id) },
                    "Action removed",
                  )
                }
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_9rem_10rem_auto]">
        <input
          className={inputClass}
          aria-label="New action"
          placeholder="Add an action"
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Select
          aria-label="Goal this unblocks"
          className={fieldHeight}
          value={goalId}
          onChange={(e) => setGoalId(e.target.value)}
        >
          <option value="">Any goal</option>
          {goals.map((g, i) => (
            <option key={g.id} value={g.id}>{`G${i + 1}`}</option>
          ))}
        </Select>
        <Select
          aria-label="Owner"
          className={fieldHeight}
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
        >
          <option value="">Owner</option>
          {actionOwners.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </Select>
        <DateInput aria-label="Due date" value={due} onChange={(e) => setDue(e.target.value)} />
        <Button
          variant="soft"
          disabled={text.trim().length < 2}
          onClick={async () => {
            const actions = [
              ...p.ot.actions,
              {
                id: crypto.randomUUID(),
                text: text.trim(),
                owner,
                ...(due ? { due } : {}),
                ...(goalId ? { goalId } : {}),
              },
            ];
            if (await planAct({ type: "ot-plan", actions }, "Action added")) {
              setText("");
              setOwner("");
              setDue("");
              setGoalId("");
            }
          }}
        >
          Add
        </Button>
      </div>
      <Lab>Home program</Lab>
      <HomeProgramFields p={p} />
      <Lab aside="optional">Notes</Lab>
      <SaveText
        label="Plan notes"
        rows={2}
        value={p.ot.notes}
        onSave={(t) => planAct({ type: "ot-plan", notes: t }, "Saved")}
      />
    </>
  );
}

/** The home program: the usual activities, and any the therapist adds. */
export function HomeProgramFields({ p }: { p: PlanFullDto }) {
  const { planAct } = useUnified();
  const [own, setOwn] = useState("");
  const [adding, setAdding] = useState(false);
  const addOwn = async () => {
    const x = own.trim();
    setOwn("");
    setAdding(false);
    if (x && !p.ot.homeProgram.includes(x))
      await planAct({ type: "ot-plan", homeProgram: [...p.ot.homeProgram, x] }, "Added");
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Pills
        multi
        tick={false}
        label="Home program"
        options={[...new Set([...homeProgramOptions, ...p.ot.homeProgram])]}
        value={p.ot.homeProgram}
        onChange={(v) => planAct({ type: "ot-plan", homeProgram: [v].flat() }, "Saved")}
      />
      {adding ? (
        <input
          autoFocus
          className={cn(inputClass, "h-9 w-72 max-w-full")}
          aria-label="Your own home activity"
          placeholder="Type it, then press Enter"
          maxLength={200}
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          onBlur={addOwn}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setOwn("");
          }}
        />
      ) : (
        <AddPill onClick={() => setAdding(true)}>
          <Plus className="size-3.5" aria-hidden="true" /> Add your own
        </AddPill>
      )}
    </div>
  );
}
