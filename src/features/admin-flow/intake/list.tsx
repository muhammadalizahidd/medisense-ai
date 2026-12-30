"use client";

import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { emailsWaiting, referralFlags, referralWait } from "@/lib/admin-flow/derive";
import { answersFrom } from "@/lib/admin-flow/email-reading";
import { ageFrom } from "@/lib/admin-flow/referral-fields";
import { clock, dayShort } from "@/lib/admin-flow/time";
import {
  CHANNELS,
  PROGRAMS,
  type FlowState,
  type IntakeEmail,
  type Referral,
} from "@/lib/admin-flow/types";
import { originLabel } from "../request-origin";
import { ChannelBadge, Chip } from "../ui";
import { stageLabel } from "./decide";

export const STAGES = [
  { id: "waiting", label: "Waiting", empty: "Nobody is waiting for a decision." },
  { id: "to-check", label: "Emails to check", empty: "Every email has been checked." },
  { id: "needs-review", label: "To review", empty: "Nobody is waiting to be reviewed." },
  { id: "needs-info", label: "Needs info", empty: "We aren't waiting on anyone." },
  { id: "ready", label: "Needs a therapist", empty: "Everyone approved has a therapist." },
  { id: "offered", label: "With a therapist", empty: "No offer is waiting for an answer." },
  { id: "waitlisted", label: "Waitlist", empty: "The waitlist is empty." },
  { id: "decided", label: "Decided", empty: "Nobody has been decided yet." },
  { id: "finish", label: "Records to finish", empty: "Every booked patient's record is complete." },
] as const;
export type StageId = (typeof STAGES)[number]["id"];

const offerOut = (r: Referral) =>
  r.stage === "matched" && (r.offer?.status === "waiting" || r.offer?.status === "suggested");

const inStage: Record<StageId, (r: Referral) => boolean> = {
  waiting: (r) => r.stage === "needs-review" || r.stage === "needs-info",
  "to-check": () => false,
  "needs-review": (r) => r.stage === "needs-review",
  "needs-info": (r) => r.stage === "needs-info",
  ready: (r) => r.stage === "ready",
  offered: offerOut,
  waitlisted: (r) => r.stage === "waitlisted",
  decided: (r) => r.stage === "declined" || (r.stage === "matched" && !offerOut(r)),
  // Patients already on record, listed by PendingIntake rather than from the referrals.
  finish: () => false,
};

export type Person = { id: string; r?: Referral; e?: IntakeEmail };

export function stageCount(state: FlowState, stage: StageId) {
  const emails = stage === "waiting" || stage === "to-check" ? emailsWaiting(state).length : 0;
  return state.referrals.filter(inStage[stage]).length + emails;
}

/** Everyone in a stage; people who are waiting come oldest first, decided ones newest first. */
export function peopleIn(state: FlowState, stage: StageId): Person[] {
  const emails =
    stage === "waiting" || stage === "to-check"
      ? emailsWaiting(state).map((e) => ({ id: e.id, e }))
      : [];
  const way = stage === "decided" ? -1 : 1;
  const referrals = state.referrals
    .filter(inStage[stage])
    .sort((a, b) => way * (a.receivedD - b.receivedD || a.receivedMin - b.receivedMin));
  return [...emails, ...referrals.map((r) => ({ id: r.id, r }))];
}

const ORIGINS = ["referral", "family", "self"] as const;
const NO_FILTER = { channel: "all", origin: "all", program: "all", owner: "all" };

