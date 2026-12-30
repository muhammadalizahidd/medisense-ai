"use client";

import {
  ArrowRight,
  CalendarClock,
  CalendarX,
  CircleCheck,
  Minus,
  MessageSquare,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import {
  firstName,
  isClash,
  patientOf,
  therapistOf,
  freeColleagues,
} from "@/lib/admin-flow/derive";
import { clock, clockRange, dayShort, nowMin } from "@/lib/admin-flow/time";
import { SERVICE_NAME, type FlowState, type Visit } from "@/lib/admin-flow/types";
import { act } from "./use-flow";
import { FlowProgram, Initials } from "./ui";

const CANCEL_REASONS = [
  "Family cancelled",
  "Patient unwell",
  "Therapist unwell",
  "Weather or access",
  "Booked in error",
];

/** One visit, read from the Calendar: details, what was checked and sent, and admin's actions. */
export function VisitPopup({
  state,
  visit: v,
  onClose,
}: {
  state: FlowState;
  visit: Visit;
  onClose: () => void;
}) {
  const p = patientOf(state, v.patientId);
  const t = therapistOf(state, v.therapistId);
  const ref = p?.referralId ? state.referrals.find((r) => r.id === p.referralId) : undefined;
  const [mode, setMode] = useState<"therapist" | "message" | "cancel" | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const ended = v.d < 0 || (v.d === 0 && v.start + v.length <= nowMin());
  const contact = p?.contact;
  const sameDiscipline = freeColleagues(state, v);

  const status =
    v.status === "cancelled"
      ? { tone: "over" as const, text: "Cancelled" }
      : v.status === "offer"
        ? { tone: "watch" as const, text: "Offer waiting" }
        : isClash(v)
          ? { tone: "over" as const, text: "Clash: another visit holds this time" }
          : v.status === "held"
            ? { tone: "available" as const, text: "Held for the family" }
            : v.changeRequested
              ? { tone: "watch" as const, text: "Change requested" }
              : v.status === "done"
                ? {
                    tone: v.closedOff ? ("healthy" as const) : ("watch" as const),
                    text: v.closedOff ? "Closed off" : "Not closed off yet",
                  }
                : v.confirmed
                  ? { tone: "healthy" as const, text: "Confirmed by family" }
                  : { tone: "neutral" as const, text: "Waiting for the family to confirm" };

  const run = async (action: { type: string } & Record<string, unknown>) => {
    setBusy(true);
    const ok = await act(action);
    setBusy(false);
    if (ok) {
      setMode(null);
      setValue("");
      if (action.type !== "visit.resend") onClose();
    }
  };

  const bookedOn = v.bookedD ?? v.d - 7;
  const inApp = !!p?.liveClientId;
  const messages = [
    ...state.notices
      .filter((n) => n.to === v.patientId && n.d >= bookedOn)
      .slice(0, 4)
      .map((n) => ({ ok: true, text: `${n.title} · app · ${dayShort(n.d)} ${clock(n.min)}` })),
    ...(inApp ? [] : [{ ok: false, text: "No app account yet, so call them" }]),
  ];

  return (
    <Dialog
      title={`${v.patient}${p ? `, ${p.age}` : ""}`}
      size="xl"
      onRequestClose={onClose}
      meta={
        <span className="flex flex-wrap items-center gap-2">
          {v.program && <FlowProgram program={v.program} />}
          <Tag tone={status.tone}>{status.text}</Tag>
        </span>
      }
      description={`${v.label ?? v.type}${p ? ` · ${SERVICE_NAME[p.discipline]}` : ""} · ${v.ref}`}
      footer={
        mode ? (
          <div className="flex w-full flex-wrap items-end gap-2">
            {mode === "therapist" && (
              <label className="min-w-60 flex-1 text-caption font-semibold text-ink-700">
                New therapist
                <Select className="mt-1" value={value} onChange={(e) => setValue(e.target.value)}>
                  <option value="">Choose</option>
                  {sameDiscipline.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} · {x.base}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {mode === "message" && (
              <label className="min-w-60 flex-1 text-caption font-semibold text-ink-700">
                Message to {contact?.name}, in the app
                <input
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className={cn(inputClass, "mt-1")}
                />
              </label>
            )}
            {mode === "cancel" && (
              <label className="min-w-60 flex-1 text-caption font-semibold text-ink-700">
                Reason (required)
                <Select className="mt-1" value={value} onChange={(e) => setValue(e.target.value)}>
                  <option value="">Choose a reason</option>
                  {CANCEL_REASONS.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <Button
              onClick={() => {
                setMode(null);
                setValue("");
              }}
            >
              Back
            </Button>
            <Button
              variant={mode === "cancel" ? "danger-solid" : "primary"}
              disabled={!value.trim()}
              loading={busy}
              onClick={() =>
                void run(
                  mode === "therapist"
                    ? { type: "visit.changeTherapist", visitId: v.id, therapistId: value }
                    : mode === "message"
                      ? { type: "visit.message", visitId: v.id, text: value }
                      : { type: "visit.cancel", visitId: v.id, reason: value },
                )
              }
            >
              {mode === "therapist"
                ? "Change therapist"
                : mode === "message"
                  ? "Send message"
                  : "Cancel visit"}
            </Button>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-center gap-2">
            {v.status !== "cancelled" && v.status !== "done" && (
              <>
                <ButtonLink href={`/care/schedule/book?move=${v.id}`}>
                  <CalendarClock className="size-4" aria-hidden="true" />
                  Move
                </ButtonLink>
                <Button onClick={() => setMode("therapist")}>
                  <UserRound className="size-4" aria-hidden="true" />
                  Change therapist
                </Button>
              </>
            )}
            {contact && inApp && (
              <Button
                onClick={() => {
                  setMode("message");
                  setValue(`Hi ${firstName(contact.name)}, `);
                }}
              >
                <MessageSquare className="size-4" aria-hidden="true" />
                Message {firstName(contact.name)}
              </Button>
            )}
            {v.status === "booked" && (
              <Button
                variant="danger"
                className="border-border-strong"
                onClick={() => setMode("cancel")}
              >
                <CalendarX className="size-4" aria-hidden="true" />
                Cancel visit
              </Button>
            )}
            <span className="ml-auto max-w-40 text-right text-caption text-ink-500">
              Only {t ? firstName(t.name) : "the therapist"} can close off this visit{" "}
              {ended ? "" : "after it ends"}
            </span>
            {p && (
              <ButtonLink variant="primary" href={`/care/records/${p.id}`}>
                Open patient
                <ArrowRight className="size-4" aria-hidden="true" />
              </ButtonLink>
            )}
          </div>
        )
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          <section className="grid gap-x-6 gap-y-3 rounded-card border border-border p-4 text-small sm:grid-cols-2">
            <Fact k="When" v={`${dayShort(v.d)} · ${clockRange(v.start, v.length)}`} />
            <Fact k="Therapist" v={t ? `${t.name} · ${t.discipline}` : "Not assigned"} />
            <Fact
              k="Where"
              v={`${v.place}${v.place === "Telehealth" ? " · video link" : p ? ` · ${p.address.replace(/ \d{4}$/, "")}` : ""}`}
            />
            <Fact
              k="Travel"
              v={
                v.place === "Telehealth"
                  ? "None"
                  : `${v.travel?.min ?? 15} min from ${t?.base ?? "base"}${v.travel ? "" : " base"}`
              }
            />
            {contact && (
              <Fact
                k="Booking contact"
                v={`${contact.name}, ${contact.relation} · ${contact.method}`}
              />
            )}
            <Fact k="Access" v={p?.access ?? "None recorded"} />
          </section>
          <section className="rounded-card border border-border p-4 text-small">
            <p className="label-caps text-ink-700">Before this visit</p>
            <ul className="mt-2 divide-y divide-border">
              <Check ok text={ref ? `Referral accepted · ${ref.id}` : "Patient record active"} />
              <Check
                ok={p?.consentSigned ?? false}
                text={
                  p?.consentSigned
                    ? `Consent signed by ${contact ? firstName(contact.name) : "the family"}`
                    : "Consent not signed yet"
                }
              />
              <Check
                ok
                text={
                  p?.safety
                    ? `Safety: ${p.safety}`
                    : "Safety: no behaviours of concern, no known risk"
                }
              />
              <Check
                ok={p?.agreementSigned ?? false}
                text={
                  p?.agreementSigned
                    ? "Service agreement signed"
                    : "Service agreement sent, not signed yet"
                }
                action={
                  !p?.agreementSigned ? (
                    <Button
                      size="sm"
                      loading={busy}
                      onClick={() => void run({ type: "visit.resend", visitId: v.id })}
                    >
                      Resend
                    </Button>
                  ) : undefined
                }
              />
            </ul>
            {p && !p.agreementSigned && v.status === "booked" && (
              <p className="mt-3 rounded-card bg-watch-bg px-4 py-3 font-semibold text-watch">
                The visit can go ahead. {t ? firstName(t.name) : "The therapist"} sees the same
                reminder, and the agreement must be signed before the second visit.
              </p>
            )}
          </section>
        </div>
        <div className="space-y-4">
          <section className="rounded-card border border-border p-4 text-small">
            <p className="label-caps text-ink-700">Messages to the family</p>
            <ul className="mt-2 divide-y divide-border">
              {messages.length === 0 && (
                <li className="py-2 text-ink-500">Nothing sent about this visit yet.</li>
              )}
              {messages.map((m) => (
                <Check key={m.text} ok={m.ok} text={m.text} />
              ))}
            </ul>
          </section>
          <section className="rounded-card border border-border p-4 text-small">
            <p className="label-caps text-ink-700">History</p>
            <ol className="mt-2 space-y-2 border-l border-border pl-4">
              {ref?.offer?.status === "accepted" && (
                <li>
                  <b className="text-ink-900">Offer accepted</b> by{" "}
                  {t ? firstName(t.name) : "the therapist"}
                </li>
              )}
              <li>
                <b className="text-ink-900">Booked</b>
                {v.bookedBy ? ` by ${v.bookedBy}` : ""}
                {ref ? " from the referral" : ""} · {dayShort(bookedOn)}
              </li>
              {v.status === "cancelled" && (
                <li>
                  <b className="text-over">Cancelled</b>
                  {v.movedTo ? ` · moved to ${v.movedTo}` : ""}
                </li>
              )}
            </ol>
            {v.note && <p className="mt-3 text-ink-700">Note: {v.note}</p>}
          </section>
          {t && (
            <Link
              href={`/care/schedule?view=week&therapist=${t.id}&d=${v.d}`}
              className="flex items-center gap-2 text-small font-semibold"
            >
              <Initials name={t.name} size="sm" />
              {firstName(t.name)}&apos;s week
            </Link>
          )}
        </div>
      </div>
    </Dialog>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <p className="text-ink-500">{k}</p>
      <p className="font-semibold text-ink-900">{v}</p>
    </div>
  );
}

function Check({ ok, text, action }: { ok: boolean; text: string; action?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 py-2">
      {ok ? (
        <CircleCheck className="size-5 flex-none fill-healthy text-surface" aria-label="Done" />
      ) : (
        <span
          className="inline-flex size-5 flex-none items-center justify-center rounded-full bg-watch-dot text-surface"
          aria-label="Pending"
        >
          <Minus className="size-3" aria-hidden="true" />
        </span>
      )}
      <span className="flex-1 text-ink-900">{text}</span>
      {action}
    </li>
  );
}
