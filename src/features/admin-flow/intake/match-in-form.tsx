"use client";

import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { firstName, matchFor } from "@/lib/admin-flow/derive";
import { clock, dayShort } from "@/lib/admin-flow/time";
import { SERVICE_NAME, type FlowState, type Referral } from "@/lib/admin-flow/types";
import { Candidate, suggestTimes } from "./match";

export type FormOffer = { therapistId: string; slot: number; note: string };

/** The offer to send, or null when the therapist no longer fits what the form says. */
export function offerFrom(state: FlowState, r: Referral, x: FormOffer | null) {
  const discipline = r.services[0]?.discipline;
  if (!x || !discipline) return null;
  const free = matchFor(state, r, discipline).shown.find(
    (m) => m.therapist.id === x.therapistId,
  )?.firstFree;
  if (!free) return null;
  return {
    therapistId: x.therapistId,
    times: suggestTimes(state, x.therapistId, free),
    chosen: x.slot,
    note: x.note,
    discipline,
  };
}

/** Choosing a therapist while accepting. Leaving it empty matches them later. */
export function MatchInForm({
  state,
  r,
  value,
  onChange,
}: {
  state: FlowState;
  /** The referral as the form has it so far. */
  r: Referral;
  value: FormOffer | null;
  onChange: (v: FormOffer | null) => void;
}) {
  const discipline = r.services[0]?.discipline;
  if (!discipline || !r.suburb.trim())
    return (
      <p className="rounded-card border border-dashed border-border-strong p-5 text-small text-ink-500">
        Add the suburb and at least one service to see who can take them.
      </p>
    );
  const { shown, hidden } = matchFor(state, r, discipline);
  const chosen = shown.find((m) => m.therapist.id === value?.therapistId);
  const times = chosen?.firstFree ? suggestTimes(state, chosen.therapist.id, chosen.firstFree) : [];
  return (
    <div className="space-y-3">
      <p className="text-small text-ink-700">
        For {SERVICE_NAME[discipline]}. The therapist gets the offer and approves it before anything
        is booked. Leave this empty to match later.
      </p>
      {shown.length === 0 && (
        <p className="rounded-card border border-dashed border-border-strong p-5 text-small text-ink-500">
          Nobody fits right now
          {hidden[0] ? `: ${hidden[0].therapist.name} ${hidden[0].reason}` : ""}. You can still
          accept, and match later.
        </p>
      )}
      {shown.map((m, i) => (
        <Candidate
          key={m.therapist.id}
          m={m}
          best={i === 0}
          selected={m === chosen}
          onPick={() => onChange({ therapistId: m.therapist.id, slot: 0, note: value?.note ?? "" })}
        />
      ))}
      {chosen && value && (
        <div className="rounded-card bg-sunken p-4">
          <p className="text-caption font-semibold text-ink-700">First visit</p>
          {times.length === 0 && (
            <p className="mt-1 text-small text-watch">
              {chosen.therapist.name} has no free time in the next 6 weeks. Choose someone else or
              match later.
            </p>
          )}
          <div
            role="radiogroup"
            aria-label="First visit time"
            className="mt-2 flex flex-wrap gap-2"
          >
            {times.map((t, i) => (
              <button
                key={`${t.d}-${t.start}`}
                type="button"
                role="radio"
                aria-checked={value.slot === i}
                onClick={() => onChange({ ...value, slot: i })}
                className={cn(
                  "h-10 cursor-pointer rounded-control border px-3 text-small font-semibold",
                  value.slot === i
                    ? "border-select bg-select text-on-select"
                    : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                )}
              >
                {dayShort(t.d)} {clock(t.start)}
              </button>
            ))}
          </div>
          <label className="mt-3 block text-caption font-semibold text-ink-700">
            Note to {firstName(chosen.therapist.name)}
            <textarea
              rows={2}
              value={value.note}
              onChange={(e) => onChange({ ...value, note: e.target.value })}
              className={cn(inputClass, "mt-1 h-auto py-2 font-normal")}
            />
          </label>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="mt-3 cursor-pointer text-small font-semibold text-accent"
          >
            Match later instead
          </button>
        </div>
      )}
    </div>
  );
}
