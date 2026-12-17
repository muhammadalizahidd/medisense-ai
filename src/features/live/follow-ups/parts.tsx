"use client";

import {
  CalendarDays,
  Check,
  CircleDashed,
  FileText,
  House,
  MoreHorizontal,
  NotebookPen,
  Phone,
  PhoneOutgoing,
  Share2,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import type { FollowUp, Kind } from "@/lib/live/follow-ups";

export const kindLook: Record<Kind, { icon: LucideIcon; tone: string }> = {
  Call: { icon: Phone, tone: "bg-healthy-bg text-healthy" },
  "Check-in call": { icon: PhoneOutgoing, tone: "bg-healthy-bg text-healthy" },
  "Equipment request": { icon: House, tone: "bg-watch-bg text-watch" },
  Booking: { icon: CalendarDays, tone: "bg-available-bg text-available" },
  "Home program": { icon: NotebookPen, tone: "bg-program-ndis-bg text-program-ndis" },
  Referral: { icon: Share2, tone: "bg-program-early-bg text-program-early" },
  "Letter or report": { icon: FileText, tone: "bg-program-workers-bg text-program-workers" },
  Other: { icon: CircleDashed, tone: "bg-sunken text-ink-700" },
};

export const dayText = (ms: number) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
  })
    .format(ms)
    .replace(",", "");

export const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

export type RowActions = {
  done: (items: FollowUp[]) => void;
  book: (item: FollowUp) => void;
  reassign: (items: FollowUp[]) => void;
  due: (items: FollowUp[]) => void;
  reopen: (item: FollowUp) => void;
};

export function Tick({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <span className="relative inline-flex size-5">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={label}
        className="peer size-5 cursor-pointer appearance-none rounded-full border-2 border-border-strong bg-surface checked:border-accent-fill checked:bg-accent-fill"
      />
      <Check
        aria-hidden="true"
        strokeWidth={3.5}
        className="pointer-events-none absolute inset-0 m-auto hidden size-3 text-on-accent peer-checked:block"
      />
    </span>
  );
}

