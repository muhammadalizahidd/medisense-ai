"use client";

import {
  Activity,
  Baby,
  Check,
  ChevronDown,
  ClipboardList,
  FileText,
  House,
  LogOut,
  MapPin,
  RefreshCw,
  School,
  Target,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { cn } from "@/lib/cn";
import {
  therapyShort,
  workLabel,
  type Step,
  type Tone,
  type WorkItem,
  type WorkType,
} from "@/lib/live/clinical-list";

export const workLook: Record<WorkType, { icon: LucideIcon; tone: string; card: string }> = {
  assessment: {
    icon: ClipboardList,
    tone: "bg-kind-violet/12 text-kind-violet",
    card: "bg-kind-violet/12 text-kind-violet",
  },
  session: {
    icon: Activity,
    tone: "bg-healthy-bg text-healthy",
    card: "bg-healthy-bg text-healthy",
  },
  plan: {
    icon: Target,
    tone: "bg-available-bg text-available",
    card: "bg-available-bg text-available",
  },
  review: { icon: RefreshCw, tone: "bg-watch-bg text-watch", card: "bg-watch-bg text-watch" },
  discharge: { icon: LogOut, tone: "bg-sunken text-ink-700", card: "bg-sunken text-ink-700" },
  report: { icon: FileText, tone: "bg-over-bg text-over", card: "bg-over-bg text-over" },
};

export function WorkBadge({ type }: { type: WorkType }) {
  const { icon: Icon, tone } = workLook[type];
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-tag px-3 text-small font-semibold whitespace-nowrap",
        tone,
      )}
    >
      <Icon className="size-4 flex-none" aria-hidden="true" />
      {workLabel[type]}
    </span>
  );
}

const stepTone: Record<Step, string> = {
  done: "bg-healthy-dot",
  current: "bg-watch-dot",
  late: "bg-over-dot",
  todo: "bg-border",
};
const stepWord: Record<Step, string> = {
  done: "done",
  current: "current",
  late: "blocked or late",
  todo: "not started",
};

/** The stage column: four steps, then the words and what is left. */
export function StageBar({ item }: { item: WorkItem }) {
  return (
    <div className="min-w-0">
      <div
        role="img"
        aria-label={`Steps: ${item.steps.map((s, i) => `${i + 1} ${stepWord[s]}`).join(", ")}`}
        className="flex gap-1"
      >
        {item.steps.map((s, i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full", stepTone[s])} />
        ))}
      </div>
      <p className="mt-1.5 text-small font-semibold text-ink-900">{item.stage}</p>
      <p className="text-caption text-ink-500">{item.stageNote}</p>
    </div>
  );
}

const settingIcon: Record<string, LucideIcon> = {
  Home: House,
  Telehealth: Video,
  School,
  Daycare: Baby,
  "Day Program": Users,
  Community: MapPin,
};

export function SettingText({ kind, place }: { kind: string; place?: string }) {
  const Icon = settingIcon[kind] ?? House;
  return (
    <span className="inline-flex items-center gap-1.5 text-caption text-ink-500">
      <Icon className="size-3.5 flex-none" aria-hidden="true" />
      {kind === "Home" ? "Home" : kind}
      {place && kind !== "Telehealth" ? ` · ${place}` : ""}
    </span>
  );
}

const toneText: Record<Tone, string> = {
  over: "text-over",
  watch: "text-watch",
  plain: "text-ink-500",
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
  })
    .format(new Date(iso))
    .replace(",", "");

