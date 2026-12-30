"use client";

import { ArrowRight, Bell, Check, Hourglass, X } from "lucide-react";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { firstName, matchFor, patientOf, therapistOf } from "@/lib/admin-flow/derive";
import { addBusinessDays, dayShort, dayYear, dayMonth } from "@/lib/admin-flow/time";
import {
  SERVICE_NAME,
  type Decision,
  type FlowState,
  type Referral,
  type Stage,
} from "@/lib/admin-flow/types";
import type { AcceptedLogin, LoginAsk } from "@/lib/live/family-rules";
import { PortalAccessFields, type PortalAccess } from "../portal-access";
import { act } from "../use-flow";
import { must } from "@/lib/admin-flow/time";

export const stageLabel: Record<Stage, string> = {
  "needs-review": "Needs review",
  "needs-info": "Needs info",
  ready: "Ready to match",
  waitlisted: "Waitlisted",
  declined: "Declined",
  matched: "Matched",
};
export const stageTone = {
  "needs-review": "available",
  "needs-info": "watch",
  ready: "healthy",
  waitlisted: "neutral",
  declined: "neutral",
  matched: "healthy",
} as const;

const WAITLIST_REASONS = [
  "No therapist free in the area",
  "Family asked to start later",
  "Funding not confirmed for this service",
];
const DECLINE_REASONS = [
  "Outside our service area",
  "Service not funded",
  "Needs a service we don't provide",
  "Family withdrew",
  "Duplicate of an existing referral",
];

type Choice = { decision?: Decision; reason: string; reviewD: number };

/** The clinical lead reads the risk and says what must be in place. Admin can't record this. */
export function ClinicalCheck({ r }: { r: Referral }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="mb-4 rounded-card border border-border p-4">
      <p className="text-small text-ink-900">
        <span className="font-semibold">To check:</span>{" "}
        {[r.behaviours, r.risk].filter(Boolean).join(" · ")}
      </p>
      <label className="mt-3 block text-caption font-semibold text-ink-700">
        What you checked, and what must be in place
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={cn(inputClass, "mt-1 h-auto py-2 font-normal")}
        />
      </label>
      <div className="mt-3 flex justify-end">
        <Button
          variant="primary"
          loading={busy}
          disabled={!note.trim()}
          onClick={async () => {
            setBusy(true);
            await act({ type: "referral.clinicalCheck", id: r.id, note });
            setBusy(false);
          }}
        >
          Record clinical check
        </Button>
      </div>
    </div>
  );
}

/** Fridays from four weeks out, as waitlist review dates. */
function reviewDates() {
  const out: number[] = [];
  for (let d = 28; d <= 70; d += 1) {
    if (dayShort(d).startsWith("Fri") && addBusinessDays(d - 1, 1) === d) out.push(d);
  }
  return out.slice(0, 5);
}

