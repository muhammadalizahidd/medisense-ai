"use client";

import {
  CalendarDays,
  Check,
  HeartHandshake,
  Inbox,
  ShieldCheck,
  UserRound,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { toneTile } from "@/components/ui/page-title";
import { cn } from "@/lib/cn";
import type { PageTone } from "@/lib/page-look";

export const STEPS = [
  { id: "patient", label: "Patient" },
  { id: "funding", label: "Funding and contacts" },
  { id: "care", label: "Care needs" },
  { id: "review", label: "Review" },
] as const;
export type StepId = (typeof STEPS)[number]["id"];

/** The parts the review lists, and the step each one is answered on. */
export const PARTS = {
  patient: { step: "patient", label: "Patient" },
  referral: { step: "patient", label: "Referral" },
  funding: { step: "funding", label: "Funding" },
  contacts: { step: "funding", label: "Contacts" },
  supports: { step: "care", label: "Services" },
  visits: { step: "care", label: "Visits and safety" },
} as const satisfies Record<string, { step: StepId; label: string }>;
export type PartId = keyof typeof PARTS;

const PART_LOOK: Record<PartId | "safety", { icon: LucideIcon; tone: PageTone }> = {
  patient: { icon: UserRound, tone: "blue" },
  referral: { icon: Inbox, tone: "teal" },
  funding: { icon: Wallet, tone: "green" },
  contacts: { icon: UsersRound, tone: "orange" },
  supports: { icon: HeartHandshake, tone: "violet" },
  visits: { icon: CalendarDays, tone: "blue" },
  safety: { icon: ShieldCheck, tone: "orange" },
};

/** A part's icon, the same on its step and on the review, so the eye can find it again. */
export function PartIcon({ part }: { part: keyof typeof PART_LOOK }) {
  const { icon: Icon, tone } = PART_LOOK[part];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-8 flex-none items-center justify-center rounded-control",
        toneTile[tone],
      )}
    >
      <Icon className="size-4.5" />
    </span>
  );
}

/** A compulsory answer nobody has given yet. The label is the field's own, so it can be found. */
export type Gap = { step: StepId; part: PartId; label: string; why: string };

/** A thin strip: where you are and which steps are finished. A step's number never changes. */
export function StepStrip({
  steps,
  current,
  visited,
  gaps,
  onStep,
}: {
  steps: readonly (typeof STEPS)[number][];
  current: StepId;
  visited: ReadonlySet<StepId>;
  gaps: Gap[];
  onStep: (id: StepId) => void;
}) {
  const at = steps.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Steps">
      <ol className="flex gap-1.5">
        {steps.map((s, i) => {
          const on = s.id === current;
          const left = visited.has(s.id) ? gaps.filter((g) => g.step === s.id).length : 0;
          const done = visited.has(s.id) && !left;
          return (
            <li key={s.id} className="min-w-0 flex-1">
              <button
                type="button"
                aria-current={on ? "step" : undefined}
                aria-label={`${s.label}${left ? `, ${left} to add` : done && !on ? ", done" : ""}`}
                onClick={() => onStep(s.id)}
                className={cn(
                  "flex min-h-11 w-full cursor-pointer flex-col justify-center gap-1.5 text-left text-caption md:min-h-9",
                  on ? "font-semibold text-ink-900" : "text-ink-500 hover:text-ink-900",
                )}
              >
                <span
                  className={cn(
                    "h-1 w-full rounded-full",
                    on
                      ? "bg-accent-fill"
                      : left
                        ? "bg-watch-dot"
                        : done
                          ? "bg-healthy-dot"
                          : "bg-border",
                  )}
                  aria-hidden="true"
                />
                <span className="hidden items-center gap-1 @3xl:flex" aria-hidden="true">
                  <span className="truncate">
                    {i + 1}. {s.label}
                  </span>
                  {done && !on && <Check className="size-3.5 flex-none text-healthy" />}
                  {left > 0 && <span className="flex-none text-watch">· Incomplete</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="pb-1 text-caption text-ink-500 @3xl:hidden">
        Step {at + 1} of {steps.length} · {steps[at]?.label}
      </p>
    </nav>
  );
}

/** One step's answers on the review, with a way back to change them. */
export function SummaryRow({
  part,
  rows,
  gaps,
  onEdit,
}: {
  part: PartId;
  rows: [string, ReactNode][];
  gaps: Gap[];
  onEdit: (field?: string) => void;
}) {
  const shown = rows.filter(([, v]) => v);
  const title = PARTS[part].label;
  return (
    <section className="grid gap-x-6 gap-y-2 py-3 @2xl:grid-cols-[176px_minmax(0,1fr)_auto]">
      <h3 className="flex items-center gap-2.5 self-start text-small font-semibold text-ink-900">
        <PartIcon part={part} />
        {title}
      </h3>
      <div className="min-w-0 self-center">
        <dl className="grid gap-x-8 gap-y-1.5 text-small @3xl:grid-cols-2">
          {shown.map(([k, v]) => (
            <div key={k} className="flex min-w-0 gap-3">
              <dt className="w-24 flex-none text-ink-500">{k}</dt>
              <dd className="min-w-0 flex-1 break-words text-ink-900">{v}</dd>
            </div>
          ))}
        </dl>
        {!shown.length && !gaps.length && <p className="text-small text-ink-500">Nothing added</p>}
        {gaps.length > 0 && (
          <ul className={cn("flex flex-wrap gap-1.5", shown.length > 0 && "mt-2.5")}>
            {gaps.map((g) => (
              <li key={g.label}>
                <button
                  type="button"
                  onClick={() => onEdit(g.label)}
                  className="min-h-7 cursor-pointer rounded-tag bg-watch-bg px-2.5 text-caption font-semibold text-watch"
                >
                  Add {g.label.replace(/\?$/, "").toLowerCase().replace(/^ndis/, "NDIS")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        aria-label={`Edit ${title.toLowerCase()}`}
        onClick={() => onEdit()}
        className="min-h-8 cursor-pointer self-start justify-self-start text-small font-semibold text-accent"
      >
        Edit
      </button>
    </section>
  );
}
