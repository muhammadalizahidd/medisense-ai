"use client";

import { Info, Send, Thermometer } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import {
  countLeave,
  leaveOn,
  spanLabel,
  unwellSpan,
  unwellVisits,
  type UnwellLength,
} from "@/lib/admin-flow/people";
import { clock, dayLong, dayShort } from "@/lib/admin-flow/time";
import { act } from "../use-flow";
import { Tag } from "./bits";
import { useMyRecord } from "./staff-record";

const LENGTHS: { id: UnwellLength; label: string }[] = [
  { id: "today", label: "Just today" },
  { id: "two", label: "Today and tomorrow" },
  { id: "unsure", label: "Not sure yet" },
];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Sick on the day: records personal leave and hands every visit to admin as urgent. */
export function UnwellDialog({ onClose }: { onClose: () => void }) {
  const { state, t, error, loaded } = useMyRecord();
  const [length, setLength] = useState<UnwellLength>("today");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const off = state && t ? leaveOn(state, t.id, 0) : null;
  const visits = state && t ? unwellVisits(state, t.id, length) : [];
  const days = state && t ? countLeave(state, t, { ...unwellSpan(length), part: "day" }).days : 0;
  const send = async () => {
    setBusy(true);
    const ok = await act({ type: "unwell.tell", length, note });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Dialog
      title="I'm unwell today"
      description={
        loaded
          ? `${dayLong(0)}. Admin takes care of your visits, so you can rest.`
          : "Admin takes care of your visits, so you can rest."
      }
      size="md"
      onRequestClose={onClose}
      meta={
        <span className="flex size-9 items-center justify-center rounded-control bg-over-bg text-over">
          <Thermometer className="size-5" aria-hidden="true" />
        </span>
      }
      footer={
        <>
          <span className="mr-auto text-small text-ink-500">
            Admin gets this straight away as urgent.
          </span>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="danger-solid"
            disabled={!t || !!off}
            loading={busy}
            onClick={() => void send()}
          >
            <Send className="size-4" aria-hidden="true" />
            Tell admin
          </Button>
        </>
      }
    >
      {!state ? (
        <p role="status" className="py-8 text-center text-body text-ink-500">
          {error ?? "Loading your visits…"}
        </p>
      ) : !t ? (
        <p className="text-body text-ink-700">
          Your account isn&apos;t linked to a staff record yet. Please call admin on 07 3000 0000.
        </p>
      ) : off ? (
        <p className="text-body text-ink-700">
          Today is already recorded as leave ({spanLabel(off.fromD, off.toD)}). Admin has your
          visits.
        </p>
      ) : (
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-caption font-semibold text-ink-700">How long</p>
            <div role="radiogroup" aria-label="How long" className="grid gap-3 sm:grid-cols-3">
              {LENGTHS.map((x) => {
                const span = unwellSpan(x.id);
                const on = length === x.id;
                return (
                  <button
                    key={x.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setLength(x.id)}
                    className={cn(
                      "cursor-pointer rounded-card border-2 px-4 py-3 text-left",
                      on
                        ? "border-accent-fill bg-accent-tint"
                        : "border-border bg-surface hover:bg-canvas",
                    )}
                  >
                    <b className="block text-body font-semibold text-ink-900">{x.label}</b>
                    <span className="text-small text-ink-700">
                      {x.id === "unsure"
                        ? "Admin checks with you tomorrow"
                        : `${spanLabel(span.fromD, span.toD)} · ${plural(unwellVisits(state, t.id, x.id).length, "visit")}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <p className="mb-2 text-caption font-semibold text-ink-700">
              Your visits admin will cover or move
            </p>
            {visits.length === 0 ? (
              <p className="rounded-card border border-dashed border-border-strong px-4 py-4 text-small text-ink-500">
                You have no visits left {length === "two" ? "today or tomorrow" : "today"}.
              </p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
                {visits.map((v, i) => (
                  <li key={v.id}>
                    {v.d !== visits[i - 1]?.d && (
                      <p className="border-b border-border bg-sunken px-4 py-2 label-caps text-ink-500">
                        {v.d === 0 ? "Today" : dayShort(v.d)}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                      <b className="w-20 text-body font-semibold text-ink-900">{clock(v.start)}</b>
                      <span className="min-w-0 flex-1">
                        <b className="block text-body font-semibold text-ink-900">{v.patient}</b>
                        <span className="text-small text-ink-500">
                          {[
                            v.program,
                            v.label ?? v.type,
                            v.suburb && v.place !== "Telehealth"
                              ? `${v.place}, ${v.suburb}`
                              : v.place,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <Tag tone="watch">Admin moves it</Tag>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Field label="Note for admin (optional)">
            <input
              value={note}
              maxLength={300}
              placeholder="For example: my first session can be telehealth if the family prefers"
              onChange={(e) => setNote(e.target.value)}
              className={inputClass}
            />
          </Field>
          <p className="flex gap-3 rounded-card border border-accent-fill/30 bg-accent-tint/50 px-4 py-3.5 text-small text-ink-700">
            <Info className="mt-0.5 size-5 flex-none text-accent" aria-hidden="true" />
            <span>
              This records <b className="text-ink-900">{plural(days, "day")} of personal leave</b> (
              {plural(Math.max(0, t.leave.personal.left - days), "day")} left after). You don&apos;t
              need to call families: admin tells them. If you&apos;re off for more than 2 days in a
              row, add a medical certificate in Leave.
            </span>
          </p>
        </div>
      )}
    </Dialog>
  );
}
