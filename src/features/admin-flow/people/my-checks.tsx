"use client";

import {
  Ban,
  Bell,
  CalendarX,
  CircleCheck,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserX,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Field, inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { firstName } from "@/lib/admin-flow/derive";
import {
  checkLook,
  checkName,
  checkOf,
  checksSummary,
  newPatients,
  requiredChecks,
  timeLeft,
} from "@/lib/admin-flow/people";
import { dayFromIso, dayShort, isoOfDay } from "@/lib/admin-flow/time";
import {
  SERVICE_NAME,
  type CheckFile,
  type CheckKind,
  type StaffCheck,
  type Therapist,
} from "@/lib/admin-flow/types";
import { act, useLead } from "../use-flow";
import { Panel } from "../ui";
import {
  CheckIcon,
  DocumentDialog,
  FileField,
  lookLabel,
  lookTone,
  Tag,
  toneText,
  type Tone,
} from "./bits";
import { plainDate } from "./therapist-list";

const NEED: Record<CheckKind, string | null> = {
  ahpra: "Required",
  insurance: "Required",
  "first-aid": "Required",
  "blue-card": "Children",
  ndis: "NDIS",
  car: "Home visits",
  manual: null,
};
const WHEN: Partial<Record<CheckKind, string>> = {
  "blue-card": "if you see children",
  ndis: "if you see NDIS participants",
  car: "if you do home visits",
};
/** What each document calls its issuer and its number. */
const ASK: Record<CheckKind, { issuer: string | null; number: string }> = {
  ahpra: { issuer: null, number: "Registration number" },
  insurance: { issuer: "Insurer", number: "Policy number" },
  "blue-card": { issuer: null, number: "Card number" },
  ndis: { issuer: null, number: "Clearance number" },
  car: { issuer: "Insurer", number: "Policy number" },
  "first-aid": { issuer: "Training provider", number: "Certificate number" },
  manual: { issuer: "Training provider", number: "Certificate number" },
};
const cols = "xl:grid-cols-[2.25rem_minmax(0,1.6fr)_8.5rem_8rem_minmax(0,1fr)_6.5rem]";

/** My registration and checks: add or renew a document; the clinical lead verifies each one. */
export function MyChecks({ t }: { t: Therapist }) {
  const lead = useLead();
  const [renewing, setRenewing] = useState<CheckKind | null>(null);
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<StaffCheck | null>(null);
  const sum = checksSummary(t);
  const can = newPatients(t);
  const need = requiredChecks(t);
  const kinds: CheckKind[] = [
    ...need,
    ...t.checks.map((c) => c.kind).filter((k) => !need.includes(k)),
  ];
  const blocked = sum.expired > 0 || sum.missing > 0;
  const good = can.ok || (!blocked && sum.current === sum.required);
  const ready = `All ${sum.required} required checks are verified and in date.${sum.renew ? ` ${sum.renew} ${sum.renew === 1 ? "needs" : "need"} renewing in the next 90 days.` : ""}`;
  const Banner = good ? ShieldCheck : ShieldAlert;
  return (
    <div className="space-y-4">
      <section
        className={cn(
          "flex flex-wrap items-center gap-4 rounded-card border px-5 py-4",
          good ? "border-healthy-dot/40 bg-healthy-bg" : "border-over-dot/40 bg-over-bg",
        )}
      >
        <Banner
          className={cn("size-7 flex-none", good ? "text-healthy" : "text-over")}
          aria-hidden="true"
        />
        <div className="min-w-56 flex-1">
          <h2 className="text-section font-semibold text-ink-900">
            {can.ok
              ? "You can take new patients"
              : good
                ? "Your checks are in date"
                : "You can't take new patients yet"}
          </h2>
          <p className="text-small text-ink-700">
            {can.ok
              ? ready
              : good
                ? `${ready} New patients are on hold: ${can.why.toLowerCase()}.`
                : [
                    sum.expired ? `${sum.expired} expired` : "",
                    sum.missing ? `${sum.missing} missing` : "",
                    sum.review ? `${sum.review} waiting for ${firstName(lead)}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ") || can.why}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Tag tone="healthy">{sum.current} verified</Tag>
          <Tag tone={sum.renew ? "watch" : "neutral"}>{sum.renew} renew soon</Tag>
          <Tag tone={sum.review ? "available" : "neutral"}>{sum.review} awaiting review</Tag>
        </div>
      </section>
      <ol className="grid divide-border overflow-hidden rounded-card border border-border bg-surface max-md:divide-y md:grid-cols-3 md:divide-x">
        {[
          ["Add or renew", "Type, number, expiry and a copy of the document"],
          ["Awaiting review", `${lead}, clinical lead, checks it`],
          ["Verified", "Counts towards being able to take new patients"],
        ].map(([title, text], i) => (
          <li key={title} className="flex items-center gap-3 px-5 py-3.5">
            <span className="flex size-8 flex-none items-center justify-center rounded-full bg-accent-tint text-small font-bold text-accent">
              {i + 1}
            </span>
            <span>
              <b className="block text-body font-semibold text-ink-900">{title}</b>
              <span className="text-small text-ink-500">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 rounded-card border border-border bg-surface p-5">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-section font-semibold text-ink-900">Registration and checks</h2>
              <p className="text-small text-ink-500">
                Your registration, checks and insurance. Expiry dates show the full year.
              </p>
            </div>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Add a document
            </Button>
          </div>
          <div className="overflow-hidden rounded-card border border-border">
            <div
              className={cn(
                "hidden gap-4 bg-sunken px-4 py-2.5 label-caps text-ink-500 xl:grid",
                cols,
              )}
            >
              <span />
              <span>Check</span>
              <span>Expires</span>
              <span>Status</span>
              <span>Checked</span>
              <span />
            </div>
            <ul className="divide-y divide-border">
              {kinds.map((kind) => {
                const c = checkOf(t, kind);
                const look = checkLook(c);
                const open = renewing === kind;
                const waiting = !!c?.renewal || look === "review";
                const act = !waiting && look !== "verified";
                return (
                  <li key={kind} className={cn(open && "bg-watch-bg/40")}>
                    <div
                      className={cn(
                        "grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-3.5 text-small max-xl:[&>*:nth-child(n+3)]:col-start-2",
                        cols,
                      )}
                    >
                      <CheckIcon kind={kind} />
                      <span>
                        <b className="mr-2 text-body font-semibold text-ink-900">
                          {checkName(kind, t.discipline)}
                        </b>
                        {need.includes(kind) && NEED[kind] && (
                          <span className="inline-block rounded-tag border border-border-strong px-1.5 py-0.5 text-caption font-semibold text-ink-700">
                            {NEED[kind]}
                          </span>
                        )}
                        <span className="block text-ink-500">{c?.detail || "Not added yet"}</span>
                      </span>
                      <span>
                        {c && c.expiryD !== null ? (
                          <>
                            <b className="block text-body font-medium text-ink-900">
                              {plainDate(c.expiryD)}
                            </b>
                            <span className={look === "expired" ? "text-over" : "text-ink-500"}>
                              {look === "expired"
                                ? `expired ${timeLeft(c.expiryD)}`
                                : timeLeft(c.expiryD)}
                            </span>
                          </>
                        ) : (
                          <span className="text-ink-500">No date yet</span>
                        )}
                      </span>
                      <span className="space-y-1">
                        <Tag tone={lookTone[look]}>{lookLabel[look]}</Tag>
                        {c?.renewal && <Tag tone="available">New copy in review</Tag>}
                      </span>
                      <span className="text-ink-500">
                        {c?.rejectReason
                          ? `Not accepted: ${c.rejectReason}`
                          : c?.renewal
                            ? `Sent ${dayShort(c.renewal.sentD)}`
                            : look === "review"
                              ? `Waiting for ${lead}`
                              : look === "renew" && c?.remindedD !== undefined
                                ? `Reminder sent ${dayShort(c.remindedD)}`
                                : c?.checkedBy && c.checkedD !== undefined
                                  ? `${c.checkedBy} · ${plainDate(c.checkedD)}`
                                  : "Not checked yet"}
                      </span>
                      <span className="xl:text-right">
                        {act ? (
                          <Button
                            size="sm"
                            variant="primary"
                            aria-expanded={open}
                            onClick={() => setRenewing(open ? null : kind)}
                          >
                            {open ? "Renewing" : look === "missing" ? "Add" : "Renew"}
                          </Button>
                        ) : (
                          c && (
                            <Button size="sm" onClick={() => setViewing(c)}>
                              View
                            </Button>
                          )
                        )}
                      </span>
                    </div>
                    {open && (
                      <div className="px-4 pb-4 xl:pl-17">
                        <div className="rounded-card border border-watch-dot/50 bg-surface p-4">
                          <div className="mb-3 flex flex-wrap items-center gap-2.5">
                            <RefreshCw className="size-5 text-watch" aria-hidden="true" />
                            <h3 className="flex-1 text-body font-semibold text-ink-900">
                              {look === "missing" ? "Add" : "Renew"}:{" "}
                              {lower(checkName(kind, t.discipline))}
                            </h3>
                            {c && c.expiryD !== null && look === "renew" && (
                              <span className="text-small text-ink-500">
                                Your current copy stays valid until {plainDate(c.expiryD)}
                              </span>
                            )}
                          </div>
                          <SendForm t={t} kind={kind} onClose={() => setRenewing(null)} />
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
        <aside className="space-y-4">
          <Panel title="When something expires">
            <ul className="divide-y divide-border">
              {(
                [
                  [Bell, "healthy", "90, 60 and 30 days before", "You and admin get a reminder."],
                  [
                    UserX,
                    "watch",
                    "On the expiry date",
                    "You aren't offered new patients until it's renewed and verified.",
                  ],
                  [
                    Ban,
                    "over",
                    "Visits it covers can't be booked",
                    "No home visits without car insurance. No children without a Blue Card. No NDIS visits without screening.",
                  ],
                  [
                    CalendarX,
                    "over",
                    "Visits already booked",
                    "Admin is told and moves or covers them. You keep your current patients for telehealth where allowed.",
                  ],
                ] satisfies [LucideIcon, Tone, string, string][]
              ).map(([Icon, tone, title, text]) => (
                <li key={title} className="flex gap-3 py-3 text-small text-ink-700">
                  <Icon
                    className={cn("mt-0.5 size-5 flex-none", toneText[tone])}
                    aria-hidden="true"
                  />
                  <span>
                    <b className="block text-body font-semibold text-ink-900">{title}</b>
                    {text}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={`Required for ${SERVICE_NAME[t.discipline]}`}>
            <ul className="space-y-1.5 text-small text-ink-700">
              {need.map((k) => {
                const ok = ["verified", "renew"].includes(checkLook(checkOf(t, k)));
                return (
                  <li key={k} className="flex items-start gap-2.5">
                    <CircleCheck
                      className={cn(
                        "mt-px size-4.5 flex-none",
                        ok ? "text-healthy" : "text-ink-400",
                      )}
                      aria-label={ok ? "In date" : "Not in date"}
                    />
                    <span>
                      {checkName(k, t.discipline)}
                      {WHEN[k] && ` · ${WHEN[k]}`}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-small text-ink-500">
              The clinical lead sets this list for each therapy.
            </p>
          </Panel>
          <Panel title="Activity">
            <ul className="divide-y divide-border">
              {t.history.slice(0, 6).map((h, i) => {
                const Icon = /remind/i.test(h.text)
                  ? Bell
                  : /upload|sent/i.test(h.text)
                    ? Upload
                    : CircleCheck;
                return (
                  <li key={`${h.d}-${i}`} className="flex gap-3 py-2.5 text-small">
                    <Icon className="mt-0.5 size-4 flex-none text-ink-500" aria-hidden="true" />
                    <span>
                      <span className="block text-ink-900">{h.text}</span>
                      <span className="text-ink-500">
                        {dayShort(h.d)}
                        {h.sub && ` · ${h.sub}`}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </aside>
      </div>
      {viewing && <DocumentDialog t={t} check={viewing} onClose={() => setViewing(null)} />}
      {adding && <AddDialog t={t} kinds={kinds} onClose={() => setAdding(false)} />}
    </div>
  );
}

/** Keeps short names such as AHPRA and NDIS as they are. */
const lower = (s: string) =>
  /^[A-Z]{2}|^Blue Card/.test(s) ? s : s[0]?.toLowerCase() + s.slice(1);

function AddDialog({
  t,
  kinds,
  onClose,
}: {
  t: Therapist;
  kinds: CheckKind[];
  onClose: () => void;
}) {
  const lead = useLead();
  const all = kinds.includes("manual") ? kinds : [...kinds, "manual" as const];
  const open = all.filter((k) => checkOf(t, k)?.state !== "review" && !checkOf(t, k)?.renewal);
  const [kind, setKind] = useState<CheckKind | null>(
    open.find((k) => checkLook(checkOf(t, k)) !== "verified") ?? open[0] ?? null,
  );
  return (
    <Dialog
      title="Add a document"
      description={`${lead}, clinical lead, checks it before it counts.`}
      size="md"
      onRequestClose={onClose}
    >
      {kind === null ? (
        <p className="text-body text-ink-700">
          Every document is already waiting for {lead} to review it.
        </p>
      ) : (
        <div className="space-y-4">
          <Field label="What is it for?">
            <Select
              value={kind}
              aria-label="What is it for?"
              className="h-10"
              onChange={(e) => setKind(open.find((k) => k === e.target.value) ?? kind)}
            >
              {open.map((k) => (
                <option key={k} value={k}>
                  {checkName(k, t.discipline)}
                </option>
              ))}
            </Select>
          </Field>
          <SendForm key={kind} t={t} kind={kind} onClose={onClose} />
        </div>
      )}
    </Dialog>
  );
}

function SendForm({ t, kind, onClose }: { t: Therapist; kind: CheckKind; onClose: () => void }) {
  const lead = useLead();
  const ask = ASK[kind];
  const [issuer, setIssuer] = useState("");
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [file, setFile] = useState<CheckFile | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const old = checkOf(t, kind)?.expiryD ?? null;
  const errors = {
    issuer: ask.issuer && !issuer.trim() ? `Add the ${ask.issuer.toLowerCase()}` : undefined,
    number: number.trim() ? undefined : `Add the ${ask.number.toLowerCase()}`,
    expiry: !expiry
      ? "Choose the new expiry date"
      : dayFromIso(expiry) <= Math.max(0, old ?? 0)
        ? "This must be later than the current one"
        : undefined,
    file: file ? undefined : "Add a copy of the document",
  };
  const send = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    setBusy(true);
    const ok = await act({
      type: "check.send",
      therapistId: t.id,
      kind,
      detail: [ask.issuer ? issuer.trim() : issuedFor(kind, t), number.trim()]
        .filter(Boolean)
        .join(" · "),
      expiryD: dayFromIso(expiry),
      file,
    });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <div>
      <div className={cn("grid gap-3", ask.issuer ? "md:grid-cols-3" : "md:grid-cols-2")}>
        {ask.issuer && (
          <Field label={ask.issuer} error={tried ? errors.issuer : undefined}>
            <input
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
              className={inputClass}
            />
          </Field>
        )}
        <Field label={ask.number} error={tried ? errors.number : undefined}>
          <input
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="New expiry date" error={tried ? errors.expiry : undefined}>
          <DateInput
            value={expiry}
            min={isoOfDay(1)}
            aria-label="New expiry date"
            onChange={(e) => setExpiry(e.target.value)}
          />
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="min-w-60 flex-1">
          <FileField value={file} onChange={setFile} label="Copy of the document" />
        </div>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" loading={busy} onClick={() => void send()}>
          <Send className="size-4" aria-hidden="true" />
          Send for review
        </Button>
      </div>
      {tried && errors.file && (
        <p className="mt-1.5 text-caption font-medium text-over">{errors.file}</p>
      )}
      <p className="mt-3 text-small text-ink-500">
        Goes to {lead}, clinical lead. Nothing is checked against a live register; a person checks
        and records the decision.
      </p>
    </div>
  );
}

const issuedFor = (kind: CheckKind, t: Therapist) =>
  kind === "ahpra"
    ? SERVICE_NAME[t.discipline]
    : kind === "blue-card"
      ? "Working with children"
      : "Queensland";
