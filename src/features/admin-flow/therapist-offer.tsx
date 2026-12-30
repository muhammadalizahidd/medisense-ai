"use client";

import {
  CalendarDays,
  Check,
  CircleCheck,
  FileText,
  HeartPulse,
  MessageSquare,
  Paperclip,
  Shield,
  Target,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass, Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { firstName, matchFor, serviceToMatch, therapistOf } from "@/lib/admin-flow/derive";
import {
  clock,
  clockRange,
  dayMonth,
  dayShort,
  inSummerSchoolHolidays,
  weekdayName,
} from "@/lib/admin-flow/time";
import { SERVICE_NAME, type FlowState, type Referral } from "@/lib/admin-flow/types";
import { act, setQueryParam, useFlow, useQueryParam } from "./use-flow";
import { must } from "@/lib/admin-flow/time";

/**
 * What the referrals workflow has for this therapist: new patient offers to answer and patients
 * they accepted. Sits on Today, My schedule and My patients; an offer opens as a panel.
 */
export function TherapistFlowBand({ showAccepted = true }: { showAccepted?: boolean }) {
  const { state, actor } = useFlow();
  const wanted = useQueryParam("offer");
  const [picked, setOpen] = useState<string | null>(null);
  const open = picked ?? wanted;
  if (!state || actor?.role !== "therapist") return null;
  const me = actor.therapistId;
  const offers = state.referrals.filter(
    (r) => r.offer?.therapistId === me && r.offer?.status === "waiting",
  );
  const accepted = state.referrals.filter(
    (r) =>
      r.offer?.therapistId === me && r.offer?.status === "accepted" && (r.offer?.sentD ?? -99) > -7,
  );
  const openRef = state.referrals.find((r) => r.id === open);
  const close = () => {
    setOpen(null);
    setQueryParam("offer", null);
  };
  const health = state.patients.filter(
    (p) => p.therapistId === me && p.healthInfo?.some((h) => !h.read),
  );
  if (!offers.length && !(showAccepted && accepted.length) && !openRef && !health.length)
    return null;
  return (
    <>
      <div className="space-y-2">
        {health.map((p) => (
          <section
            key={p.id}
            className="flex flex-wrap items-center gap-3 rounded-card border border-over bg-over-bg px-5 py-3.5"
          >
            <HeartPulse className="size-5 flex-none text-over" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-small text-ink-900">
              <b>New health info for {p.name}</b>, reported by family and checked by admin:{" "}
              {(p.healthInfo ?? [])
                .filter((h) => !h.read)
                .map((h) => h.text)
                .join(" · ")}
              . Read it before the next visit; you decide if anything changes clinically.
            </p>
            <Button size="sm" onClick={() => void act({ type: "health.read", patientId: p.id })}>
              <Check className="size-4" aria-hidden="true" />
              Mark as read
            </Button>
          </section>
        ))}
        {offers.map((r) => (
          <section
            key={r.id}
            className="flex flex-wrap items-center gap-3 rounded-card border border-accent-fill bg-accent-tint px-5 py-3.5"
          >
            <UserPlus className="size-5 flex-none text-accent" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-small text-ink-900">
              <b>
                New patient offer: {r.first} {r.last}, {r.age}
              </b>{" "}
              · {r.offer?.discipline ?? serviceToMatch(r)?.discipline ?? ""} · {r.suburb} · please
              answer by{" "}
              <b>
                {dayShort(r.offer?.answerByD ?? 0)}, {clock(r.offer?.answerByMin ?? 0)}
              </b>
            </p>
            <Button variant="primary" size="sm" onClick={() => setOpen(r.id)}>
              Open offer
            </Button>
          </section>
        ))}
        {showAccepted &&
          accepted.map((r) => {
            const v = state.visits.find((x) => x.id === r.offer?.visitId);
            return (
              <section
                key={r.id}
                className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-5 py-3 text-small"
              >
                <CircleCheck className="size-5 flex-none text-healthy" aria-hidden="true" />
                <p className="flex-1 text-ink-900">
                  <b>
                    {r.first} {r.last}
                  </b>{" "}
                  is in My patients · first visit{" "}
                  {v ? `${dayShort(v.d)} ${clock(v.start)}` : "to be booked"} · {r.first}&apos;s
                  account shows your name and the time.
                </p>
              </section>
            );
          })}
      </div>
      {openRef && openRef.offer && <OfferSheet state={state} r={openRef} onClose={close} />}
    </>
  );
}

function OfferSheet({ state, r, onClose }: { state: FlowState; r: Referral; onClose: () => void }) {
  const o = must(r.offer, "offer");
  const slot = o.times[o.chosen] ?? must(o.times[0], "offer time");
  const service = must(serviceToMatch(r), "service");
  const length = o.length ?? 90;
  const me = therapistOf(state, o.therapistId);
  const match = me
    ? matchFor(state, r, service.discipline).shown.find((m) => m.therapist.id === me.id)
    : undefined;
  const sameDay = state.visits.filter(
    (v) =>
      v.therapistId === o.therapistId &&
      v.d === slot.d &&
      v.id !== o.visitId &&
      v.status !== "cancelled",
  );
  const clash = sameDay.find(
    (v) => slot.start < v.start + v.length + 15 && v.start < slot.start + length + 15,
  );
  const lastBefore = sameDay
    .filter((v) => v.start < slot.start)
    .sort((a, b) => b.start - a.start)[0];
  const freeFrom = lastBefore ? lastBefore.start + lastBefore.length : 9 * 60;
  const [mode, setMode] = useState<"decline" | "ask" | "suggest" | null>(null);
  const [text, setText] = useState("");
  const [pick, setPick] = useState(o.chosen);
  const [busy, setBusy] = useState<string | null>(null);
  const answered = o.status !== "waiting";

  const run = async (key: string, action: Record<string, unknown> & { type: string }) => {
    setBusy(key);
    const ok = await act(action);
    setBusy(null);
    if (ok) onClose();
  };

  return (
    <Sheet
      title={`${r.first} ${r.last}, ${r.age}`}
      size="drawer-wide"
      eyebrow={
        <span className="inline-flex items-center gap-1.5 rounded-tag bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy">
          <UserPlus className="size-3.5" aria-hidden="true" />
          New patient offer
        </span>
      }
      description={
        <>
          {o.sentBy ? `From ${o.sentBy}` : "From the office"} ·{" "}
          {o.sentD === 0 ? "today" : dayShort(o.sentD)} {clock(o.sentMin)} · please answer by{" "}
          <b>
            {dayShort(o.answerByD)}, {clock(o.answerByMin)}
          </b>
        </>
      }
      onClose={onClose}
      footer={
        answered ? (
          <p className="text-small text-ink-700">
            {o.status === "accepted"
              ? "You accepted this offer."
              : o.status === "declined"
                ? "You declined this offer."
                : `You replied: ${o.reply}`}
          </p>
        ) : mode ? (
          <div className="w-full space-y-2">
            <label className="block text-caption font-semibold text-ink-700">
              {mode === "decline"
                ? "Reason (required)"
                : mode === "ask"
                  ? "Your question to admin"
                  : "Which time suits you, and why"}
              {mode === "suggest" && (
                <span className="mt-1 flex flex-wrap gap-2">
                  {o.times.map((t, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPick(i)}
                      className={cn(
                        "h-8 cursor-pointer rounded-control border px-3 text-caption font-semibold",
                        pick === i
                          ? "border-accent-fill bg-accent-fill text-on-accent"
                          : "border-border-strong bg-surface text-ink-900",
                      )}
                    >
                      {dayShort(t.d)} {clock(t.start)}
                    </button>
                  ))}
                </span>
              )}
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={2}
                className={cn(inputClass, "mt-1 h-auto py-2")}
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setMode(null)}>Back</Button>
              <Button
                variant={mode === "decline" ? "danger-solid" : "primary"}
                disabled={mode === "decline" && !text.trim()}
                loading={busy === mode}
                onClick={() =>
                  void run(
                    mode,
                    mode === "decline"
                      ? { type: "offer.decline", id: r.id, reason: text }
                      : {
                          type: "offer.reply",
                          id: r.id,
                          text:
                            mode === "suggest"
                              ? `Suggests ${dayShort(o.times[pick]?.d ?? 0)} ${clock(o.times[pick]?.start ?? 0)}${text ? `: ${text}` : ""}`
                              : `Question: ${text}`,
                        },
                  )
                }
              >
                {mode === "decline" ? "Decline offer" : "Send to admin"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="w-full">
            <p className="mb-3 text-small text-ink-700">
              When you accept, the visit is booked, {r.first} appears in My patients, and their
              account shows your name and the time.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setMode("decline")}>Decline</Button>
              <Button onClick={() => setMode("ask")}>
                <MessageSquare className="size-4" aria-hidden="true" />
                Ask admin
              </Button>
              <Button onClick={() => setMode("suggest")}>Suggest a time</Button>
              <Button
                variant="primary"
                className="ml-auto"
                loading={busy === "accept"}
                onClick={() => void run("accept", { type: "offer.accept", id: r.id })}
              >
                <Check className="size-4" aria-hidden="true" />
                Accept and book
              </Button>
            </div>
          </div>
        )
      }
    >
      <div className="space-y-4">
        <section className="rounded-card border border-border bg-surface p-4">
          <dl className="text-small">
            {[
              ["Program", r.program],
              ["Service", `${SERVICE_NAME[service.discipline]} · ${service.freq.toLowerCase()}`],
              [
                "Where",
                `${o.place ?? "Home"}${(o.place ?? "Home") === "Home" ? `, ${r.address.replace(/ \d{4}$/, "").replace(" Street", " St")}` : ""}${match?.covers ? ` · ${r.suburb} is in your area` : ""}`,
              ],
              ...(r.visitsAt.includes("School")
                ? [
                    [
                      "Later",
                      `School visits ${inSummerSchoolHolidays(slot.d) ? "from Term 1" : "after the first home visits"}${/Tue|Thu/.test(r.comments ?? "") ? ", Tue or Thu" : ""}`,
                    ],
                  ]
                : []),
              ["Diagnosis", r.diagnosis || "Not given"],
              [
                "Books visits",
                r.bookingContact.name
                  ? `${r.bookingContact.name}, ${r.bookingContact.relation} · ${r.bookingContact.method}${r.bookingContact.best ? ` ${r.bookingContact.best}` : ""}`
                  : "Not given. Ask when you call",
              ],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3 border-b border-border py-2.5">
                <dt className="w-28 flex-none text-ink-500">{k}</dt>
                <dd className="font-semibold text-ink-900">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {me?.strengths.slice(0, 1).map((s) => (
              <span
                key={s}
                className="rounded-tag bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy"
              >
                {s}
              </span>
            ))}
            {r.clinicalCheck && (
              <span className="rounded-tag bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy">
                Clinical check by {firstName(r.clinicalCheck.by)}
              </span>
            )}
            {me && (
              <span className="rounded-tag bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy">
                You have room for {me.room} more
              </span>
            )}
          </div>
        </section>

        {(r.behaviours || r.risk) && (
          <section className="rounded-card border border-watch-dot bg-watch-bg p-4 text-small text-ink-900">
            <p className="flex items-center gap-2 label-caps text-watch">
              <Shield className="size-4" aria-hidden="true" />
              Safety
            </p>
            {r.behaviours && (
              <p className="mt-2">
                <b>Behaviours of concern:</b> {r.behaviours}
                {r.present ? ` ${r.present} present.` : ""}
              </p>
            )}
            {r.risk && (
              <p className="mt-2">
                <b>Known risk:</b> {r.risk}
              </p>
            )}
            {r.clinicalCheck && (
              <p className="mt-3 rounded-control bg-surface px-3 py-2 text-ink-700">
                Clinical check by {r.clinicalCheck.by}, clinical lead, {clock(r.clinicalCheck.min)}:
                &ldquo;{r.clinicalCheck.note}&rdquo;
              </p>
            )}
          </section>
        )}

        <section className="rounded-card border border-border bg-surface p-4 text-small">
          <p className="flex items-center gap-2 label-caps text-ink-700">
            <CalendarDays className="size-4" aria-hidden="true" />
            First visit
          </p>
          <p className="mt-2 text-section font-semibold text-ink-900">
            {o.visitType ?? "Assessment"} · {dayShort(slot.d)} · {clockRange(slot.start, length)}
          </p>
          <p className="text-ink-500">
            {(o.place ?? "Home") === "Home"
              ? `Home · ${r.address.replace(/ \d{4}$/, "").replace(" Street", " St")}`
              : o.place}
          </p>
          {clash ? (
            <p className="mt-2 font-semibold text-over">
              Clashes with {clash.patient} at {clock(clash.start)}. Suggest another time.
            </p>
          ) : (
            <p className="mt-2 flex items-center gap-1.5 font-semibold text-healthy">
              <CircleCheck className="size-4" aria-hidden="true" />
              You are free. Nothing else booked after {clock(freeFrom)} that day.
            </p>
          )}
          <p className="mt-1 text-ink-700">
            Then every 2nd {weekdayName(slot.d)} after 3 pm. Admin books these with you after the
            assessment.
          </p>
          {o.times.length > 1 && (
            <p className="mt-1 text-ink-500">
              Other times offered:{" "}
              {o.times
                .filter((_, i) => i !== o.chosen)
                .map((t) => `${dayMonth(t.d)} ${clock(t.start)}`)
                .join(", ")}
            </p>
          )}
        </section>

        {o.note && (
          <section className="rounded-card border border-border bg-surface p-4 text-small">
            <p className="label-caps text-ink-700">Note from admin</p>
            <p className="mt-1 text-ink-900">{o.note}</p>
          </section>
        )}

        <section className="rounded-card border border-border bg-surface p-4 text-small">
          <p className="flex items-center gap-2 label-caps text-ink-700">
            <Paperclip className="size-4" aria-hidden="true" />
            From the referral
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[
              "Full referral",
              ...(r.goals ? ["NDIS goals"] : []),
              ...r.documents
                .filter((d) => d.kind === "file")
                .map((d) => d.name.replace(".pdf", "") + (d.name.endsWith(".pdf") ? ".pdf" : "")),
            ].map((d) => (
              <span
                key={d}
                className="inline-flex h-9 items-center gap-1.5 rounded-control border border-border-strong px-3 font-semibold text-ink-900"
              >
                {d === "NDIS goals" ? (
                  <Target className="size-4 text-accent" aria-hidden="true" />
                ) : (
                  <FileText className="size-4 text-accent" aria-hidden="true" />
                )}
                {d}
              </span>
            ))}
          </div>
          {r.goals && <p className="mt-2 text-ink-700">Goals: {r.goals}</p>}
        </section>
      </div>
    </Sheet>
  );
}

/** A short line for the therapist's Today page linking to the offer. */
export function OfferLink({ id, children }: { id: string; children: React.ReactNode }) {
  return <Link href={`/therapist/schedule?offer=${id}`}>{children}</Link>;
}