export function ItemRow({ item }: { item: WorkItem }) {
  return (
    <tr
      className={cn(
        "border-t border-border align-middle transition-colors hover:bg-sunken/50",
        !item.mine && "bg-page/40",
      )}
    >
      <td className="px-5 py-3.5">
        <WorkBadge type={item.type} />
      </td>
      <td className="px-3 py-3.5">
        <p className="text-body font-semibold text-ink-900">{item.patient}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-500">
          {item.detail}
          <ProgramTag program={item.program} />
        </p>
      </td>
      <td className="px-3 py-3.5">
        <StageBar item={item} />
      </td>
      <td className="px-3 py-3.5">
        {item.visitAt ? (
          <>
            <p className="text-small font-semibold text-ink-900">{when(item.visitAt)}</p>
            {item.setting && <SettingText kind={item.setting} place={item.place} />}
          </>
        ) : (
          <>
            <p className="text-small font-semibold text-ink-900">Not booked</p>
            {item.setting && <SettingText kind={item.setting} place={item.place} />}
          </>
        )}
      </td>
      <td className="px-3 py-3.5">
        <p
          className={cn(
            "text-small font-semibold",
            item.dueTone === "plain" ? "text-ink-900" : toneText[item.dueTone],
          )}
        >
          {item.dueText}
        </p>
        {item.dueNote && (
          <p
            className={cn(
              "text-caption",
              item.dueTone === "plain" ? "text-ink-500" : toneText[item.dueTone],
            )}
          >
            {item.dueNote}
          </p>
        )}
      </td>
      <td className="px-5 py-3.5 text-right">
        {item.action ? (
          <ButtonLink
            href={item.action.href}
            variant={item.action.quiet ? "secondary" : "primary"}
            size="sm"
            className="h-9 min-w-24 px-4"
            aria-label={`${item.action.label}: ${item.patient}, ${item.detail}`}
          >
            {item.mine ? item.action.label : "Open"}
          </ButtonLink>
        ) : (
          <span className="inline-flex h-8 items-center rounded-tag bg-sunken px-3 text-caption font-semibold text-ink-700">
            Waiting
          </span>
        )}
      </td>
    </tr>
  );
}

/** A filter with a list of ticks and how many items each option matches. */
export function MultiPill({
  label,
  icon: Icon,
  value,
  options,
  onChange,
  active,
  single = false,
  summary,
}: {
  label: string;
  icon?: LucideIcon;
  value: string[];
  options: { id: string; label: string; count?: number; note?: string }[];
  onChange: (v: string[]) => void;
  /** Lit when the filter differs from the default. */
  active: boolean;
  single?: boolean;
  summary?: string;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const text =
    summary ??
    (value.length === 0
      ? ""
      : value.length === 1
        ? (options.find((o) => o.id === value[0])?.label ?? value[0])
        : `${value.length} chosen`);
  const toggle = (id: string) =>
    onChange(
      single
        ? value.includes(id)
          ? []
          : [id]
        : value.includes(id)
          ? value.filter((x) => x !== id)
          : [...value, id],
    );
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "inline-flex h-10 cursor-pointer items-center gap-2 rounded-control border bg-surface px-3.5 text-small font-semibold whitespace-nowrap text-ink-900 transition-colors hover:bg-sunken",
          active ? "border-accent-fill bg-accent-tint text-accent" : "border-border-strong",
        )}
      >
        {Icon && <Icon className="size-4" aria-hidden="true" />}
        {label}
        {text ? <span>: {text}</span> : null}
        <ChevronDown className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={label}
          aria-multiselectable={!single}
          className="absolute top-full left-0 z-30 mt-1 max-h-80 min-w-56 overflow-y-auto rounded-control border border-border bg-raised p-1 shadow-overlay"
        >
          {options.map((o) => {
            const on = value.includes(o.id);
            return (
              <li key={o.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => {
                    toggle(o.id);
                    if (single) setOpen(false);
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2.5 rounded-control px-3 py-2 text-left text-small hover:bg-sunken",
                    on ? "font-semibold text-ink-900" : "text-ink-900",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-4 flex-none items-center justify-center rounded-[4px] border",
                      on
                        ? "border-accent-fill bg-accent-fill text-on-accent"
                        : "border-border-strong",
                    )}
                  >
                    {on && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    {o.label}
                    {o.note && <span className="ml-1.5 text-caption text-ink-500">{o.note}</span>}
                  </span>
                  {o.count !== undefined && (
                    <span className="text-caption text-ink-500 tabular-nums">{o.count}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Chip({
  children,
  onRemove,
  label,
}: {
  children: ReactNode;
  onRemove: () => void;
  label: string;
}) {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-tag border border-healthy-dot/30 bg-healthy-bg pr-1 pl-3 text-small font-semibold text-healthy">
      {children}
      <button
        type="button"
        aria-label={`Remove filter: ${label}`}
        onClick={onRemove}
        className="flex size-6 cursor-pointer items-center justify-center rounded-full text-base leading-none hover:bg-surface/60"
      >
        ×
      </button>
    </span>
  );
}

export { therapyShort };
