"use client";

import { ChevronDown, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { firstName, therapistOf } from "@/lib/admin-flow/derive";
import {
  canDoService,
  coversFor,
  isChildVisit,
  isFree,
  nextFree,
  outsideHours,
  personBlock,
  planLabel,
  planReady,
  suggestPlan,
} from "@/lib/admin-flow/people";
import { clock, dayFromIso, dayShort, isoOfDay } from "@/lib/admin-flow/time";
import type { FlowState, LeavePlan, LeaveRequest, Visit } from "@/lib/admin-flow/types";
import { act } from "../use-flow";
import { Tag, type Tone } from "./bits";

export function planState(p: LeavePlan | undefined): { label: string; tone: Tone } {
  if (!p) return { label: "To plan", tone: "over" };
  if (planReady(p)) return { label: "Planned", tone: "healthy" };
  if (p.family === "asked") return { label: "Family asked", tone: "watch" };
  if (p.family === "declined") return { label: "Family said no", tone: "over" };
  return { label: "Ask family", tone: "watch" };
}

/** One booked visit during the leave, and what happens to it. */
export function PlanRow({
  state,
  leave,
  visit,
}: {
  state: FlowState;
  leave: LeaveRequest;
  visit: Visit;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const plan = leave.plans[visit.id];
  const suggestion = plan ? null : suggestPlan(state, leave, visit);
  const status = planState(plan);
  const shown = plan ?? suggestion;
  const text = shown ? planLabel(state, leave, shown) : null;
  const send = async (action: Parameters<typeof act>[0], quiet = false) => {
    setBusy(true);
    await act(action, { quiet });
    setBusy(false);
  };
  const save = (p: LeavePlan | null) =>
    send({ type: "leave.plan", id: leave.id, visitId: visit.id, plan: p }, true);
  return (
    <li
      className={cn(
        "grid items-center gap-x-4 gap-y-3 border-t border-border px-4 py-3.5 first:border-t-0 md:grid-cols-[5.5rem_minmax(7rem,10rem)_minmax(0,1fr)_6rem]",
        status.tone === "watch" && "bg-watch-bg/40",
        status.tone === "over" && "bg-over-bg/40",
      )}
    >
      <div>
        <p className="text-body font-semibold text-ink-900">{dayShort(visit.d)}</p>
        <p className="text-small text-ink-500">{clock(visit.start)}</p>
      </div>
      <div className="min-w-0">
        <p className="text-body font-semibold text-ink-900">{visit.patient}</p>
        <p className="text-small text-ink-500">
          {[
            visit.program,
            visit.type === "Session" ? "" : visit.type,
            `${visit.place}${visit.suburb && visit.place !== "Telehealth" ? `, ${visit.suburb}` : ""}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label={`Change the plan for ${visit.patient}, ${dayShort(visit.d)}`}
          className={cn(
            "flex min-h-14 min-w-0 flex-1 basis-52 cursor-pointer items-center gap-3 rounded-control border bg-surface px-3.5 py-2 text-left transition-colors duration-(--duration-fast) hover:bg-sunken",
            status.tone === "healthy" && "border-border-strong",
            status.tone === "watch" && "border-watch-dot",
            status.tone === "over" && "border-over-dot",
          )}
        >
          <span className="min-w-0 flex-1">
            <span
              className={cn("block text-body font-semibold", plan ? "text-ink-900" : "text-over")}
            >
              {plan
                ? text?.label
                : text
                  ? `Suggested: ${text.label.charAt(0).toLowerCase()}${text.label.slice(1)}`
                  : "Choose what happens"}
            </span>
            <span
              className={cn(
                "block text-small",
                !plan ? "text-over" : status.tone === "watch" ? "text-watch" : "text-ink-500",
              )}
            >
              {plan || text ? text?.sub : "No free time or colleague was found"}
            </span>
          </span>
          <ChevronDown className="size-4 flex-none text-ink-500" aria-hidden="true" />
        </button>
        {!plan && suggestion && (
          <Button variant="primary" loading={busy} onClick={() => void save(suggestion)}>
            Use
          </Button>
        )}
        {plan?.family === "to-ask" && (
          <Button
            loading={busy}
            onClick={() => void send({ type: "leave.ask", id: leave.id, visitId: visit.id })}
          >
            <Send className="size-4" aria-hidden="true" />
            Send question
          </Button>
        )}
        {plan?.family === "asked" && (
          <span className="flex gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void send({ type: "leave.answer", visitId: visit.id, agreed: true })}
            >
              Family agreed
            </Button>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void send({ type: "leave.answer", visitId: visit.id, agreed: false })}
            >
              Said no
            </Button>
          </span>
        )}
      </div>
      <div className="md:text-right">
        <Tag tone={status.tone}>{status.label}</Tag>
      </div>
      {open && (
        <PlanDialog
          state={state}
          leave={leave}
          visit={visit}
          onSave={async (p) => {
            await save(p);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </li>
  );
}

/** Every way to look after one visit: a new time, a colleague, telehealth, or cancel. */
function PlanDialog({
  state,
  leave,
  visit,
  onSave,
  onClose,
}: {
  state: FlowState;
  leave: LeaveRequest;
  visit: Visit;
  onSave: (plan: LeavePlan) => Promise<void>;
  onClose: () => void;
}) {
  const t = therapistOf(state, leave.therapistId);
  const [pick, setPick] = useState<LeavePlan | null>(leave.plans[visit.id] ?? null);
  const [day, setDay] = useState("");
  const [time, setTime] = useState(visit.start);
  const [busy, setBusy] = useState(false);
  if (!t) return null;

  const times: { d: number; start: number }[] = [];
  const taken: { d: number; start: number; length: number }[] = [];
  for (let i = 0; i < 4; i += 1) {
    const slot = nextFree(state, t, Math.max(leave.toD, 0), visit.start, visit.length, taken);
    if (!slot) break;
    times.push(slot);
    taken.push({ ...slot, length: visit.length });
  }
  const covers = coversFor(state, visit).slice(0, 5);
  const online = state.therapists
    .filter(
      (x) =>
        x.id !== t.id &&
        x.discipline === t.discipline &&
        !covers.some((c) => c.id === x.id) &&
        !personBlock(x, {
          program: visit.program,
          child: isChildVisit(state, visit),
          place: "Telehealth",
          d: visit.d,
        }) &&
        canDoService(x, visit.service) &&
        isFree(state, x, visit.d, visit.start, visit.length),
    )
    .slice(0, 4);

  const customD = day ? dayFromIso(day) : null;
  const customBlock =
    customD === null
      ? null
      : customD >= leave.fromD && customD <= leave.toD
        ? "That day is inside the leave"
        : customD < 0
          ? "That day has passed"
          : (outsideHours(state, t, customD, time, visit.length) ??
            (isFree(state, t, customD, time, visit.length, visit.id)
              ? null
              : `${firstName(t.name)} already has a visit then`));
  const isMove = (x: { d: number; start: number }) =>
    pick?.kind === "move" && pick.d === x.d && pick.start === x.start;

  return (
    <Dialog
      title={`${visit.patient}: ${dayShort(visit.d)}, ${clock(visit.start)}`}
      description={`Choose what happens to this visit while ${t.name} is away. Nobody is told until you approve the leave.`}
      size="md"
      onRequestClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!pick}
            onClick={async () => {
              if (!pick) return;
              setBusy(true);
              await onSave(pick);
              setBusy(false);
            }}
          >
            Use this plan
          </Button>
        </>
      }
    >
      <div role="radiogroup" aria-label="Plan" className="space-y-5">
        <Group title={`Move it · stays with ${firstName(t.name)}`}>
          {times.map((x) => (
            <Option
              key={`${x.d}-${x.start}`}
              on={isMove(x)}
              title={`${dayShort(x.d)}, ${clock(x.start)}`}
              sub={`${firstName(t.name)} is free`}
              onClick={() => setPick({ kind: "move", ...x })}
            />
          ))}
          <div className="rounded-control border border-border bg-surface p-3.5 sm:col-span-2">
            <p className="text-small font-semibold text-ink-900">Another day or time</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_9rem_auto]">
              <DateInput
                value={day}
                min={isoOfDay(0)}
                aria-label="Day"
                onChange={(e) => setDay(e.target.value)}
              />
              <Select
                value={time}
                aria-label="Time"
                className="h-10"
                onChange={(e) => setTime(Number(e.target.value))}
              >
                {Array.from({ length: 17 }, (_, i) => 9 * 60 + i * 30).map((m) => (
                  <option key={m} value={m}>
                    {clock(m)}
                  </option>
                ))}
              </Select>
              <Button
                disabled={customD === null || customBlock !== null}
                onClick={() =>
                  customD !== null && setPick({ kind: "move", d: customD, start: time })
                }
              >
                {customD !== null && isMove({ d: customD, start: time }) ? "Chosen" : "Choose"}
              </Button>
            </div>
            {customBlock && (
              <p className="mt-1.5 text-small font-medium text-over">{customBlock}</p>
            )}
          </div>
        </Group>
        <Group title="Cover by a colleague at the same time · the family must agree first">
          {covers.length ? (
            covers.map((c) => (
              <Option
                key={c.id}
                on={pick?.kind === "cover" && pick.therapistId === c.id}
                title={c.name}
                sub={`${c.discipline} · free then`}
                onClick={() => setPick({ kind: "cover", therapistId: c.id })}
              />
            ))
          ) : (
            <p className="text-small text-ink-500 sm:col-span-2">
              No one in the same therapy and region is cleared and free then.
            </p>
          )}
        </Group>
        {[...covers, ...online].length > 0 && (
          <Group title="Telehealth with a colleague · the family must agree first">
            {[...covers, ...online].slice(0, 4).map((c) => (
              <Option
                key={c.id}
                on={pick?.kind === "telehealth" && pick.therapistId === c.id}
                title={`Telehealth with ${c.name}`}
                sub={`Same time · Brisbane ${c.area}`}
                onClick={() => setPick({ kind: "telehealth", therapistId: c.id })}
              />
            ))}
          </Group>
        )}
        <Group title="Neither works">
          <Option
            on={pick?.kind === "cancel"}
            title="Cancel this visit"
            sub="The family is told and offered the next time"
            onClick={() => setPick({ kind: "cancel" })}
          />
        </Group>
      </div>
    </Dialog>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-small font-semibold text-ink-700">{title}</h3>
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </section>
  );
}
function Option({
  on,
  title,
  sub,
  onClick,
}: {
  on: boolean;
  title: string;
  sub: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-control border px-3.5 py-2.5 text-left transition-colors duration-(--duration-fast)",
        on ? "border-accent bg-accent-tint" : "border-border bg-surface hover:bg-sunken",
      )}
    >
      <span className="block text-body font-semibold text-ink-900">{title}</span>
      <span className="block text-small text-ink-500">{sub}</span>
    </button>
  );
}
