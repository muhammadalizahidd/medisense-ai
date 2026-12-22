"use client";

import {
  Baby,
  BellRing,
  CalendarCheck2,
  Check,
  CircleAlert,
  Clock3,
  Send,
  ShieldCheck,
  ShieldX,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import type { Actor } from "@/lib/admin-flow/actions";
import { firstName, therapistOf } from "@/lib/admin-flow/derive";
import {
  blockedVisits,
  CHECK_FOR,
  CHECK_SHORT,
  checkLook,
  checkName,
  checkOf,
  checksQueue,
  checksSummary,
  isChildVisit,
  peopleTotals,
  regionLabel,
  requiredChecks,
  timeLeft,
  waitingReview,
  type CheckGroup,
} from "@/lib/admin-flow/people";
import { dayMonth, dayShort, dayYear, yearOf } from "@/lib/admin-flow/time";
import {
  CLINICAL_LEAD,
  DISCIPLINES,
  PRACTITIONER,
  type CheckKind,
  type FlowState,
  type StaffCheck,
  type Therapist,
} from "@/lib/admin-flow/types";
import { act, setQueryParam, useQueryParam } from "../use-flow";
import { Empty, Initials, StageCard } from "../ui";
import {
  AfterTile,
  afterGrid,
  CheckIcon,
  DocumentDialog,
  lookLabel,
  lookTone,
  ReasonDialog,
  Step,
  Tag,
  type Tone,
} from "./bits";

const groupLook: Record<CheckGroup, { label: string; tone: Tone }> = {
  review: { label: "Awaiting review", tone: "neutral" },
  expired: { label: "Expired", tone: "over" },
  missing: { label: "Missing", tone: "over" },
  renew: { label: "Renew in 90 days", tone: "watch" },
};
const ORDER: CheckGroup[] = ["review", "expired", "missing", "renew"];
const date = (d: number) =>
  yearOf(d) === yearOf(0) ? dayMonth(d) : dayYear(d).replace(/^\w+ /, "");

/** Documents waiting, expired or due: the clinical lead verifies; admin can view and ask. */
export function ChecksTab({ state, actor }: { state: FlowState; actor: Actor }) {
  const wanted = useQueryParam("id");
  const [picked, setPicked] = useState<string | null>(null);
  const queue = checksQueue(state);
  const totals = peopleTotals(state);
  const id = picked ?? wanted;
  const first = ORDER.flatMap((g) => queue.filter((x) => x.group === g))[0];
  const selected = therapistOf(state, id) ?? first?.t;
  const choose = (t: Therapist) => {
    setPicked(t.id);
    setQueryParam("id", t.id);
  };
  const groups = (g: CheckGroup) => queue.filter((x) => x.group === g);
  const go = (g: CheckGroup) => {
    const x = groups(g)[0];
    if (x) choose(x.t);
  };
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StageCard
          icon={ShieldCheck}
          label="Compliant"
          value={`${totals.compliant} of ${totals.staff}`}
          sub="Every required check current"
          tone="healthy"
        />
        <StageCard
          icon={Clock3}
          label="Awaiting review"
          value={groups("review").length}
          sub="Documents to verify"
          tone="available"
          onClick={groups("review").length ? () => go("review") : undefined}
        />
        <StageCard
          icon={ShieldX}
          label="Expired"
          value={totals.expired}
          sub="Renewal needed now"
          tone="over"
          onClick={groups("expired").length ? () => go("expired") : undefined}
        />
        <StageCard
          icon={CircleAlert}
          label="Can't be booked"
          value={totals.cantBook}
          sub="Pending or a check expired"
          tone="watch"
        />
        <StageCard
          icon={CalendarCheck2}
          label="Visits at risk"
          value={totals.atRisk}
          sub="Booked without a current check"
          tone={totals.atRisk ? "over" : "neutral"}
        />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)] 2xl:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-card border border-border bg-surface">
          {ORDER.map((g) => {
            const rows = groups(g);
            if (!rows.length) return null;
            const look = groupLook[g];
            return (
              <section key={g}>
                <h3
                  className={cn(
                    "border-b border-border bg-sunken px-4 py-2.5 label-caps",
                    look.tone === "over"
                      ? "text-over"
                      : look.tone === "watch"
                        ? "text-watch"
                        : "text-ink-500",
                  )}
                >
                  {look.label} · {rows.length}
                </h3>
                <ul className="divide-y divide-border border-b border-border">
                  {rows.map(({ t, check, count }) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        aria-pressed={selected?.id === t.id}
                        onClick={() => choose(t)}
                        className={cn(
                          "flex w-full cursor-pointer items-center gap-3 border-l-4 px-3.5 py-3.5 text-left",
                          selected?.id === t.id
                            ? "border-l-accent bg-accent-tint"
                            : "border-l-transparent hover:bg-sunken",
                        )}
                      >
                        <Initials name={t.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body font-semibold text-ink-900">
                            {t.name}
                          </span>
                          <span className="block text-small text-ink-500">
                            {g === "review"
                              ? t.status === "pending"
                                ? `New starter · ${count} ${count === 1 ? "document" : "documents"}`
                                : `New ${check ? CHECK_SHORT[check.kind] : "document"} uploaded`
                              : check
                                ? `${CHECK_SHORT[check.kind]}${check.expiryD !== null ? ` · ${date(check.expiryD)}` : ""}`
                                : "Not uploaded"}
                          </span>
                        </span>
                        {g === "review" ? (
                          <Tag tone="available">Review</Tag>
                        ) : (
                          <Tag tone={look.tone}>
                            {check && check.expiryD !== null
                              ? `${Math.abs(check.expiryD)} days`
                              : "Missing"}
                          </Tag>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <p className="px-4 py-3.5 text-small text-ink-500">
            {totals.compliant} of {totals.staff} clinicians fully compliant.
          </p>
        </div>
        {selected ? (
          <ChecksDetail key={selected.id} state={state} t={selected} actor={actor} />
        ) : (
          <Empty>Every check is verified and in date.</Empty>
        )}
      </div>
    </>
  );
}

export function ChecksDetail({
  state,
  t,
  actor,
}: {
  state: FlowState;
  t: Therapist;
  actor: Actor;
}) {
  const waiting = waitingReview(t);
  // The person ticks each document after looking at it; nothing is ticked for them.
  const [ticked, setTicked] = useState<CheckKind[]>([]);
  const [viewing, setViewing] = useState<StaffCheck | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [seeing, setSeeing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const who = firstName(t.name);
  const lead = !!actor.canVerify;
  const sum = checksSummary(t);
  const blocked = blockedVisits(state, t);
  const children = blocked.filter((v) => isChildVisit(state, v));
  const adults = blocked.filter((v) => !isChildVisit(state, v));
  const card = checkLook(checkOf(t, "blue-card"));
  const cardMissing = t.children && card !== "verified" && card !== "renew";
  const starter = t.status === "pending";
  const sent = waiting[0]?.renewal?.sentD ?? waiting[0]?.sentD;
  const chosen = waiting.filter((c) => ticked.includes(c.kind));
  const need = requiredChecks(t);
  const order: Record<string, number> = {
    review: 0,
    expired: 1,
    rejected: 1,
    renew: 2,
    verified: 3,
    missing: 4,
  };
  const rows = need
    .map((kind) => {
      const c = checkOf(t, kind);
      return { kind, c, look: c?.renewal ? ("review" as const) : checkLook(c) };
    })
    .sort((a, b) => (order[a.look] ?? 0) - (order[b.look] ?? 0));
  const run = async (key: string, action: Parameters<typeof act>[0]) => {
    setBusy(key);
    const ok = await act(action);
    setBusy(null);
    return ok;
  };
  return (
    <article className="rounded-card border border-border bg-surface">
      <header className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-5">
        <Initials name={t.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-h2 font-bold text-ink-900">
            {t.name}
            {starter && " · new starter"}
          </h2>
          <p className="mt-0.5 text-body text-ink-700">
            {PRACTITIONER[t.discipline]} · {regionLabel(t.area)}
            {starter && ` · ${t.startD < 0 ? "started" : "starts"} ${dayYear(t.startD)}`}
            {sent !== undefined && ` · documents sent ${dayShort(sent)}`}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-small text-ink-500">
            <ShieldCheck className="size-4 flex-none" aria-hidden="true" />
            Only the clinical lead can verify. Admin can view and ask for documents.
          </p>
        </div>
        <Tag tone={starter ? "watch" : sum.expired ? "over" : sum.missing ? "over" : "healthy"}>
          {starter
            ? "Pending verification · can't be booked"
            : sum.expired
              ? "Expired · bookings blocked"
              : sum.missing
                ? "A check is missing"
                : "Active"}
        </Tag>
      </header>
      <Step
        n={1}
        title="Check the documents"
        aside={
          <>
            {sum.review > 0 && <Tag tone="available">{sum.review} to review</Tag>}
            <Tag tone="healthy">{sum.current} verified</Tag>
            {sum.expired > 0 && <Tag tone="over">{sum.expired} expired</Tag>}
            {sum.missing > 0 && <Tag tone="over">{sum.missing} missing</Tag>}
          </>
        }
      >
        <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
          {rows.map(({ kind, c, look }) => {
            const expiry = c?.renewal?.expiryD ?? c?.expiryD ?? null;
            const detail = c?.renewal?.detail ?? c?.detail;
            return (
              <li
                key={kind}
                className={cn(
                  "grid items-center gap-x-4 gap-y-2.5 px-4 py-3.5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_8rem_minmax(0,1.2fr)]",
                  look === "review" && "bg-available-bg/40",
                  lookTone[look] === "over" && "bg-over-bg/40",
                )}
              >
                <div className="flex items-center gap-3">
                  <CheckIcon kind={kind} />
                  <div className="min-w-0">
                    <p className="text-body font-semibold text-ink-900">
                      {checkName(kind, t.discipline)}
                    </p>
                    <p className="text-small text-ink-500">
                      {CHECK_FOR[kind] === "All visits" ? "Required · all visits" : CHECK_FOR[kind]}
                    </p>
                  </div>
                </div>
                <div>
                  <p className="text-body font-semibold text-ink-900">
                    {look === "missing"
                      ? "Not uploaded"
                      : expiry === null
                        ? "No expiry"
                        : dayYear(expiry).replace(/^\w+ /, "")}
                  </p>
                  {look !== "missing" && <p className="text-small text-ink-500">{detail}</p>}
                </div>
                <div>
                  <Tag tone={lookTone[look]}>
                    {look === "review" ? "To review" : lookLabel[look]}
                  </Tag>
                </div>
                <div className="flex flex-wrap items-center gap-3 md:justify-end">
                  {look === "review" && c ? (
                    <>
                      <Button size="sm" onClick={() => setViewing(c)}>
                        View
                      </Button>
                      <label
                        className={cn(
                          "flex min-h-9 max-w-44 items-center gap-2 text-small font-semibold",
                          lead ? "cursor-pointer text-available" : "text-ink-500",
                        )}
                      >
                        <input
                          type="checkbox"
                          disabled={!lead}
                          checked={ticked.includes(kind)}
                          onChange={() =>
                            setTicked((x) =>
                              x.includes(kind) ? x.filter((k) => k !== kind) : [...x, kind],
                            )
                          }
                          className="size-5 flex-none accent-accent"
                        />
                        {c.tick ?? "Name, number and dates match"}
                      </label>
                    </>
                  ) : look === "missing" || look === "expired" || look === "rejected" ? (
                    <>
                      {c?.askedD !== undefined && (
                        <span className="text-small text-ink-500">Asked {dayShort(c.askedD)}</span>
                      )}
                      <Button
                        size="sm"
                        loading={busy === kind}
                        onClick={() =>
                          void run(kind, { type: "check.ask", therapistId: t.id, kind })
                        }
                      >
                        <Send className="size-3.5" aria-hidden="true" />
                        {c?.askedD !== undefined ? "Ask again" : "Ask for it"}
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="text-small text-ink-500">
                        {c?.checkedBy
                          ? `${firstName(c.checkedBy)} · ${dayYear(c.checkedD ?? 0).replace(/^\w+ /, "")}`
                          : ""}
                        {look === "renew" && expiry !== null && ` · ${timeLeft(expiry)}`}
                      </span>
                      {c && (
                        <Button size="sm" variant="ghost" onClick={() => setViewing(c)}>
                          View
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Step>
      {blocked.length > 0 && (
        <Step
          n={2}
          title={starter ? "Fix the visits booked too early" : "Fix the visits it blocks"}
          aside={
            <Tag tone="over">
              {blocked.length} booked {starter ? "before verification" : "without a current check"}
            </Tag>
          }
        >
          <div className="grid gap-3 md:grid-cols-2">
            {adults.length > 0 && (
              <div
                className={cn(
                  "rounded-card border px-4 py-4",
                  waiting.length
                    ? "border-healthy-dot/40 bg-healthy-bg/50"
                    : "border-over-dot/40 bg-over-bg/50",
                )}
              >
                <p
                  className={cn(
                    "text-body font-semibold",
                    waiting.length ? "text-healthy" : "text-over",
                  )}
                >
                  {adults.length} {adults.length === 1 ? "visit" : "visits"}
                  {children.length || starter ? " with adults" : ""}
                </p>
                <p className="mt-0.5 text-body text-ink-900">
                  {waiting.length
                    ? `Can stay once ${lead ? "you verify" : "the clinical lead verifies"} the ${waiting.length === 1 ? "document" : `${waiting.length} documents`}.`
                    : "Blocked until a current copy is verified. Cover or move them."}
                </p>
                {!waiting.length && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => setSeeing(true)}>
                      See the {adults.length === 1 ? "visit" : `${adults.length} visits`}
                    </Button>
                  </div>
                )}
              </div>
            )}
            {children.length > 0 && (
              <div className="rounded-card border border-over-dot/40 bg-over-bg/50 px-4 py-4">
                <p className="text-body font-semibold text-over">
                  {children.length} {children.length === 1 ? "visit" : "visits"} with children
                </p>
                <p className="mt-0.5 text-body text-ink-900">
                  Blocked until {cardMissing ? "the Blue Card" : "a current copy"} is verified.{" "}
                  {children.every((v) => v.changeRequested)
                    ? "Sent to Change requests to cover or move."
                    : "Cover or move them."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setSeeing(true)}>
                    See the {children.length === 1 ? "visit" : `${children.length} visits`}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Step>
      )}
      <Step
        n={blocked.length > 0 ? 3 : 2}
        title="Decide"
        aside={
          <>
            <Button disabled={!lead || !waiting.length} onClick={() => setRejecting(true)}>
              Reject…
            </Button>
            <Button
              variant="primary"
              loading={busy === "verify"}
              disabled={!lead || !chosen.length}
              onClick={async () => {
                const ok = await run("verify", {
                  type: "check.verify",
                  therapistId: t.id,
                  kinds: chosen.map((c) => c.kind),
                });
                if (ok) setTicked([]);
              }}
            >
              <Check className="size-4" aria-hidden="true" />
              Verify {chosen.length || waiting.length || ""}{" "}
              {(chosen.length || waiting.length) === 1 ? "document" : "documents"}
            </Button>
          </>
        }
      >
        <p className="text-body text-ink-700">
          {!waiting.length
            ? `Nothing from ${who} is waiting to be verified.`
            : !lead
              ? `${CLINICAL_LEAD}, clinical lead, verifies these. You can view them and ask for what's missing.`
              : chosen.length
                ? `Reject asks for a reason; ${who} sees it and uploads a new copy. After you verify:`
                : `View each document and tick what you checked. Reject asks for a reason; ${who} sees it and uploads a new copy. After you verify:`}
        </p>
        {waiting.length > 0 && (
          <ul className={afterGrid}>
            <AfterTile icon={UserCheck}>
              {starter
                ? cardMissing
                  ? "Can be booked with adults"
                  : "Can be booked"
                : "Bookings carry on past the old expiry"}
            </AfterTile>
            {cardMissing ? (
              <AfterTile icon={Baby} tone="over">
                Children stay blocked until the Blue Card
              </AfterTile>
            ) : (
              <AfterTile icon={Users}>Offered to new patients again</AfterTile>
            )}
            <AfterTile icon={CalendarCheck2}>
              {adults.length
                ? `${adults.length} adult ${adults.length === 1 ? "visit stays" : "visits stay"} as booked`
                : "Booked visits stay as they are"}
            </AfterTile>
            <AfterTile icon={BellRing}>{who} and admin are told</AfterTile>
          </ul>
        )}
      </Step>
      {viewing && <DocumentDialog t={t} check={viewing} onClose={() => setViewing(null)} />}
      {rejecting && (
        <ReasonDialog
          title="Reject a document"
          description={`${who} sees the reason and uploads a new copy.`}
          confirm="Reject"
          choices={waiting.map((c) => ({ id: c.kind, label: CHECK_SHORT[c.kind] }))}
          onSend={(reason, _, kind) =>
            act({ type: "check.reject", therapistId: t.id, kind, reason })
          }
          onClose={() => setRejecting(false)}
        />
      )}
      {seeing && (
        <Dialog
          title={`${who}'s blocked visits`}
          description="These can't go ahead until the check is verified. Change requests finds another therapist or a later time."
          size="md"
          onRequestClose={() => setSeeing(false)}
          footer={
            <>
              <Button onClick={() => setSeeing(false)}>Close</Button>
              {(waiting.length ? children : blocked).every((v) => v.changeRequested) ? (
                <Link
                  href="/care/operations/changes"
                  className={buttonClasses({ variant: "primary" })}
                >
                  Open Change requests
                </Link>
              ) : (
                <Button
                  variant="primary"
                  loading={busy === "changes"}
                  onClick={() =>
                    void run("changes", { type: "check.toChanges", therapistId: t.id })
                  }
                >
                  Send to Change requests
                </Button>
              )}
            </>
          }
        >
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {(waiting.length ? children : blocked).map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="w-24 text-body font-semibold text-ink-900">{dayShort(v.d)}</span>
                <span className="min-w-0 flex-1 text-body text-ink-900">
                  {v.patient}
                  <span className="block text-small text-ink-500">
                    {[v.program, v.type, v.place].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <Tag tone={v.changeRequested ? "watch" : "over"}>
                  {v.changeRequested ? "In Change requests" : "Not moved yet"}
                </Tag>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </article>
  );
}

/** What each therapy must hold, and why. */
export function RequiredChecksDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      title="Required checks by therapy"
      description="Registration, insurance and first aid are needed for every visit. The others depend on who someone sees and where."
      size="md"
      onRequestClose={onClose}
    >
      <ul className="divide-y divide-border rounded-card border border-border bg-surface">
        {DISCIPLINES.map((d) => (
          <li key={d} className="grid gap-1 px-4 py-3 text-body sm:grid-cols-[12rem_1fr]">
            <span className="font-semibold text-ink-900">{PRACTITIONER[d]}</span>
            <span className="text-ink-700">
              {checkName("ahpra", d)}, indemnity insurance, first aid and CPR
            </span>
          </li>
        ))}
      </ul>
      <h3 className="mt-5 mb-2 text-section font-semibold text-ink-900">Added when it applies</h3>
      <ul className="divide-y divide-border rounded-card border border-border bg-surface">
        {(["blue-card", "ndis", "car"] as const).map((k) => (
          <li key={k} className="flex items-center gap-3 px-4 py-3">
            <CheckIcon kind={k} />
            <span className="text-body text-ink-900">
              <span className="font-semibold">{checkName(k, "OT")}</span>
              <span className="block text-small text-ink-500">{CHECK_FOR[k]}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-small text-ink-500">
        Reminders go out 90, 60 and 30 days before a check expires. An expired check can&apos;t be
        booked for what it covers.
      </p>
    </Dialog>
  );
}
