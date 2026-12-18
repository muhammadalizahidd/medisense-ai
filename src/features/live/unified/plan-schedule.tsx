"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { deliveredByOptions, intervals, type IntervalName } from "@/lib/live/ot-flow";
import { skippedHolidays, weekdayOf } from "@/lib/live/plan-dates";
import { settings, type PlanFullDto } from "@/lib/live/tplan";
import { Lab, Pills, SaveText, fieldHeight } from "./bits";
import { DayChoice, SlotIssues, StartChoice, useBookingPreview } from "./booking-bits";
import { useUnified } from "./context";
import { planDay, schedule, settingLabel } from "./plan-bits";
import type { PlanDraft } from "./use-plan-draft";

const lengths = [30, 45, 60, 90] as const;

/** How many sessions, how often and when, with the dates they work out to underneath. */
export function SessionsFields({ p, draft }: { p: PlanFullDto; draft: PlanDraft }) {
  const { planAct } = useUnified();
  const { header, dates, review } = draft;
  const [all, setAll] = useState(false);
  const hours = ((p.ot.sessions ?? 0) * (p.ot.minutes ?? 0)) / 60;
  const shown = all ? dates : dates.slice(0, 3);
  const skipped = skippedHolidays(
    dates,
    intervals[p.ot.interval as IntervalName] ?? 7,
    p.ot.interval === "Weekly" ? (p.ot.days ?? []) : [],
  );
  const day = p.ot.days?.[0] ?? (p.startDate ? weekdayOf(p.startDate) : null);
  const ready = Boolean(p.ot.interval && p.ot.sessions);
  const { preview } = useBookingPreview(ready ? p.id : null, { day, time: p.ot.time ?? "" });

  // The first session follows from the day: the first free one, or the date the therapist picked.
  const pickStart = (start: string) => {
    // A later start moves an earlier review date along with it (a week after the last session),
    // so the change isn't refused.
    const moved =
      p.reviewDate && start && p.reviewDate < start
        ? { reviewDate: schedule({ ...p, startDate: start }).review || start }
        : {};
    void header({ startDate: start, ...moved });
  };
  const synced = useRef("");
  const suggested = preview && !preview.fixedStart ? preview.start : "";
  useEffect(() => {
    if (!p.canEdit || !suggested || suggested === p.startDate || synced.current === suggested)
      return;
    synced.current = suggested;
    pickStart(suggested);
  });
  return (
    <>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1.7fr_1fr_1fr]">
        <div>
          <Lab>Number of sessions</Lab>
          <SaveText
            single
            type="number"
            label="Number of sessions"
            value={p.ot.sessions ? String(p.ot.sessions) : ""}
            placeholder="For example 6"
            onSave={(t) => {
              const n = Math.round(Number(t));
              void planAct(
                { type: "ot-plan", sessions: t.trim() && n >= 1 && n <= 60 ? n : null },
                "Saved",
              );
            }}
          />
        </div>
        <div>
          <Lab>Session time</Lab>
          <input
            type="time"
            className={inputClass}
            aria-label="Session time"
            step={900}
            value={p.ot.time ?? ""}
            onChange={(e) => planAct({ type: "ot-plan", time: e.target.value }, "Saved")}
          />
        </div>
        <div>
          <Lab>Setting</Lab>
          <Select
            aria-label="Setting"
            className={fieldHeight}
            value={p.setting}
            onChange={(e) => {
              void header({ setting: e.target.value });
            }}
          >
            {settings.map((x) => (
              <option key={x} value={x}>
                {settingLabel(x)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Lab>Delivered by</Lab>
          <details className="relative">
            <summary
              className={`${inputClass} flex cursor-pointer list-none items-center justify-between gap-2`}
            >
              <span className="truncate">{p.ot.deliveredBy.join(", ") || "Choose"}</span>
              <ChevronDown className="size-4 flex-none text-ink-500" aria-hidden="true" />
            </summary>
            <div className="absolute inset-x-0 z-20 mt-1 min-w-56 rounded-card border border-border bg-surface p-2 shadow-overlay">
              <Pills
                multi
                label="Delivered by"
                options={deliveredByOptions}
                value={p.ot.deliveredBy}
                onChange={(v) => planAct({ type: "ot-plan", deliveredBy: [v].flat() }, "Saved")}
              />
            </div>
          </details>
        </div>
      </div>
      <Lab>How often</Lab>
      <Pills
        label="How often"
        options={Object.keys(intervals)}
        value={p.ot.interval}
        onChange={(v) => planAct({ type: "ot-plan", interval: [v].flat()[0] ?? "" }, "Saved")}
      />
      {p.ot.interval && (
        <>
          <Lab
            aside={
              p.ot.interval === "Weekly"
                ? undefined
                : `every ${intervals[p.ot.interval as IntervalName] / 7} weeks on this day`
            }
          >
            Which day
          </Lab>
          <DayChoice
            value={day}
            workDays={preview?.workDays ?? null}
            disabled={!p.canEdit}
            onChange={(d) => {
              synced.current = "";
              void planAct({ type: "ot-plan", days: [d] }, "Saved");
            }}
          />
          {preview && day !== null && (
            <>
              <Lab aside="the first free date unless you pick another">Starting</Lab>
              <StartChoice preview={preview} disabled={!p.canEdit} onPick={pickStart} />
            </>
          )}
        </>
      )}
      <Lab>Session length</Lab>
      <Pills
        label="Session length"
        options={lengths.map((m) => `${m} min`)}
        value={p.ot.minutes ? `${p.ot.minutes} min` : ""}
        onChange={(v) =>
          planAct({ type: "ot-plan", minutes: v ? Number.parseInt(String(v), 10) : null }, "Saved")
        }
      />
      {dates.length > 0 && (
        <div className="mt-4 flex flex-wrap items-start gap-x-5 gap-y-3 rounded-(--radius-field) border border-accent-fill/40 bg-accent-tint px-4 py-3.5">
          <p className="max-w-72 text-small font-bold text-accent">
            = {dates.length} session{dates.length === 1 ? "" : "s"} · {planDay(dates[0] ?? "")}
            {dates.length > 1 && ` → ${planDay(dates.at(-1) ?? "")}`}
            {hours > 0 && ` · ${Number(hours.toFixed(1))} hour${hours === 1 ? "" : "s"}`}
            {review && ` · review ${planDay(review)}`}
            {skipped.length > 0 && (
              <span className="mt-1 block font-normal">
                Skips {[...new Set(skipped)].join(", ")}.
              </span>
            )}
          </p>
          <ul aria-label="Planned dates" className="flex min-w-56 flex-1 flex-wrap gap-1.5">
            {shown.map((d) => (
              <li
                key={d}
                className="rounded-tag bg-surface px-2 py-1 text-caption font-semibold text-ink-900 tabular-nums"
              >
                {planDay(d)} {p.ot.time}
              </li>
            ))}
            {dates.length > 3 && (
              <li>
                <button
                  type="button"
                  aria-expanded={all}
                  className="cursor-pointer rounded-tag bg-surface px-2 py-1 text-caption font-semibold text-accent hover:underline"
                  onClick={() => setAll((x) => !x)}
                >
                  {all ? "Show fewer" : `+ ${dates.length - 3} more`}
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
      {preview && <SlotIssues preview={preview} />}
    </>
  );
}