function RowMenu({ item, actions }: { item: FollowUp; actions: RowActions }) {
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
  const entry =
    "block w-full cursor-pointer rounded-control px-3 py-2 text-left text-small text-ink-900 hover:bg-sunken hover:no-underline";
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={`More actions: ${item.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex size-9 cursor-pointer items-center justify-center rounded-control border border-border-strong text-ink-700 hover:bg-sunken"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute top-full right-0 z-30 mt-1 w-48 rounded-control border border-border bg-raised p-1 shadow-overlay"
        >
          {item.canEdit && item.state !== "done" && (
            <>
              <button
                role="menuitem"
                type="button"
                className={entry}
                onClick={run(() => actions.reassign([item]))}
              >
                Reassign
              </button>
              <button
                role="menuitem"
                type="button"
                className={entry}
                onClick={run(() => actions.due([item]))}
              >
                Change due date
              </button>
            </>
          )}
          {item.canEdit && item.state === "done" && (
            <button
              role="menuitem"
              type="button"
              className={entry}
              onClick={run(() => actions.reopen(item))}
            >
              Reopen
            </button>
          )}
          {item.task.clientId && (
            <Link
              role="menuitem"
              className={entry}
              href={`/therapist/patients/${item.task.clientId}`}
            >
              Open patient
            </Link>
          )}
          <Link role="menuitem" className={entry} href={`/therapist/coordination/${item.id}`}>
            Full record
          </Link>
        </div>
      )}
    </div>
  );
}

function Action({ item, actions }: { item: FollowUp; actions: RowActions }) {
  if (item.state === "done")
    return (
      <Tag tone={item.task.status === "Completed" ? "healthy" : "outline"}>
        {item.task.followUp?.result ?? (item.task.status === "Completed" ? "Done" : "Cancelled")}
      </Tag>
    );
  if (item.owner !== "me")
    return item.state === "waiting" ? (
      <Tag tone="watch">{item.dueNote || "Waiting"}</Tag>
    ) : (
      <Tag tone="available">{item.state === "progress" ? "In progress" : "Accepted"}</Tag>
    );
  // Supervision and safety reviews are closed by the reviewer, on the full record.
  if (["Supervision", "Safety Review"].includes(item.task.category) || item.task.status === "Draft")
    return (
      <ButtonLink size="sm" variant="secondary" href={`/therapist/coordination/${item.id}`}>
        Open
      </ButtonLink>
    );
  if (item.kind === "Booking" && item.task.clientId)
    return (
      <Button size="sm" variant="primary" className="min-w-20" onClick={() => actions.book(item)}>
        Book
      </Button>
    );
  return (
    <Button size="sm" variant="primary" className="min-w-20" onClick={() => actions.done([item])}>
      Done
    </Button>
  );
}

export function FollowUpRow({
  item,
  picked,
  onPick,
  onOpen,
  actions,
}: {
  item: FollowUp;
  picked: boolean;
  onPick: () => void;
  onOpen: () => void;
  actions: RowActions;
}) {
  const look = kindLook[item.kind];
  const late = item.daysLate > 0;
  const pickable = item.canEdit && item.state !== "done";
  return (
    <tr
      onClick={(e) => {
        // The row opens the task; its own controls keep their jobs.
        if (!(e.target as HTMLElement).closest("a, button, input, [role=menu]")) onOpen();
      }}
      className={cn(
        "cursor-pointer border-t border-border align-middle",
        picked ? "bg-accent-tint" : "hover:bg-sunken/50",
      )}
    >
      <td className="w-12 py-3.5 pl-5">
        {pickable && <Tick checked={picked} onChange={onPick} label={`Select ${item.title}`} />}
      </td>
      <td className="px-3 py-3.5">
        <button
          type="button"
          onClick={onOpen}
          className="cursor-pointer text-left text-body font-semibold text-ink-900 hover:text-accent"
        >
          {item.title}
        </button>
        <p className="mt-1">
          <span
            className={cn(
              "inline-flex h-6 items-center gap-1.5 rounded-tag px-2 text-caption font-semibold",
              look.tone,
            )}
          >
            <look.icon className="size-3.5" aria-hidden="true" />
            {item.kind}
          </span>
        </p>
      </td>
      <td className="px-3 py-3.5">
        <p className="text-small font-semibold text-ink-900">
          {item.task.participant ?? "No patient"}
        </p>
        {item.program && (
          <p className="mt-1">
            <ProgramTag program={item.program} />
          </p>
        )}
      </td>
      <td className="px-3 py-3.5">
        <p className="text-small text-ink-900">{item.ref}</p>
        <p className="text-caption text-ink-500">{item.refNote}</p>
      </td>
      <td className="px-3 py-3.5">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              "flex size-9 flex-none items-center justify-center rounded-full text-caption font-bold",
              item.owner === "me" ? "bg-avatar text-on-avatar" : "bg-sunken text-ink-700",
            )}
          >
            {initials(item.task.assignee)}
          </span>
          <span>
            <span className="block text-small text-ink-900">
              {item.task.assignee.split(" ")[0]}
            </span>
            <span className="block text-caption text-ink-500">
              {item.owner === "me" ? "you" : item.owner === "admin" ? "admin" : "therapist"}
            </span>
          </span>
        </span>
      </td>
      <td className="px-3 py-3.5">
        <p className={cn("text-small font-semibold", late ? "text-over" : "text-ink-900")}>
          {item.dueAt === null ? "No date" : dayText(item.dueAt)}
        </p>
        <p className={cn("text-caption", late ? "font-semibold text-over" : "text-ink-500")}>
          {late ? `${item.daysLate} day${item.daysLate === 1 ? "" : "s"} late` : item.dueNote}
        </p>
      </td>
      <td className="py-3.5 pr-5">
        <div className="flex items-center justify-end gap-2">
          <Action item={item} actions={actions} />
          <RowMenu item={item} actions={actions} />
        </div>
      </td>
    </tr>
  );
}
