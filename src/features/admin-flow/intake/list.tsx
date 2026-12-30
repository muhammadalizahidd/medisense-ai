"use client";

import { ChevronDown, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SearchField } from "@/components/ui/search-field";
import { cn } from "@/lib/cn";
import { emailsWaiting } from "@/lib/admin-flow/derive";
import { answersFrom } from "@/lib/admin-flow/email-reading";
import { ageFrom } from "@/lib/admin-flow/referral-fields";
import { nowMin } from "@/lib/admin-flow/time";
import type { FlowState, IntakeEmail, Referral } from "@/lib/admin-flow/types";
import { stageLabel } from "./decide";

/** Intake decides who becomes a patient. Matching finds a therapist for whoever was approved. */
export type Space = "intake" | "matching";
export const PATH: Record<Space, string> = {
  intake: "/care/intake",
  matching: "/care/intake/matching",
};

export const STAGES = [
  {
    id: "waiting",
    space: "intake",
    label: "Waiting for a decision",
    empty: "Nobody is waiting for a decision.",
  },
  {
    id: "needs-review",
    space: "intake",
    label: "To review",
    empty: "Nobody is waiting to be reviewed.",
  },
  {
    id: "needs-info",
    space: "intake",
    label: "Needs info",
    empty: "We aren't waiting on anyone.",
  },
  {
    id: "to-check",
    space: "intake",
    label: "Emails to check",
    empty: "Every email has been checked.",
  },
  { id: "waitlisted", space: "intake", label: "Waitlist", empty: "The waitlist is empty." },
  { id: "declined", space: "intake", label: "Declined", empty: "Nobody has been declined." },
  // Patients already on record, listed by PendingIntake rather than from the referrals.
  {
    id: "finish",
    space: "intake",
    label: "Records to finish",
    empty: "Every booked patient's record is complete.",
  },
  {
    id: "unmatched",
    space: "matching",
    label: "Still to match",
    empty: "Everyone approved has a therapist.",
  },
  {
    id: "ready",
    space: "matching",
    label: "Needs a therapist",
    empty: "Everyone approved has been offered to a therapist.",
  },
  {
    id: "offered",
    space: "matching",
    label: "Waiting for an answer",
    empty: "No offer is waiting for an answer.",
  },
  {
    id: "late",
    space: "matching",
    label: "Answer overdue",
    empty: "No therapist is late to answer.",
  },
  {
    id: "matched",
    space: "matching",
    label: "Matched",
    empty: "Nobody has been matched yet.",
  },
] as const satisfies readonly { id: string; space: Space; label: string; empty: string }[];
export type StageId = (typeof STAGES)[number]["id"];

/** What a workspace opens on: everyone who still needs something. */
export const START: Record<Space, StageId> = { intake: "waiting", matching: "unmatched" };

const offerOut = (r: Referral) =>
  r.stage === "matched" && (r.offer?.status === "waiting" || r.offer?.status === "suggested");
const offerLate = (r: Referral) =>
  offerOut(r) &&
  !!r.offer &&
  (r.offer.answerByD < 0 || (r.offer.answerByD === 0 && r.offer.answerByMin < nowMin()));

const inStage: Record<StageId, (r: Referral) => boolean> = {
  waiting: (r) => r.stage === "needs-review" || r.stage === "needs-info",
  "needs-review": (r) => r.stage === "needs-review",
  "needs-info": (r) => r.stage === "needs-info",
  "to-check": () => false,
  waitlisted: (r) => r.stage === "waitlisted",
  declined: (r) => r.stage === "declined",
  finish: () => false,
  unmatched: (r) => r.stage === "ready" || offerOut(r),
  ready: (r) => r.stage === "ready",
  offered: offerOut,
  late: offerLate,
  matched: (r) => r.stage === "matched" && !offerOut(r),
};

/** The workspace a person is worked on in. */
export const spaceOf = (r: Referral): Space =>
  r.stage === "ready" || r.stage === "matched" ? "matching" : "intake";

/** The stage in a referral's own words, for its tag. */
export const stageName = (r: Referral) =>
  r.stage === "ready"
    ? "Needs a therapist"
    : offerOut(r)
      ? "With a therapist"
      : stageLabel[r.stage];

export type Person = { id: string; r?: Referral; e?: IntakeEmail };

export function stageCount(state: FlowState, stage: StageId) {
  const emails = stage === "waiting" || stage === "to-check" ? emailsWaiting(state).length : 0;
  return state.referrals.filter(inStage[stage]).length + emails;
}

