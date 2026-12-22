"use client";

import { CalendarClock, Check, HeartPulse, Home, Phone, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { firstName, therapistOf } from "@/lib/admin-flow/derive";
import { clock, dayShort } from "@/lib/admin-flow/time";
import type { ChangeKind, ChangeRequest, FlowState, Visit } from "@/lib/admin-flow/types";
import { act, useFlow } from "./use-flow";

/**
 * The family's side of the admin workflow, shown in the patient portal: upcoming visits with a
 * way to ask for a change, times admin offered back, and updates that admin approves first.
 */
export function FamilyFlowPanel({ show }: { show: "visits" | "updates" }) {
  const { state } = useFlow();
  if (!state || !state.patients[0]) return null;
  return show === "visits" ? <Visits state={state} /> : <Updates state={state} />;
}

const KINDS: { id: ChangeKind; label: string }[] = [
  { id: "time", label: "Another time" },
  { id: "telehealth", label: "Telehealth instead" },
  { id: "location", label: "Another place" },
  { id: "cancel", label: "Cancel this visit" },
];

function Visits({ state }: { state: FlowState }) {
  const [asking, setAsking] = useState<Visit | null>(null);
  const upcoming = state.visits
    .filter((v) => v.d >= 0 && (v.status === "booked" || v.status === "held"))
    .sort((a, b) => a.d - b.d || a.start - b.start)
    .slice(0, 5);
  const waiting = state.changes.filter((c) => c.status === "waiting" && c.offered?.length);
  const open = state.changes.filter((c) => c.status === "new");
  return (
    <section
      aria-labelledby="family-visits"
      className="mb-6 rounded-card border border-border bg-surface p-5"
    >
      <h2 id="family-visits" className="text-section text-ink-900">
        Booked visits
      </h2>
      <p className="text-small text-ink-500">
        Need a change? Ask here. The Medisense team answers within 1 business day.
      </p>
      {waiting.map((c) => (
        <Offered key={c.id} c={c} />
      ))}
      {state.leave.flatMap((l) =>
        Object.entries(l.plans).map(([visitId, plan]) => {
          const v = state.visits.find((x) => x.id === visitId);
          return v ? (
            <OtherTherapist
              key={`${l.id}-${visitId}`}
              visit={v}
              usual={therapistOf(state, v.therapistId)?.name ?? "Your therapist"}
              cover={therapistOf(state, plan.therapistId ?? null)?.name ?? "another therapist"}
            />
          ) : null;
        }),
      )}
      <ul className="mt-3 divide-y divide-border">
        {upcoming.map((v) => {
          const t = therapistOf(state, v.therapistId);
          const pending = open.some((c) => c.visitId === v.id) || v.changeRequested;
          return (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span>
                <b className="block text-body text-ink-900">
                  {dayShort(v.d)} · {clock(v.start)}
                </b>
                <span className="text-small text-ink-500">
                  {v.type} with {t?.name ?? "your therapist"} · {v.place}
                  {v.suburb ? `, ${v.suburb}` : ""}
                </span>
              </span>
              {pending ? (
                <span className="rounded-tag bg-watch-bg px-2.5 py-1 text-caption font-semibold text-watch">
                  Change asked · waiting on Medisense
                </span>
              ) : (
                <Button size="sm" onClick={() => setAsking(v)}>
                  <CalendarClock className="size-4" aria-hidden="true" />
                  Ask to change
                </Button>
              )}
            </li>
          );
        })}
        {upcoming.length === 0 && (
          <li className="py-3 text-small text-ink-500">No visits booked.</li>
        )}
      </ul>
      {asking && <AskChange visit={asking} onClose={() => setAsking(null)} />}
    </section>
  );
}

function OtherTherapist({ visit, usual, cover }: { visit: Visit; usual: string; cover: string }) {
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const answer = async (agreed: boolean) => {
    setBusy(agreed ? "yes" : "no");
    await act({ type: "leave.answer", visitId: visit.id, agreed });
    setBusy(null);
  };
  return (
    <div className="mt-3 rounded-card border border-accent-fill bg-accent-tint/30 p-4">
      <p className="text-body font-semibold text-ink-900">Is another therapist OK?</p>
      <p className="text-small text-ink-700">
        {usual} is away on {dayShort(visit.d)}. {cover} can see {firstName(visit.patient)} at the
        same time, {clock(visit.start)}. If you&apos;d rather not, we&apos;ll offer another time.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={busy !== null}
          loading={busy === "yes"}
          onClick={() => void answer(true)}
        >
          <Check className="size-4" aria-hidden="true" />
          Yes, that&apos;s OK
        </Button>
        <Button disabled={busy !== null} loading={busy === "no"} onClick={() => void answer(false)}>
          No, another time please
        </Button>
      </div>
    </div>
  );
}

function Offered({ c }: { c: ChangeRequest }) {
  const [busy, setBusy] = useState<number | null>(null);
  return (
    <div className="mt-3 rounded-card border border-accent-fill bg-accent-tint/30 p-4">
      <p className="text-small font-semibold text-ink-900">
        Medisense offered new times for {dayShort(c.booked.d)}. Pick one:
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {(c.offered ?? []).map((i) => {
          const o = c.options[i];
          if (!o) return null;
          return (
            <Button
              key={i}
              size="sm"
              variant="primary"
              loading={busy === i}
              onClick={async () => {
                setBusy(i);
                await act({ type: "change.pick", id: c.id, option: i });
                setBusy(null);
              }}
            >
              <Check className="size-4" aria-hidden="true" />
              {dayShort(o.d)} {clock(o.start)}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function AskChange({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const [kind, setKind] = useState<ChangeKind>("time");
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const ok = await act({ type: "change.create", visitId: visit.id, kind, words });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Dialog
      title="Ask to change this visit"
      description={`${dayShort(visit.d)} · ${clock(visit.start)} · ${visit.type}. Nothing changes until Medisense confirms.`}
      onRequestClose={onClose}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Back</Button>
          <Button
            variant="primary"
            disabled={!words.trim()}
            loading={busy}
            onClick={() => void send()}
          >
            <Send className="size-4" aria-hidden="true" />
            Send request
          </Button>
        </>
      }
    >
      <div role="radiogroup" aria-label="What would you like?" className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={kind === k.id}
            onClick={() => setKind(k.id)}
            className={cn(
              "h-9 cursor-pointer rounded-full border px-3 text-small font-semibold",
              kind === k.id
                ? "border-select bg-select text-on-select"
                : "border-border-strong text-ink-900",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-caption font-semibold text-ink-700">
        Tell us more
        <textarea
          rows={3}
          className={cn(inputClass, "mt-1 h-auto py-2")}
          placeholder={
            kind === "time" ? "For example: Tuesdays after 3 pm suit us better" : "What's changed?"
          }
          value={words}
          onChange={(e) => setWords(e.target.value)}
        />
      </label>
    </Dialog>
  );
}

const UPDATE_KINDS = [
  {
    id: "health",
    label: "Health change",
    icon: HeartPulse,
    hint: "A new medicine, a diagnosis, a hospital stay, a fall…",
  },
  {
    id: "contact",
    label: "New phone number",
    icon: Phone,
    hint: "The mobile we should text and call",
  },
  { id: "address", label: "New address", icon: Home, hint: "Where home visits should happen" },
] as const;

function Updates({ state }: { state: FlowState }) {
  const patient = state.patients[0];
  const [kind, setKind] = useState<(typeof UPDATE_KINDS)[number]["id"]>("health");
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  if (!patient) return null;
  const hint = UPDATE_KINDS.find((k) => k.id === kind)?.hint;
  const send = async () => {
    setBusy(true);
    const ok = await act({ type: "app.create", kind, words });
    setBusy(false);
    if (ok) setWords("");
  };
  const look = {
    new: ["Waiting on Medisense", "bg-available-bg text-available"],
    asked: ["Medisense asked a question", "bg-watch-bg text-watch"],
    approved: ["Approved", "bg-healthy-bg text-healthy"],
    declined: ["Declined", "bg-sunken text-ink-700"],
  } as const;
  return (
    <section
      aria-labelledby="family-updates"
      className="mb-6 rounded-card border border-border bg-surface p-5"
    >
      <h2 id="family-updates" className="text-section text-ink-900">
        Tell us about a change for {firstName(patient.name)}
      </h2>
      <p className="text-small text-ink-500">
        The Medisense team checks it first. Health changes go to the therapist to read before the
        next visit.
      </p>
      <div role="radiogroup" aria-label="What changed?" className="mt-3 flex flex-wrap gap-2">
        {UPDATE_KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={kind === k.id}
            onClick={() => setKind(k.id)}
            className={cn(
              "flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-small font-semibold",
              kind === k.id
                ? "border-select bg-select text-on-select"
                : "border-border-strong text-ink-900",
            )}
          >
            <k.icon className="size-4" aria-hidden="true" />
            {k.label}
          </button>
        ))}
      </div>
      <textarea
        rows={2}
        aria-label="The change"
        className={cn(inputClass, "mt-3 h-auto py-2")}
        placeholder={hint}
        value={words}
        onChange={(e) => setWords(e.target.value)}
      />
      <div className="mt-2 flex justify-end">
        <Button
          variant="primary"
          disabled={!words.trim()}
          loading={busy}
          onClick={() => void send()}
        >
          Send to Medisense
        </Button>
      </div>
      {state.appRequests.length > 0 && (
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {state.appRequests.slice(0, 4).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-small">
              <span className="text-ink-900">{r.summary}</span>
              <span
                className={cn(
                  "rounded-tag px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
                  look[r.status][1],
                )}
              >
                {look[r.status][0]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
