"use client";

import {
  CalendarCheck,
  ClipboardList,
  FileText,
  ListChecks,
  MessagesSquare,
  Phone,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { AiIcon } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { Tag, type TagTone } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import type { WsNote } from "@/lib/live/workspace";

const card = "rounded-card border border-border bg-surface p-5";
const heading = "text-card font-bold text-ink-900";

const noteGroups = [
  {
    id: "assessment",
    label: "Assessment notes",
    icon: ClipboardList,
    tile: "bg-program-ndis-bg text-program-ndis",
    count: "text-program-ndis",
    holds: (n: WsNote) => /assessment/i.test(n.purpose),
  },
  {
    id: "session",
    label: "Session notes",
    icon: CalendarCheck,
    tile: "bg-healthy-bg text-healthy",
    count: "text-healthy",
    holds: (n: WsNote) => !/assessment/i.test(n.purpose) && n.purpose !== "Telehealth Consultation",
  },
  {
    id: "contact",
    label: "Contact notes",
    icon: Phone,
    tile: "bg-available-bg text-available",
    count: "text-available",
    holds: (n: WsNote) => n.purpose === "Telehealth Consultation",
  },
];

/** "Noah Bennett 4 · oldest 110 days", or the first two names. */
function who(notes: WsNote[]) {
  const byName = new Map<string, number>();
  for (const n of notes) byName.set(n.clientName, (byName.get(n.clientName) ?? 0) + 1);
  const oldest = Math.floor(Math.max(...notes.map((n) => n.ageHours)) / 24);
  const names = [...byName].sort((a, b) => b[1] - a[1]);
  const lead = names
    .slice(0, 2)
    .map(([name, count]) => (count > 1 ? `${name} ${count}` : name))
    .join(" · ");
  return oldest > 2 ? `${lead} · oldest ${oldest} days` : lead;
}

export function NotesByType({ notes }: { notes: WsNote[] }) {
  const rows = noteGroups
    .map((g) => ({ ...g, notes: notes.filter(g.holds) }))
    .filter((g) => g.notes.length > 0);
  return (
    <section aria-label="Notes to write" className={card}>
      <h2 className={heading}>Notes to write · by type</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-small text-ink-500">Every note is signed.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {rows.map(({ id, label, icon: Icon, tile, count, notes: list }) => (
            <li key={id}>
              <Link
                href={`/therapist/documentation?type=${id}`}
                className="flex items-center gap-3 py-2.5 text-ink-900 hover:text-ink-900 hover:no-underline"
              >
                <span
                  aria-hidden="true"
                  className={cn("grid size-9 flex-none place-items-center rounded-control", tile)}
                >
                  <Icon className="size-4.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold">{label}</span>
                  <span className="block text-small text-ink-500">{who(list)}</span>
                </span>
                <span className={cn("text-card font-bold tabular-nums", count)}>{list.length}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export type WorkItem = {
  key: string;
  title: string;
  meta: string;
  due: string;
  tag: string;
  tone: TagTone;
  kind: "report" | "task" | "meeting" | "request";
  href: string;
};

const workIcon: Record<WorkItem["kind"], LucideIcon> = {
  report: FileText,
  task: ListChecks,
  meeting: MessagesSquare,
  request: UserPlus,
};

export function OtherWork({
  items,
  total,
  onSeeAll,
}: {
  items: WorkItem[];
  total: number;
  onSeeAll: () => void;
}) {
  return (
    <section aria-label="Other work" className={card}>
      <h2 className={heading}>Other work</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-small text-ink-500">Nothing else is due.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {items.map((x) => {
            const Icon = workIcon[x.kind];
            return (
              <li key={x.key}>
                <Link
                  href={x.href}
                  className="flex items-center gap-3 py-2.5 text-ink-900 hover:text-ink-900 hover:no-underline"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-9 flex-none place-items-center rounded-control bg-sunken text-ink-700"
                  >
                    <Icon className="size-4.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold">{x.title}</span>
                    <span className="block text-small text-ink-500">{x.meta}</span>
                  </span>
                  <Tag tone={x.tone}>{x.tag}</Tag>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {total > 0 && (
        <button
          type="button"
          onClick={onSeeAll}
          className="mt-2 cursor-pointer text-small font-semibold text-accent hover:underline"
        >
          See all {total} to-dos
        </button>
      )}
    </section>
  );
}

export type Suggestion = {
  key: string;
  title: string;
  detail: string;
  run: () => void | Promise<void>;
};

/** Real drafts AI can make now. "Do it" opens the draft for review; it never sends or signs. */
export function Suggestions({ items, busy }: { items: Suggestion[]; busy: string | null }) {
  if (!items.length) return null;
  return (
    <section data-ai-only aria-label="AI suggestions" className={cn(card, "bg-draft")}>
      <div className="flex flex-wrap items-center gap-x-2">
        <h2 className={cn(heading, "flex items-center gap-2")}>
          <AiIcon className="size-4.5" />
          AI suggestions
        </h2>
        <span className="text-small text-ink-500">you decide</span>
      </div>
      <ul className="mt-2 divide-y divide-border">
        {items.map((x) => (
          <li key={x.key} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold text-ink-900">{x.title}</span>
              <span className="block text-small text-ink-500">{x.detail}</span>
            </span>
            <Button
              size="sm"
              variant="primary"
              onClick={x.run}
              loading={busy === x.key}
              disabled={busy !== null}
            >
              Do it
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