/** Everyone in a stage; people who are waiting come oldest first, finished ones newest first. */
export function peopleIn(state: FlowState, stage: StageId): Person[] {
  const emails =
    stage === "waiting" || stage === "to-check"
      ? emailsWaiting(state).map((e) => ({ id: e.id, e }))
      : [];
  const way = stage === "declined" || stage === "matched" ? -1 : 1;
  const referrals = state.referrals
    .filter(inStage[stage])
    .sort((a, b) => way * (a.receivedD - b.receivedD || a.receivedMin - b.receivedMin));
  return [...emails, ...referrals.map((r) => ({ id: r.id, r }))];
}

/** Finds somebody by name, reference or phone. */
export function finds({ r, e }: Person, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (e) {
    const a = answersFrom(e.fields);
    return `${a.first} ${a.last} ${e.from.name} ${e.subject}`.toLowerCase().includes(q);
  }
  if (!r) return false;
  const number = q.replace(/\D/g, "");
  const phones = [r.referrer.phone, r.bookingContact.phone, r.form?.phone].map((p) =>
    (p ?? "").replace(/\D/g, ""),
  );
  return (
    `${r.first} ${r.last}`.toLowerCase().includes(q) ||
    r.id.toLowerCase().includes(q) ||
    (number.length >= 4 && phones.some((p) => p.includes(number)))
  );
}

export const nameOf = ({ r, e }: Person) => {
  if (r) return `${r.first} ${r.last}`;
  const a = e && answersFrom(e.fields);
  return [a?.first, a?.last].filter(Boolean).join(" ") || "Name not found";
};
export const aboutOf = ({ r, e }: Person) => {
  if (r) return [r.age ? `${r.age} yrs` : null, r.suburb].filter(Boolean).join(" · ");
  if (!e) return "";
  const a = answersFrom(e.fields);
  const age = ageFrom(a.dob);
  return [age ? `${age} yrs` : null, a.suburb].filter(Boolean).join(" · ") || e.subject;
};

/** One small field in a case's header. Clicking it moves to somebody else without going back. */
export function PersonPicker({
  state,
  stage,
  selected,
  onPick,
}: {
  state: FlowState;
  stage: StageId;
  selected: string;
  onPick: (person: Person) => void;
}) {
  const [show, setShow] = useState(false);
  const [query, setQuery] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!show) return;
    box.current?.querySelector("input")?.focus();
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setShow(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setShow(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [show]);
  // Someone being looked for by name may be at any stage.
  const from: Person[] = query.trim()
    ? [
        ...emailsWaiting(state).map((e) => ({ id: e.id, e })),
        ...state.referrals.map((r) => ({ id: r.id, r })),
      ]
    : peopleIn(state, stage);
  const rows = from.filter((p) => finds(p, query));
  return (
    <div className="relative max-sm:w-full" ref={box}>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={show}
        onClick={() => {
          setQuery("");
          setShow((x) => !x);
        }}
        className="flex h-10 w-full cursor-pointer items-center gap-2 rounded-control border border-border-strong bg-surface px-3 text-small text-ink-700 hover:bg-sunken sm:w-52"
      >
        <Search className="size-4 flex-none text-ink-500" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-left">Go to another person</span>
        <ChevronDown className="size-4 flex-none text-ink-500" aria-hidden="true" />
      </button>
      {show && (
        <div
          role="dialog"
          aria-label="Go to another person"
          className="absolute top-full right-0 z-30 mt-1 w-full rounded-card border border-border bg-surface shadow-overlay sm:w-80"
        >
          <div className="border-b border-border p-2">
            <SearchField
              label="Search everyone"
              placeholder="Name, number or phone"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-10 w-full"
            />
          </div>
          <ul className="max-h-80 overflow-y-auto p-1">
            {rows.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-current={selected === p.id ? "true" : undefined}
                  onClick={() => {
                    setShow(false);
                    onPick(p);
                  }}
                  className={cn(
                    "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-control px-3 py-1.5 text-left text-small",
                    selected === p.id ? "bg-accent-tint" : "hover:bg-sunken",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink-900">{nameOf(p)}</span>
                    <span className="block truncate text-caption text-ink-500">{aboutOf(p)}</span>
                  </span>
                  <span className="flex-none text-caption text-ink-500">
                    {p.r ? stageName(p.r) : "To check"}
                  </span>
                </button>
              </li>
            ))}
            {rows.length === 0 && (
              <li className="px-3 py-6 text-center text-small text-ink-500">
                {query.trim() ? "Nobody matches that." : STAGES.find((s) => s.id === stage)?.empty}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