export function IntakeList({
  state,
  stage,
  selected,
  onPick,
}: {
  state: FlowState;
  stage: StageId;
  selected: string | null;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(NO_FILTER);
  const q = query.trim().toLowerCase();
  const number = q.replace(/\D/g, "");
  // Someone being looked for by name may be at any stage.
  const from: Person[] = q
    ? [
        ...emailsWaiting(state).map((e) => ({ id: e.id, e })),
        ...state.referrals.map((r) => ({ id: r.id, r })),
      ]
    : peopleIn(state, stage);
  const rows = from.filter(({ r, e }) => {
    const channel = r?.channel ?? e?.via;
    if (filter.channel !== "all" && channel !== filter.channel) return false;
    if (filter.origin !== "all" && (r?.request?.origin ?? "referral") !== filter.origin)
      return false;
    if (filter.program !== "all" && r?.program !== filter.program) return false;
    if (filter.owner !== "all" && (filter.owner === "none" ? r?.owner : r?.owner !== filter.owner))
      return false;
    if (!q) return true;
    if (e) {
      const a = answersFrom(e.fields);
      return `${a.first} ${a.last} ${e.from.name} ${e.subject}`.toLowerCase().includes(q);
    }
    if (!r) return false;
    const phones = [r.referrer.phone, r.bookingContact.phone, r.form?.phone].map((p) =>
      (p ?? "").replace(/\D/g, ""),
    );
    return (
      `${r.first} ${r.last}`.toLowerCase().includes(q) ||
      r.id.toLowerCase().includes(q) ||
      (number.length >= 4 && phones.some((p) => p.includes(number)))
    );
  });
  const owners = [...new Set(state.referrals.map((r) => r.owner).filter((o): o is string => !!o))];
  const used = Object.values(filter).filter((x) => x !== "all").length;
  const set = (key: keyof typeof NO_FILTER) => (e: { target: { value: string } }) =>
    setFilter((x) => ({ ...x, [key]: e.target.value }));

  return (
    <section
      aria-label="People at intake"
      className="flex min-h-0 flex-col rounded-card border border-border bg-surface lg:sticky lg:top-[calc(var(--topbar-h)+16px)] lg:max-h-[calc(100dvh-var(--topbar-h)-32px)]"
    >
      <div className="border-b border-border p-3">
        <div className="flex gap-2">
          <SearchField
            label="Search everyone at intake"
            placeholder="Name, number or phone"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 min-w-0 flex-1"
          />
          <button
            type="button"
            aria-expanded={open}
            aria-label={used ? `Filters, ${used} on` : "Filters"}
            onClick={() => setOpen((x) => !x)}
            className={cn(
              "inline-flex size-10 flex-none cursor-pointer items-center justify-center rounded-control border",
              used
                ? "border-select bg-select text-on-select"
                : "border-border-strong text-ink-700 hover:bg-sunken",
            )}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
          </button>
        </div>
        {open && (
          <div className="mt-3 grid gap-2">
            <Filter label="Came in by" value={filter.channel} onChange={set("channel")}>
              <option value="all">Any way</option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Filter>
            <Filter label="Asked by" value={filter.origin} onChange={set("origin")}>
              <option value="all">Anyone</option>
              {ORIGINS.map((o) => (
                <option key={o} value={o}>
                  {originLabel[o]}
                </option>
              ))}
            </Filter>
            <Filter label="Program" value={filter.program} onChange={set("program")}>
              <option value="all">All</option>
              {PROGRAMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Filter>
            <Filter label="Owner" value={filter.owner} onChange={set("owner")}>
              <option value="all">Anyone</option>
              <option value="none">No owner</option>
              {owners.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </Filter>
            {used > 0 && (
              <button
                type="button"
                className="h-9 cursor-pointer justify-self-start text-small font-semibold text-accent"
                onClick={() => setFilter(NO_FILTER)}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
        {rows.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              aria-current={selected === p.id ? "true" : undefined}
              onClick={() => onPick(p.id)}
              className={cn(
                "flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left",
                selected === p.id ? "bg-accent-tint" : "hover:bg-sunken",
              )}
            >
              {p.r ? <ReferralRow r={p.r} searching={!!q} /> : p.e && <EmailRow e={p.e} />}
            </button>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="px-4 py-8 text-center text-small text-ink-500">
            {q || used ? "Nobody matches that." : STAGES.find((s) => s.id === stage)?.empty}
          </li>
        )}
      </ul>
      <p className="border-t border-border px-4 py-2.5 text-caption text-ink-500">
        {q ? `${rows.length} found across every stage` : `${rows.length} shown`} · everyone needs an
        owner within 1 business day
      </p>
    </section>
  );
}

function Filter({
  label,
  children,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="text-caption font-semibold text-ink-700">
      {label}
      <Select className="mt-1" {...rest}>
        {children}
      </Select>
    </label>
  );
}

function ReferralRow({ r, searching }: { r: Referral; searching: boolean }) {
  const flags = referralFlags(r);
  const wait = referralWait(r);
  const undecided = r.stage === "needs-review" || r.stage === "needs-info";
  const late = undecided && (flags.includes("No owner") || flags.includes("Waiting too long"));
  const worst = r.pills.find((p) => p.tone === "over") ?? r.pills.find((p) => p.tone === "watch");
  const note = !undecided
    ? searching || r.stage === "declined" || r.stage === "matched"
      ? offerOut(r)
        ? "With a therapist"
        : r.stage === "ready"
          ? "Needs a therapist"
          : stageLabel[r.stage]
      : (r.note ?? "")
    : (worst?.label ?? "Ready to approve");
  return (
    <>
      <ChannelBadge channel={r.channel} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-small font-semibold text-ink-900">
            {r.first} {r.last}
          </span>
          <span className="flex-none text-caption text-ink-500">
            {r.receivedD === 0 ? clock(r.receivedMin) : dayShort(r.receivedD).slice(4)}
          </span>
        </span>
        <span className="block truncate text-caption text-ink-500">
          {[r.age || null, r.suburb, r.program].filter(Boolean).join(" · ")}
          {r.request && ` · ${originLabel[r.request.origin].toLowerCase()}`}
        </span>
        <span className="mt-1 flex flex-wrap gap-x-2 text-caption font-semibold">
          {note && (
            <span
              className={
                undecided && worst
                  ? worst.tone === "over"
                    ? "text-over"
                    : "text-watch"
                  : undecided
                    ? "text-healthy"
                    : "text-ink-700"
              }
            >
              {note}
            </span>
          )}
          {undecided && !r.owner && <span className="text-over">No owner</span>}
          {late && r.owner && <span className="text-over">{wait} days waiting</span>}
        </span>
      </span>
    </>
  );
}

/** An email nobody has checked yet: not a person at intake until someone confirms it. */
function EmailRow({ e }: { e: IntakeEmail }) {
  const a = answersFrom(e.fields);
  return (
    <>
      <ChannelBadge channel={e.via} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-small font-semibold text-ink-900">
            {[a.first, a.last].filter(Boolean).join(" ") || "Name not found"}
          </span>
          <span className="flex-none text-caption text-ink-500">
            {e.receivedD === 0 ? clock(e.receivedMin) : dayShort(e.receivedD).slice(4)}
          </span>
        </span>
        <span className="block truncate text-caption text-ink-500">
          {[ageFrom(a.dob), a.suburb].filter((x) => x !== null && x !== "").join(" · ") ||
            e.subject}
        </span>
        <span className="mt-1 block text-caption font-semibold text-watch">
          Check what was read from the {e.via.toLowerCase()}
        </span>
      </span>
    </>
  );
}

export function StageTabs({
  state,
  stage,
  toFinish,
  onStage,
}: {
  state: FlowState;
  stage: StageId;
  /** Undefined until the list has loaded. */
  toFinish: number | undefined;
  onStage: (s: StageId) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Stage">
      {STAGES.map((s) => (
        <Chip
          key={s.id}
          active={stage === s.id}
          onClick={() => onStage(s.id)}
          count={s.id === "finish" ? toFinish : stageCount(state, s.id)}
        >
          {s.label}
        </Chip>
      ))}
    </div>
  );
}
