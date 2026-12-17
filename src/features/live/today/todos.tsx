"use client";

import { AlertTriangle, ClipboardList, FileText, ListChecks, UserPlus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { Tag, type TagTone } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import type { AppointmentDto } from "@/lib/live/types";
import type { WorkspaceDto } from "@/lib/live/workspace";
import { kindLabel, type DocRow } from "@/lib/live/docs";
import { daysSince } from "@/lib/live/workspace-counts";
import { dueIn } from "../ops-bits";
import { dayKey } from "./dates";

type Kind = "alert" | "note" | "task" | "assessment" | "request";
type Filter = "all" | "note" | "task" | "alert";

export type Todo = {
  key: string;
  kind: Kind;
  rank: number;
  title: string;
  meta: string;
  tag: string;
  tone: TagTone;
  action: string;
  href?: string;
  visit?: AppointmentDto;
};

const kindIcon: Record<Kind, typeof FileText> = {
  alert: AlertTriangle,
  note: FileText,
  task: ListChecks,
  assessment: ClipboardList,
  request: UserPlus,
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Everything waiting for the therapist, most urgent first, each with the one button that does it. */
export function todosFrom(
  data: WorkspaceDto,
  requests: number,
  now: number,
  notes: DocRow[],
): Todo[] {
  const tasks = data.tasks
    .filter((t) => !t.delegated && t.status !== "Completed" && t.status !== "Cancelled")
    .filter((t) => t.overdue || dayKey(t.dueAt) <= data.today);
  // Overdue tasks and late notes are already in the list as themselves; their alerts would repeat them.
  const alerts = data.alerts.filter(
    (a) => !a.acknowledged && a.kind !== "Overdue follow-up" && a.kind !== "Overdue notes",
  );
  const assessments = data.assessments.filter(
    (a) => a.status === "In Progress" || a.status === "Paused",
  );
  const list: Todo[] = [
    ...alerts.map((a) => ({
      key: `a-${a.key}`,
      kind: "alert" as const,
      rank: a.severity === "High" ? 0 : 5,
      title: a.title,
      meta: a.detail,
      tag: a.severity === "High" ? "Urgent" : "Check",
      tone: (a.severity === "High" ? "over" : "watch") as TagTone,
      action: "Review",
      href: a.href,
    })),
    ...(requests
      ? [
          {
            key: "requests",
            kind: "request" as const,
            rank: 1,
            title: `${plural(requests, "new patient request")} waiting for you`,
            meta: "Accept or decline so the patient isn't left waiting",
            tag: "New",
            tone: "available" as TagTone,
            action: "Review",
            href: "/therapist/patients",
          },
        ]
      : []),
    ...notes.map((n) => {
      const late = n.lateDays > 0;
      const days = daysSince(n.encounterAt, now);
      return {
        key: `n-${n.id}`,
        kind: "note" as const,
        rank: late ? 2 : 4,
        title: `Note for ${n.participant}`,
        meta: `${kindLabel[n.kind]} · visit ${days} day${days === 1 ? "" : "s"} ago`,
        tag: late ? "Late" : "Note",
        tone: (late ? "over" : "watch") as TagTone,
        action: "Finish note",
        href: `/therapist/documentation/${n.id}`,
      };
    }),
    ...tasks.map((t) => ({
      key: `t-${t.id}`,
      kind: "task" as const,
      rank: t.overdue ? 3 : 4,
      title: t.title,
      meta: `${t.participant ? `${t.participant} · ` : ""}${dueIn(t.dueAt, now)}`,
      tag: t.overdue ? "Overdue" : "Due today",
      tone: (t.overdue ? "over" : "watch") as TagTone,
      action: "Open",
      href: `/therapist/tasks/${t.id}`,
    })),
    ...assessments.map((a) => ({
      key: `s-${a.id}`,
      kind: "assessment" as const,
      rank: 6,
      title: `${a.kind} for ${a.clientName}`,
      meta: `${a.done} of ${a.total} sections done`,
      tag: "In progress",
      tone: "available" as TagTone,
      action: "Continue",
      href: `/therapist/assessments/${a.id}`,
    })),
  ];
  return list.sort((a, b) => a.rank - b.rank);
}

/** The full list reads in sections, so fifty items scan as four short lists. */
function groupTodos(list: Todo[]) {
  const order: [string, Kind[]][] = [
    ["Alerts and requests", ["alert", "request"]],
    ["Notes", ["note"]],
    ["Tasks", ["task"]],
    ["Assessments", ["assessment"]],
  ];
  return order
    .map(([title, kinds]) => [title, list.filter((t) => kinds.includes(t.kind))] as const)
    .filter(([, rows]) => rows.length > 0);
}

export function TodoModal({
  todos,
  onClose,
  onNote,
}: {
  todos: Todo[];
  onClose: () => void;
  onNote: (visit: AppointmentDto) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = todos.filter((t) =>
    filter === "all"
      ? true
      : filter === "alert"
        ? t.kind === "alert" || t.kind === "request"
        : t.kind === filter,
  );
  return (
    <Modal
      title="To do"
      description={`${plural(todos.length, "thing")} waiting, most urgent first.`}
      size="lg"
      onClose={onClose}
      toolbar={
        <Segmented<Filter>
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: `All (${todos.length})` },
            { id: "note", label: `Notes (${todos.filter((t) => t.kind === "note").length})` },
            { id: "task", label: `Tasks (${todos.filter((t) => t.kind === "task").length})` },
            {
              id: "alert",
              label: `Alerts (${todos.filter((t) => t.kind === "alert" || t.kind === "request").length})`,
            },
          ]}
        />
      }
    >
      {shown.length === 0 ? (
        <p className="px-6 py-12 text-center text-small text-ink-500">
          Nothing here. You&apos;re up to date.
        </p>
      ) : (
        groupTodos(shown).map(([title, list]) => (
          <section key={title} aria-label={title}>
            <h3 className="sticky top-0 z-1 flex items-baseline justify-between border-b border-border bg-sunken px-6 py-2 text-small font-semibold text-ink-700">
              {title}
              <span className="text-caption font-medium text-ink-500">{list.length}</span>
            </h3>
            <ul className="divide-y divide-border [&>li]:px-6">
              {list.map((t) => (
                <TodoRow key={t.key} t={t} onNote={onNote} />
              ))}
            </ul>
          </section>
        ))
      )}
    </Modal>
  );
}

function TodoRow({ t, onNote }: { t: Todo; onNote: (v: AppointmentDto) => void }) {
  const Icon = kindIcon[t.kind];
  let action: ReactNode;
  if (t.visit) {
    const visit = t.visit;
    action = (
      <Button size="sm" onClick={() => onNote(visit)}>
        {t.action}
      </Button>
    );
  } else {
    action = (
      <ButtonLink size="sm" href={t.href ?? "/therapist/home"}>
        {t.action}
      </ButtonLink>
    );
  }
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span
        aria-hidden="true"
        className={cn(
          "grid size-9 flex-none place-items-center rounded-control",
          t.tone === "over" ? "bg-over-bg text-over" : "bg-sunken text-ink-700",
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-small font-semibold text-ink-900">{t.title}</span>
        <span className="block text-caption text-ink-500">{t.meta}</span>
      </span>
      <Tag tone={t.tone}>{t.tag}</Tag>
      {action}
    </li>
  );
}
