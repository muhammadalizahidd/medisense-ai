"use client";

import { useState } from "react";
import { Tag } from "@/components/ui/tag";
import {
  AppEmpty,
  AppList,
  AppRow,
  AppSection,
  AppSegmented,
  AppStatTiles,
  CountPill,
  IconBadge,
  kindTone,
  SkeletonList,
  SkeletonTiles,
  type BadgeTone,
} from "@/features/mobile/ui";
import { useNow, useResource } from "@/lib/live/client";
import { isOpen, type OpsHubDto, type TaskDto } from "@/lib/live/operations";

const SHOWN = 4;

const due = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));

/** What needs doing today and what comes after, from the same records as Work and approvals. */
export function AdminHomeWork({
  className,
  onOpen,
}: {
  className?: string;
  onOpen: (title: string, href: string) => void;
}) {
  const r = useResource<{ hub: OpsHubDto }>("/api/care/operations", (e) => e.type === "care");
  const now = useNow() ?? 0;
  const [view, setView] = useState<"today" | "later">("today");
  const hub = r.data?.hub;
  const open = (hub?.tasks ?? []).filter((t) => isOpen(t.status));
  const byDue = (a: TaskDto, b: TaskDto) => a.dueAt.localeCompare(b.dueAt);
  const isNow = (t: TaskDto) => t.overdue || t.dueToday || t.status === "Escalated";
  const today = open.filter(isNow).sort(byDue);
  const later = open.filter((t) => !isNow(t)).sort(byDue);
  const overdue = open.filter((t) => t.overdue).length;
  const approvals = (hub?.approvals ?? []).filter((a) => a.canDecide).length;
  const list = view === "today" ? today : later;
  const hubLink = () => onOpen("Work and approvals", "/care/operations");

  return (
    <AppSection
      className={className}
      title="Work to Do"
      action={<CountPill onClick={hubLink}>All work</CountPill>}
    >
      {!hub ? (
        r.error ? (
          <AppEmpty icon="task" title="Work couldn't load" compact>
            {r.error}
          </AppEmpty>
        ) : (
          <>
            <SkeletonTiles />
            <SkeletonList rows={3} />
          </>
        )
      ) : (
        <>
          <AppStatTiles
            tiles={[
              {
                label: "Overdue",
                value: overdue,
                icon: "alert",
                tone: overdue ? "red" : "ink",
                onClick: () => setView("today"),
              },
              {
                label: "Due today",
                value: open.filter((t) => t.dueToday && !t.overdue).length,
                icon: "time",
                tone: "amber",
                onClick: () => setView("today"),
              },
              {
                label: "Later",
                value: later.length,
                icon: "visits",
                tone: kindTone.visit,
                onClick: () => setView("later"),
              },
            ]}
          />
          {approvals > 0 && (
            <AppList>
              <AppRow
                icon="verified"
                tone="accent"
                title="Approvals waiting for you"
                subtitle={`${approvals} to decide`}
                onClick={hubLink}
              />
            </AppList>
          )}
          <AppSegmented
            label="Work by when it is due"
            value={view}
            onChange={setView}
            items={[
              { id: "today", label: "Today", count: today.length },
              { id: "later", label: "Later", count: later.length },
            ]}
          />
          {list.length === 0 ? (
            <AppEmpty
              icon="done"
              title={view === "today" ? "Nothing due today" : "Nothing coming up"}
              compact
            />
          ) : (
            <AppList>
              {list.slice(0, SHOWN).map((t) => {
                const late = t.overdue || (now > 0 && new Date(t.dueAt).getTime() < now);
                const tone: BadgeTone = late
                  ? "red"
                  : t.priority === "Urgent" || t.priority === "High"
                    ? "amber"
                    : kindTone.task;
                return (
                  <AppRow
                    key={t.id}
                    leading={<IconBadge icon="task" tone={tone} size={40} />}
                    title={t.title}
                    titleLines={2}
                    subtitle={`${t.participant ?? t.category} · due ${due(t.dueAt)} · ${t.assigneeName ?? t.team}`}
                    subtitleLines={2}
                    trailing={late ? <Tag tone="over">Overdue</Tag> : undefined}
                    onClick={() => onOpen(t.ref, `/care/operations/tasks/${t.id}`)}
                  />
                );
              })}
            </AppList>
          )}
          {list.length > SHOWN && (
            <button
              type="button"
              onClick={hubLink}
              className="min-h-11 cursor-pointer text-small font-semibold text-accent"
            >
              See all {list.length}
            </button>
          )}
        </>
      )}
    </AppSection>
  );
}
