"use client";

import {
  Baby,
  BadgeCheck,
  Car,
  HandHelping,
  HeartPulse,
  Paperclip,
  ShieldCheck,
  Umbrella,
  type LucideIcon,
} from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  CHECK_FOR,
  checkName,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  type CheckLook,
} from "@/lib/admin-flow/people";
import { clock, dayShort, dayYear } from "@/lib/admin-flow/time";
import type { CheckFile, CheckKind, DayHours, StaffCheck, Therapist } from "@/lib/admin-flow/types";
import { act } from "../use-flow";

export type Tone = "healthy" | "watch" | "over" | "available" | "neutral";

const tint: Record<Tone, string> = {
  healthy: "bg-healthy-bg text-healthy",
  watch: "bg-watch-bg text-watch",
  over: "bg-over-bg text-over",
  available: "bg-available-bg text-available",
  neutral: "bg-sunken text-ink-700",
};
export const toneText: Record<Tone, string> = {
  healthy: "text-healthy",
  watch: "text-watch",
  over: "text-over",
  available: "text-available",
  neutral: "text-ink-500",
};

/** A small round status tag. */
export function Tag({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center rounded-full px-2.5 py-0.5 text-caption leading-tight font-semibold whitespace-nowrap",
        tint[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A numbered step of a decision, under a hairline. */
export function Step({
  n,
  title,
  aside,
  children,
}: {
  n: number;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border px-5 py-5 first:border-t-0">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span
          aria-hidden="true"
          className="inline-flex size-7 flex-none items-center justify-center rounded-full bg-avatar text-small font-bold text-on-avatar"
        >
          {n}
        </span>
        <h3 className="flex-1 text-section font-semibold text-ink-900">{title}</h3>
        {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** One thing that happens after a decision. */
export function AfterTile({
  icon: Icon,
  tone = "healthy",
  children,
}: {
  icon: LucideIcon;
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-2.5 rounded-control bg-sunken px-3.5 py-3 text-small text-ink-700">
      <Icon className={cn("mt-0.5 size-4 flex-none", toneText[tone])} aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}
export const afterGrid = "mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4";

/** A coloured note inside a panel. */
export function Callout({
  tone,
  icon: Icon,
  title,
  children,
  aside,
}: {
  tone: Tone;
  icon?: LucideIcon;
  title?: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
}) {
  const edge: Record<Tone, string> = {
    healthy: "border-healthy-dot/40 bg-healthy-bg/50",
    watch: "border-watch-dot/50 bg-watch-bg/50",
    over: "border-over-dot/40 bg-over-bg/50",
    available: "border-available-dot/40 bg-available-bg/50",
    neutral: "border-border bg-sunken",
  };
  return (
    <div
      className={cn(
        "flex flex-wrap items-start gap-x-3 gap-y-2 rounded-card border px-4 py-3.5",
        edge[tone],
      )}
    >
      {Icon && (
        <Icon className={cn("mt-0.5 size-5 flex-none", toneText[tone])} aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1 text-small text-ink-700">
        {title && <p className={cn("text-body font-semibold", toneText[tone])}>{title}</p>}
        {children}
      </div>
      {aside}
    </div>
  );
}

/* Registration and checks. */
export const checkIcon: Record<CheckKind, LucideIcon> = {
  ahpra: BadgeCheck,
  insurance: Umbrella,
  "blue-card": Baby,
  ndis: ShieldCheck,
  car: Car,
  "first-aid": HeartPulse,
  manual: HandHelping,
};
export function CheckIcon({ kind }: { kind: CheckKind }) {
  const Icon = checkIcon[kind];
  return (
    <span className="inline-flex size-9 flex-none items-center justify-center rounded-control bg-accent-tint text-accent">
      <Icon className="size-4.5" aria-hidden="true" />
    </span>
  );
}
export const lookTone: Record<CheckLook, Tone> = {
  verified: "healthy",
  renew: "watch",
  expired: "over",
  review: "available",
  missing: "over",
  rejected: "over",
};
export const lookLabel: Record<CheckLook, string> = {
  verified: "Verified",
  renew: "Renew soon",
  expired: "Expired",
  review: "Awaiting review",
  missing: "Missing",
  rejected: "Not accepted",
};

/** The uploaded copy, or its recorded details when the file isn't kept with the record. */
export function DocumentDialog({
  t,
  check,
  onClose,
}: {
  t: Therapist;
  check: StaffCheck;
  onClose: () => void;
}) {
  const newer = check.renewal;
  const file = newer?.file ?? check.file;
  const expiry = newer?.expiryD ?? check.expiryD;
  const rows = [
    ["Therapist", `${t.name} · ${t.staffId}`],
    ["Details", newer?.detail ?? check.detail],
    ["Expires", expiry === null ? "Doesn't expire" : dayYear(expiry)],
    ["File", file ? `${file.name}${file.size ? ` · ${file.size}` : ""}` : "No file kept"],
    ["Covers", CHECK_FOR[check.kind]],
  ];
  return (
    <Dialog title={checkName(check.kind, t.discipline)} size="md" onRequestClose={onClose}>
      {file?.data?.startsWith("data:image/") ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private upload held in the record
        <img
          src={file.data}
          alt={`${checkName(check.kind, t.discipline)} for ${t.name}`}
          className="mb-4 max-h-[50vh] w-full rounded-control border border-border object-contain"
        />
      ) : file?.data?.startsWith("data:application/pdf") ? (
        <iframe
          src={file.data}
          title={file.name}
          className="mb-4 h-[50vh] w-full rounded-control border border-border"
        />
      ) : null}
      <dl className="divide-y divide-border rounded-card border border-border bg-surface">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 px-4 py-3 text-small">
            <dt className="text-ink-500">{k}</dt>
            <dd className="font-medium text-ink-900">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-small text-ink-500">
        Nothing is checked against a live register. A person checks it and records the decision.
      </p>
    </Dialog>
  );
}

const MAX_FILE = 5 * 1024 * 1024;
/** Small enough to keep with the record; a bigger file keeps its name and size only. */
const KEEP = 600 * 1024;

export function FileField({
  value,
  onChange,
  label = "Document",
}: {
  value: CheckFile | null;
  onChange: (file: CheckFile) => void;
  label?: string;
}) {
  const id = useId();
  async function pick(file: File | undefined) {
    if (!file) return;
    if (!/^(application\/pdf|image\/(png|jpeg))$/.test(file.type)) {
      toast("Choose a PDF, JPG or PNG file", { tone: "error" });
      return;
    }
    if (file.size > MAX_FILE) {
      toast("The file is over 5 MB. Choose a smaller copy.", { tone: "error" });
      return;
    }
    const data =
      file.size <= KEEP
        ? await new Promise<string | undefined>((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve(typeof reader.result === "string" ? reader.result : undefined);
            reader.onerror = () => resolve(undefined);
            reader.readAsDataURL(file);
          })
        : undefined;
    const kb = file.size / 1024;
    onChange({
      name: file.name,
      size: kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`,
      data,
    });
  }
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2.5 rounded-control border border-dashed border-border-strong bg-surface px-3 py-2 text-small">
      <Paperclip className="size-4 flex-none text-ink-500" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate font-medium text-ink-900">
        {value ? value.name : <span className="text-ink-500">PDF, JPG or PNG, up to 5 MB</span>}
        {value?.size && <span className="font-normal text-ink-500"> · {value.size}</span>}
      </span>
      <label
        htmlFor={id}
        className="cursor-pointer font-semibold text-accent focus-within:underline hover:underline"
      >
        {value ? "Replace" : "Choose a file"}
        <input
          id={id}
          type="file"
          aria-label={label}
          accept="application/pdf,image/png,image/jpeg"
          className="sr-only"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
      </label>
    </div>
  );
}

/** Asks for the reason behind a decline or rejection; the person sees it, so it can't be empty. */
export function ReasonDialog({
  title,
  description,
  confirm,
  extra,
  choices,
  onSend,
  onClose,
}: {
  title: string;
  description: string;
  confirm: string;
  /** A second, optional field, such as other dates to suggest. */
  extra?: { label: string; placeholder: string };
  /** Which item the reason is about, when there is more than one. */
  choices?: { id: string; label: string }[];
  onSend: (reason: string, extra: string, choice: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const [choice, setChoice] = useState(choices?.[0]?.id ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  async function send() {
    setTried(true);
    if (!reason.trim()) return;
    setBusy(true);
    const ok = await onSend(reason.trim(), other.trim(), choice);
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Dialog
      title={title}
      description={description}
      size="sm"
      onRequestClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger-solid" loading={busy} onClick={() => void send()}>
            {confirm}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {choices && choices.length > 1 && (
          <div role="radiogroup" aria-label="Which document" className="flex flex-wrap gap-2">
            {choices.map((c) => (
              <Pick key={c.id} on={choice === c.id} onClick={() => setChoice(c.id)}>
                {c.label}
              </Pick>
            ))}
          </div>
        )}
        <Field
          label="Reason"
          error={tried && !reason.trim() ? "Write a reason. They will see it." : undefined}
        >
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            aria-invalid={tried && !reason.trim()}
            className={cn(inputClass, "h-auto py-2")}
          />
        </Field>
        {extra && (
          <Field label={extra.label}>
            <input
              value={other}
              onChange={(e) => setOther(e.target.value)}
              placeholder={extra.placeholder}
              className={inputClass}
            />
          </Field>
        )}
      </div>
    </Dialog>
  );
}

/** One answer in a set of choice pills. */
export function Pick({
  on,
  onClick,
  children,
  multi = false,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  /** Part of a set where several can be on. */
  multi?: boolean;
}) {
  return (
    <button
      type="button"
      role={multi ? "checkbox" : "radio"}
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-small font-semibold transition-colors duration-(--duration-fast) max-md:min-h-11",
        on
          ? "border-select bg-select text-on-select"
          : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
      )}
    >
      {children}
    </button>
  );
}

/* Working week. */
const FROM = 7 * 60;
const SPAN = 12 * 60;
const pos = (min: number) => `${Math.max(0, Math.min(100, ((min - FROM) / SPAN) * 100))}%`;

/** One day's hours on a 7 am to 7 pm line; hours being removed are striped. */
export function DayBar({ now, next }: { now?: DayHours | null; next?: DayHours | null }) {
  const show = next === undefined ? now : next;
  const label = show ? `${clock(show.start)} to ${clock(show.end)}` : "Off";
  return (
    <div
      role="img"
      aria-label={label}
      className="relative h-4 w-full overflow-hidden rounded-full bg-sunken"
    >
      {next !== undefined && now && (
        <span
          className="hatch-over absolute inset-y-0 rounded-full"
          style={{ left: pos(now.start), right: `calc(100% - ${pos(now.end)})` }}
        />
      )}
      {show && (
        <span
          className="absolute inset-y-0 rounded-full bg-accent-fill"
          style={{ left: pos(show.start), right: `calc(100% - ${pos(show.end)})` }}
        />
      )}
    </div>
  );
}
export function BarScale() {
  return (
    <div className="flex justify-between text-caption text-ink-500" aria-hidden="true">
      <span>7 am</span>
      <span>1 pm</span>
      <span>7 pm</span>
    </div>
  );
}

/** The working week, one bar a day. */
export function WeekPattern({ week, next }: { week: DayHours[]; next?: DayHours[] }) {
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-[3rem_1fr_8.5rem] gap-3">
        <span />
        <BarScale />
        <span />
      </div>
      {[1, 2, 3, 4, 5].map((wd) => {
        const now = week.find((h) => h.wd === wd) ?? null;
        const then = next ? (next.find((h) => h.wd === wd) ?? null) : undefined;
        const show = then === undefined ? now : then;
        const changed =
          then !== undefined && (now?.end !== then?.end || now?.start !== then?.start);
        return (
          <div key={wd} className="grid grid-cols-[3rem_1fr_8.5rem] items-center gap-3 text-small">
            <span className="font-semibold text-ink-900" title={WEEKDAY_LONG[wd]}>
              {WEEKDAY_SHORT[wd]}
            </span>
            <DayBar now={now} next={then} />
            <span
              className={cn("text-right", changed ? "font-semibold text-watch" : "text-ink-700")}
            >
              {show ? `${clock(show.start)} – ${clock(show.end)}` : "Off"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Runs one action and shows its button as busy meanwhile. */
/** When a request was sent, as the person who sent it reads it. */
export const askedOn = (d: number) => `asked ${d === 0 ? "today" : dayShort(d)}`;

export function useBusy() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, action: Parameters<typeof act>[0], quiet = false) => {
    setBusy(key);
    const ok = await act(action, { quiet });
    setBusy(null);
    return ok;
  };
  return [busy, run] as const;
}
