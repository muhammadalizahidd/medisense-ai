"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Field, inputClass, Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/live/client";
import { atMinute, blockKinds, type BlockKind } from "@/lib/live/schedule-view";
import { cn } from "@/lib/cn";

const toMinutes = (t: string) => {
  const [h = "0", m = "0"] = t.split(":");
  return Number(h) * 60 + Number(m);
};

/**
 * Sets time aside on the clinician's own schedule. Nothing is booked into it afterwards. The server
 * refuses a block on a holiday, outside working hours or over a visit, and says why.
 */
export function BlockTimeSheet({
  day,
  onClose,
  onSaved,
}: {
  day: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(day);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("10:00");
  const [kind, setKind] = useState<BlockKind>("Notes");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const invalid = !date || toMinutes(end) - toMinutes(start) < 15;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/me/blocks", {
        body: {
          start: new Date(atMinute(date, toMinutes(start))).toISOString(),
          end: new Date(atMinute(date, toMinutes(end))).toISOString(),
          kind,
          note,
        },
      });
      toast("Time blocked.");
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't block that time.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="Block time"
      description="Set time aside for notes, travel, meetings or admin. Nothing can be booked into it."
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {error && (
            <p role="alert" className="text-small font-medium text-over">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={invalid || busy} onClick={save}>
              {busy ? "Blocking…" : "Block time"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Day">
          <DateInput value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <input
              type="time"
              step={900}
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field
            label="To"
            error={toMinutes(end) - toMinutes(start) < 15 ? "At least 15 minutes." : undefined}
          >
            <input
              type="time"
              step={900}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div role="radiogroup" aria-label="What for" className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-ink-700">What for</span>
          <div className="flex flex-wrap gap-2">
            {blockKinds.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={cn(
                  "h-9 cursor-pointer rounded-full border px-4 text-small font-semibold",
                  kind === k
                    ? "border-select bg-select text-on-select"
                    : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                )}
              >
                {k}
              </button>
            ))}
          </div>
        </div>
        <Field label="Note (optional)">
          <input
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
            className={inputClass}
            placeholder="For example, finish Monday's notes"
          />
        </Field>
      </div>
    </Sheet>
  );
}