export function Decide({
  state,
  r,
  blocked,
  onAccepted,
}: {
  state: FlowState;
  r: Referral;
  blocked: boolean;
  onAccepted: (login: AcceptedLogin) => void;
}) {
  const dates = reviewDates();
  const [choices, setChoices] = useState<Record<string, Choice>>(() =>
    Object.fromEntries(
      r.services.map((s) => [
        s.discipline,
        { decision: s.decision, reason: s.reason ?? "", reviewD: s.reviewD ?? dates[0] ?? 28 },
      ]),
    ),
  );
  const [edited, setEdited] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "send" | null>(null);
  const [access, setAccess] = useState<PortalAccess>({
    email: r.request ? (r.form?.email ?? "") : r.form?.email || r.bookingContact.email || "",
    account: null,
    accountEmail: "",
    relationship: r.request?.relationship ?? "",
    adultConsent: false,
  });
  const [ask, setAsk] = useState<LoginAsk | null>(null);
  const set = (discipline: string, patch: Partial<Choice>) =>
    setChoices((c) => ({ ...c, [discipline]: { ...must(c[discipline], "choice"), ...patch } }));

  const message = useMemo(() => draftMessage(r, choices), [r, choices]);
  const text = edited ?? message;
  const ready = r.services.every((s) => {
    const c = choices[s.discipline];
    if (!c?.decision) return false;
    if (c.decision !== "accept" && !c.reason) return false;
    return true;
  });

  // Sample referrals make no real patient, and a known patient keeps the sign-in they have.
  const needsLogin =
    !!(r.liveId || r.entered) &&
    !r.liveClientId &&
    r.services.some((s) => choices[s.discipline]?.decision === "accept");
  const adult = r.age >= 18 || !r.dob;
  const answered =
    !needsLogin ||
    (r.request
      ? r.request.origin === "self" || !adult || access.adultConsent
      : !ask ||
        access.account === "connect" ||
        (access.account === "family" &&
          !!access.relationship &&
          (!ask.adult || access.adultConsent)));

  const submit = async (send: boolean) => {
    setBusy(send ? "send" : "save");
    const answer = await act({
      type: "referral.decide",
      id: r.id,
      send,
      message: text,
      decisions: r.services.map((s) => ({
        discipline: s.discipline,
        decision: choices[s.discipline]?.decision,
        reason: choices[s.discipline]?.reason || undefined,
        reviewD:
          choices[s.discipline]?.decision === "waitlist"
            ? choices[s.discipline]?.reviewD
            : undefined,
      })),
      ...(needsLogin ? access : {}),
    });
    setBusy(null);
    if (answer && answer.ask) {
      const { email, choices: options } = answer.ask;
      setAsk(answer.ask);
      setAccess((x) => ({
        ...x,
        email,
        accountEmail: email,
        account: options.length === 1 ? (options[0] ?? null) : null,
      }));
    } else if (answer && answer.login) onAccepted(answer.login);
  };

  return (
    <div className="space-y-3">
      {r.services.map((s) => {
        const c = must(choices[s.discipline], "choice");
        const cover = matchFor(state, r, s.discipline).shown.length;
        return (
          <div key={s.discipline} className="rounded-card border border-border p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-section font-semibold text-ink-900">
                  {SERVICE_NAME[s.discipline]}
                </h3>
                <p className="text-small text-ink-500">
                  {s.freq} · {s.places} · {s.urgency}
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label={`Decision for ${SERVICE_NAME[s.discipline]}`}
                className="flex gap-2"
              >
                {(
                  [
                    ["accept", "Accept", Check],
                    ["waitlist", "Waitlist", Hourglass],
                    ["decline", "Decline", X],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={c.decision === value}
                    disabled={blocked}
                    onClick={() =>
                      set(s.discipline, {
                        decision: value,
                        reason: value === c.decision ? c.reason : "",
                      })
                    }
                    className={cn(
                      "inline-flex h-10 cursor-pointer items-center gap-2 rounded-control border px-4 text-small font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      c.decision === value
                        ? value === "accept"
                          ? "border-accent-fill bg-accent-fill text-on-accent"
                          : value === "waitlist"
                            ? "border-watch-dot bg-watch-bg text-watch"
                            : "border-over bg-over-bg text-over"
                        : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {c.decision === "accept" && (
              <p className="mt-3 flex items-center gap-2 text-small text-ink-900">
                <ArrowRight className="size-4 text-accent" aria-hidden="true" />
                <span>
                  Goes to <b>Ready to match</b>. {cover}{" "}
                  {s.discipline === "OT"
                    ? "OTs"
                    : `${SERVICE_NAME[s.discipline].toLowerCase()} therapists`}{" "}
                  cover {r.suburb}
                  {cover > 0 ? " and have room for a new patient." : ". Consider the waitlist."}
                </span>
              </p>
            )}
            {c.decision === "waitlist" && (
              <>
                <div className="mt-3 grid gap-3 @md:grid-cols-[1fr_200px]">
                  <label className="text-caption font-semibold text-ink-700">
                    Waitlist reason
                    <Select
                      className="mt-1"
                      value={c.reason}
                      onChange={(e) => set(s.discipline, { reason: e.target.value })}
                    >
                      <option value="">Choose a reason</option>
                      {WAITLIST_REASONS.map((x) => (
                        <option key={x} value={x}>
                          {x.replace(
                            "therapist",
                            `${s.discipline === "Speech" ? "speech " : ""}therapist`,
                          )}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="text-caption font-semibold text-ink-700">
                    Review again on
                    <Select
                      className="mt-1"
                      value={c.reviewD}
                      onChange={(e) => set(s.discipline, { reviewD: Number(e.target.value) })}
                    >
                      {dates.map((d) => (
                        <option key={d} value={d}>
                          {dayYear(d)}
                        </option>
                      ))}
                    </Select>
                  </label>
                </div>
                <p className="mt-3 flex items-center gap-2 text-small text-ink-900">
                  <Bell className="size-4 text-watch" aria-hidden="true" />
                  <span>
                    Goes to <b>Waitlisted</b>. A task reminds the team on {dayMonth(c.reviewD)}.
                  </span>
                </p>
              </>
            )}
            {c.decision === "decline" && (
              <label className="mt-3 block text-caption font-semibold text-ink-700">
                Decline reason (required)
                <Select
                  className="mt-1"
                  value={c.reason}
                  onChange={(e) => set(s.discipline, { reason: e.target.value })}
                >
                  <option value="">Choose a reason</option>
                  {DECLINE_REASONS.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </div>
        );
      })}

      {needsLogin && (
        <PortalAccessFields
          name={r.first}
          requested={r.request && { ...r.request, adult }}
          value={access}
          ask={ask}
          onChange={(patch) => {
            if (patch.email !== undefined) setAsk(null);
            setAccess((x) => ({
              ...x,
              ...(patch.email !== undefined ? { account: null, accountEmail: "" } : {}),
              ...patch,
            }));
          }}
        />
      )}

      <div className="border-t border-dashed border-border-strong pt-4">
        <p className="label-caps text-ink-700">Tell the family and referrer</p>
        <div className="mt-2 rounded-card border border-border bg-sunken p-4">
          <p className="text-small font-semibold text-ink-900">
            Text to {firstName(r.bookingContact.name) || r.first} · email copy to{" "}
            {firstName(r.referrer.name)}
          </p>
          <textarea
            aria-label="Message to the family"
            value={text}
            onChange={(e) => setEdited(e.target.value)}
            rows={3}
            className="mt-1 w-full resize-y border-0 bg-transparent text-small text-ink-900 outline-none"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {!ready && (
          <span className="mr-auto text-small text-ink-500">
            {blocked
              ? "Waiting for the clinical check."
              : "Choose a decision for each service. Waitlist and Decline need a reason."}
          </span>
        )}
        {ready && !answered && (
          <span className="mr-auto text-small text-ink-500">Say who the email belongs to.</span>
        )}
        <Button
          disabled={!ready || blocked || !answered}
          loading={busy === "save"}
          onClick={() => void submit(false)}
        >
          Save without sending
        </Button>
        <Button
          variant="primary"
          disabled={!ready || blocked || !answered}
          loading={busy === "send"}
          onClick={() => void submit(true)}
        >
          Confirm decision and send
        </Button>
      </div>
    </div>
  );
}

function draftMessage(r: Referral, choices: Record<string, Choice>) {
  // Naming who books visits is optional, so the message falls back to the patient.
  const who = firstName(r.bookingContact.name) || (r.age < 18 ? "there" : r.first);
  const name = r.age < 18 ? `${r.first}'s` : "your";
  // Anyone holding the phone can read a text, so it never names the therapy.
  const by = (d: Decision) => r.services.filter((s) => choices[s.discipline]?.decision === d);
  const some = (xs: unknown[]) => (xs.length === r.services.length ? "" : " for part of it");
  const accepted = by("accept");
  const wait = by("waitlist");
  const declined = by("decline");
  const parts = [`Hi ${who},`];
  if (accepted.length)
    parts.push(
      `we have accepted ${name} referral${some(accepted)} and will call you this week to book the first visit.`,
    );
  if (wait.length) {
    const first = r.services.find((s) => choices[s.discipline]?.decision === "waitlist");
    const d = first ? choices[first.discipline]?.reviewD : undefined;
    const line = `${accepted.length ? "The rest" : "It"} is on our waitlist.${d ? ` We will update you by ${dayMonth(d)}.` : ""}`;
    parts.push(accepted.length ? line : `about ${name} referral: ${line}`);
  }
  if (declined.length)
    parts.push(
      `We are not able to offer ${some(declined) ? "everything asked for" : "this"} at this time, and ${firstName(r.referrer.name)} has the reason.`,
    );
  if (!accepted.length && !wait.length && !declined.length) parts.push("…");
  parts.push("Medisense");
  return parts.join(" ");
}

export function Decided({ state, r }: { state: FlowState; r: Referral }) {
  const patient = patientOf(state, r.patientId);
  const therapist = therapistOf(state, patient?.therapistId ?? r.offer?.therapistId);
  return (
    <div className="space-y-3">
      {r.services.map((s) => (
        <div
          key={s.discipline}
          className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border p-4"
        >
          <div>
            <h3 className="text-section font-semibold text-ink-900">
              {SERVICE_NAME[s.discipline]}
            </h3>
            <p className="text-small text-ink-500">
              {s.freq} · {s.places} · {s.urgency}
              {s.reason ? ` · ${s.reason}` : ""}
              {s.reviewD !== undefined ? ` · review ${dayShort(s.reviewD)}` : ""}
            </p>
          </div>
          <Tag
            tone={
              s.decision === "accept" ? "healthy" : s.decision === "waitlist" ? "watch" : "neutral"
            }
          >
            {s.decision === "accept"
              ? "Accepted"
              : s.decision === "waitlist"
                ? "Waitlisted"
                : s.decision === "decline"
                  ? "Declined"
                  : "Not decided"}
          </Tag>
        </div>
      ))}
      {r.declineReason && (
        <p className="text-small text-ink-700">
          Declined: {r.declineReason}
          {r.told?.state === "portal" && ". They were told in their portal."}
          {r.told?.state === "done" && `. ${r.told.how} by ${r.told.by}.`}
        </p>
      )}
      {patient && (
        <p className="text-small text-ink-700">
          {patient.name} is a patient now with status{" "}
          <b>{patient.status === "needs-therapist" ? "Needs a therapist" : patient.status}</b>
          {therapist
            ? ` · ${r.offer && !patient.therapistId ? "offer with" : "therapist"} ${therapist.name}`
            : ""}
          .
        </p>
      )}
    </div>
  );
}

export function AskInfo({ r, onClose }: { r: Referral; onClose: () => void }) {
  const missing = r.checks.filter((c) => c.ok !== true).map((c) => c.label);
  const [text, setText] = useState(
    missing.length
      ? `Please send: ${missing.join(", ")}.`
      : "Please send the current funding confirmation.",
  );
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Ask for more info"
      description={
        r.request
          ? `${r.request.by} sees this in their account and answers there.`
          : r.liveId
            ? `Nothing is sent. You get a task to phone ${r.referrer.name}${r.referrer.phone ? ` on ${r.referrer.phone}` : ""} and record the answer here.`
            : `Goes to ${r.referrer.name} and moves the referral to Needs info.`
      }
      onRequestClose={onClose}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!text.trim()}
            onClick={async () => {
              setBusy(true);
              if (await act({ type: "referral.askInfo", id: r.id, text })) onClose();
              setBusy(false);
            }}
          >
            {r.liveId && !r.request ? "Add the call" : "Send request"}
          </Button>
        </>
      }
    >
      <label className="block text-caption font-semibold text-ink-700">
        What do you need?
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          className={cn(inputClass, "mt-1 h-auto py-2")}
        />
      </label>
    </Dialog>
  );
}

/** The referrer sees nothing online, so what they said on the phone is written down here. */
export function RecordAnswer({ r, onClose }: { r: Referral; onClose: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Record the answer"
      description={`What ${r.referrer.name} told you. The referral goes back to Needs review.`}
      onRequestClose={onClose}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!text.trim()}
            onClick={async () => {
              setBusy(true);
              if (await act({ type: "referral.answer", id: r.id, text })) onClose();
              setBusy(false);
            }}
          >
            Save answer
          </Button>
        </>
      }
    >
      <label className="block text-caption font-semibold text-ink-700">
        Answer
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          className={cn(inputClass, "mt-1 h-auto py-2")}
        />
      </label>
    </Dialog>
  );
}

/** What the person reads. Plain and kind, and never more than the reason needs. */
const DECLINE_WORDS: Record<string, string> = {
  "Outside our service area": "We don't have therapists in your area at the moment.",
  "Service not funded": "The funding we were given doesn't cover this service.",
  "Needs a service we don't provide": "This needs a service we don't provide.",
  "Family withdrew": "We've closed this request, as you asked.",
  "Duplicate of an existing referral": "We already have a request for this person.",
};

export function DeclineReferral({ r, onClose }: { r: Referral; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [edited, setEdited] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const message = edited ?? DECLINE_WORDS[reason] ?? "";
  return (
    <Dialog
      title={`Decline ${r.first} ${r.last}?`}
      description="They are told in their portal. If they have no account, you'll be asked to tell them yourself. They can send a new request at any time."
      onRequestClose={onClose}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Keep referral</Button>
          <Button
            variant="danger-solid"
            loading={busy}
            disabled={!reason || !message.trim()}
            onClick={async () => {
              setBusy(true);
              if (await act({ type: "referral.decline", id: r.id, reason, message })) onClose();
              setBusy(false);
            }}
          >
            Decline referral
          </Button>
        </>
      }
    >
      <label className="block text-caption font-semibold text-ink-700">
        Reason (required)
        <Select className="mt-1" value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="">Choose a reason</option>
          {DECLINE_REASONS.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </Select>
      </label>
      <label className="mt-4 block text-caption font-semibold text-ink-700">
        What they will read
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setEdited(e.target.value)}
          className={cn(inputClass, "mt-1 h-auto py-2 font-normal")}
        />
      </label>
    </Dialog>
  );
}
