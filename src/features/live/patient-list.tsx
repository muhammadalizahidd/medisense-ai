"use client";

import {
  CalendarDays,
  ChevronRight,
  MessageCircle,
  Search,
  ShieldAlert,
  UserPlus,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { Avatar } from "@/components/ui/premium";
import { Segmented } from "@/components/ui/segmented";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { useNow, useResource } from "@/lib/live/client";
import { shortDate, timeOfDay } from "@/lib/live/time";
import type { TherapistHomeDto } from "@/lib/live/types";
import type { WorkspaceDto } from "@/lib/live/workspace";
import { EmptyNote, ErrorNote, LiveBadge, Skeleton } from "./bits";
import { KpiBand } from "./ops-bits";
import { RequestCard } from "./therapist-home";

type Show = "all" | "week" | "todo" | "precaution";

const DAY = 86_400_000;

/** "Today 1:00 pm", "Tomorrow 9:30 am", "Fri, 27 Nov". */
function nextLabel(iso: string, now: number) {
  const key = (ms: number) => new Date(ms + 36e6).toISOString().slice(0, 10);
  const at = Date.parse(iso);
  if (key(at) === key(now)) return `Today ${timeOfDay(iso)}`;
  if (key(at) === key(now + DAY)) return `Tomorrow ${timeOfDay(iso)}`;
  return shortDate(iso);
}

/** Everyone on the therapist's caseload, with when they're next seen and what's left to do. */
export function PatientList() {
  const { data, error, loading, reload } = useResource<WorkspaceDto>(
    "/api/care/workspace",
    (e) => e.type === "care" || e.type === "notification",
  );
  const home = useResource<TherapistHomeDto>(
    "/api/care/therapist",
    (e) => e.type === "care" || e.type === "notification",
  );
  const now = useNow() ?? (data ? Date.parse(data.now) : 0);
  const [show, setShow] = useState<Show>("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    if (!data) return [];
    return data.clients
      .map((c) => {
        const notes = data.notes.filter(
          (n) => n.clientName === c.name && n.status !== "Signed",
        ).length;
        const tasks = data.tasks.filter(
          (t) =>
            t.participant === c.name &&
            !t.delegated &&
            t.overdue &&
            t.status !== "Completed" &&
            t.status !== "Cancelled",
        ).length;
        const assessments = data.assessments.filter(
          (a) => a.clientId === c.id && (a.status === "In Progress" || a.status === "Paused"),
        ).length;
        const nextAt = c.nextVisit ? Date.parse(c.nextVisit) : null;
        return {
          ...c,
          notes,
          tasks,
          assessments,
          todo: notes + tasks + assessments,
          thisWeek: nextAt !== null && nextAt - now < 7 * DAY,
        };
      })
      .sort(
        (a, b) =>
          (a.nextVisit ? Date.parse(a.nextVisit) : Infinity) -
            (b.nextVisit ? Date.parse(b.nextVisit) : Infinity) || a.name.localeCompare(b.name),
      );
  }, [data, now]);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <Skeleton className="h-16" />
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const q = query.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      (show === "all" ||
        (show === "week" && r.thisWeek) ||
        (show === "todo" && r.todo > 0) ||
        (show === "precaution" && r.safetyFlag)) &&
      (!q ||
        `${r.name} ${r.mrn} ${r.suburb} ${r.episodes.map((e) => e.support).join(" ")}`
          .toLowerCase()
          .includes(q)),
  );
  const requests = home.data?.requests.length ?? 0;
  const count = (s: Show) =>
    rows.filter((r) =>
      s === "week" ? r.thisWeek : s === "todo" ? r.todo > 0 : s === "precaution" && r.safetyFlag,
    ).length;

  return (
    <>
      <PageHeader
        eyebrow="My work"
        title="Patients"
        description="Everyone on your caseload. Open a patient to see their visits, notes, assessments, plan and progress in one place."
        actions={<LiveBadge />}
      />
      <div className="flex flex-col gap-6">
        {requests > 0 && (
          <section
            aria-label="New patient requests"
            className="overflow-hidden rounded-card border border-available bg-surface"
          >
            <header className="flex items-center gap-3 border-b border-border bg-available-bg px-5 py-3.5">
              <UserPlus className="size-5 flex-none text-available" aria-hidden="true" />
              <h2 className="flex-1 text-section font-semibold text-ink-900">
                {requests} new patient request{requests === 1 ? "" : "s"}
              </h2>
              <span className="text-caption text-ink-700">Accept or decline</span>
            </header>
            <ul className="grid gap-4 p-5">
              {(home.data?.requests ?? []).map((r) => (
                <RequestCard
                  key={r.id}
                  request={r}
                  onDone={() => {
                    home.reload();
                    reload();
                  }}
                />
              ))}
            </ul>
          </section>
        )}

        <KpiBand
          label="My caseload"
          items={[
            {
              label: "My patients",
              value: rows.length,
              sub: `${rows.reduce((s, r) => s + r.episodes.length, 0)} services`,
              onClick: () => setShow("all"),
            },
            {
              label: "Seeing this week",
              value: count("week"),
              sub: "Visit in the next 7 days",
              onClick: () => setShow("week"),
            },
            {
              label: "Need something",
              value: count("todo"),
              sub: "A note, task or assessment",
              tone: count("todo") ? "watch" : undefined,
              onClick: () => setShow("todo"),
            },
            {
              label: "Precautions",
              value: count("precaution"),
              sub: "Read before visiting",
              tone: count("precaution") ? "over" : undefined,
              onClick: () => setShow("precaution"),
            },
          ]}
        />

        <section className="overflow-hidden rounded-card border border-border bg-surface">
          <div className="flex flex-wrap items-center gap-3 border-b border-border p-3">
            <Segmented<Show>
              label="Show"
              value={show}
              onChange={setShow}
              options={[
                { id: "all", label: `All (${rows.length})` },
                { id: "week", label: "This week" },
                { id: "todo", label: "Need something" },
                { id: "precaution", label: "Precautions" },
              ]}
            />
            <label className="flex h-10 min-w-56 flex-1 items-center gap-2 rounded-control border border-border-strong bg-surface px-3 focus-within:shadow-focus">
              <Search className="size-4 text-ink-500" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search patients"
                placeholder="Name, MRN, suburb or service"
                className="min-w-0 flex-1 bg-transparent text-small outline-none placeholder:text-ink-500"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="cursor-pointer text-ink-500 hover:text-ink-900"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </label>
          </div>

          {shown.length === 0 ? (
            <div className="p-5">
              <EmptyNote title={rows.length ? "Nobody matches." : "No patients yet."}>
                {rows.length
                  ? "Try another name or show everyone."
                  : "Patients appear here when you accept a request."}
              </EmptyNote>
            </div>
          ) : (
            <PatientTable list={shown} now={now} />
          )}
        </section>
      </div>
    </>
  );
}

type Row = WorkspaceDto["clients"][number] & {
  notes: number;
  tasks: number;
  assessments: number;
  todo: number;
  thisWeek: boolean;
};

/** Who you see soonest comes first, so the list reads like the week ahead. */
function sections(list: Row[]) {
  const groups: [string, Row[]][] = [
    ["Seeing this week", list.filter((r) => r.thisWeek)],
    ["Later", list.filter((r) => r.nextVisit && !r.thisWeek)],
    ["No visit booked", list.filter((r) => !r.nextVisit)],
  ];
  return groups.filter(([, rows]) => rows.length > 0);
}

const bne = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", ...o }).format(new Date(iso));

/** The next visit as a small calendar leaf: the date is what a therapist scans for. */
function DateLeaf({ iso, now }: { iso: string | null; now: number }) {
  if (!iso) {
    return (
      <span className="flex h-16 w-15 flex-none flex-col items-center justify-center rounded-control border border-dashed border-border-strong text-caption text-ink-500">
        None
      </span>
    );
  }
  const soon = Date.parse(iso) - now < DAY;
  return (
    <span
      className={cn(
        "flex h-16 w-15 flex-none flex-col items-center justify-center rounded-control border",
        soon ? "border-accent bg-accent-tint" : "border-border bg-surface",
      )}
    >
      <span className={cn("text-label font-semibold", soon ? "text-accent" : "text-ink-500")}>
        {bne(iso, { weekday: "short" })}
      </span>
      <span className="type-display text-h2 leading-none text-ink-900">
        {bne(iso, { day: "numeric" })}
      </span>
      <span className="text-label text-ink-500">{bne(iso, { month: "short" })}</span>
    </span>
  );
}

/** The caseload as a table: grouped by when each patient is next seen. */
function PatientTable({ list, now }: { list: Row[]; now: number }) {
  return (
    <>
      <div className="md:hidden">
        {sections(list).map(([title, rows]) => (
          <section key={title} aria-label={title}>
            <h2 className="flex items-center justify-between border-y border-border bg-canvas px-4 py-2 text-small font-semibold text-ink-700">
              {title}
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-caption font-semibold text-ink-500">
                {rows.length}
              </span>
            </h2>
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <PatientCard key={r.id} r={r} now={now} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-sunken">
            <tr className="label-caps text-ink-500">
              <th className="px-5 py-3 font-semibold">Patient</th>
              <th className="px-3 py-3 font-semibold">Services</th>
              <th className="px-3 py-3 font-semibold">Next visit</th>
              <th className="px-3 py-3 font-semibold">Needs</th>
              <th className="w-24 px-5 py-3" aria-label="Actions" />
            </tr>
          </thead>
          {sections(list).map(([title, rows]) => (
            <tbody key={title}>
              <tr>
                <th
                  colSpan={5}
                  scope="colgroup"
                  className="border-y border-border bg-canvas px-5 py-2 text-left text-small font-semibold text-ink-700"
                >
                  <span className="flex items-center justify-between">
                    {title}
                    <span className="rounded-full bg-surface px-2.5 py-0.5 text-caption font-semibold text-ink-500">
                      {rows.length} patient{rows.length === 1 ? "" : "s"}
                    </span>
                  </span>
                </th>
              </tr>
              {rows.map((r) => (
                <PatientRow key={r.id} r={r} now={now} />
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </>
  );
}

/** The phone layout: one card per patient instead of a wide table row. */
function PatientCard({ r, now }: { r: Row; now: number }) {
  const href = `/therapist/patients/${r.id}`;
  return (
    <li>
      <Link
        href={href}
        className="flex gap-3 px-4 py-3.5 hover:bg-accent-tint/40 hover:no-underline"
      >
        <Avatar name={r.name} kind="patient" size={44} />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink-900">{r.name}</span>
            {r.safetyFlag && (
              <span className="inline-flex items-center gap-1 rounded-full bg-over-bg px-2 py-0.5 text-caption font-semibold text-over">
                <ShieldAlert className="size-3" aria-hidden="true" /> Precaution
              </span>
            )}
          </span>
          <span className="truncate text-caption text-ink-500">
            <span className="font-mono">{r.mrn}</span>
            {r.age ? ` · ${r.age}` : ""} · {r.suburb}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {r.episodes.map((e) => (
              <Tag key={e.needId} tone="available">
                {e.support}
              </Tag>
            ))}
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-semibold",
                r.nextVisit
                  ? "bg-accent-tint text-accent"
                  : "border border-dashed border-border-strong text-ink-500",
              )}
            >
              <CalendarDays className="size-3" aria-hidden="true" />
              {r.nextVisit ? `${nextLabel(r.nextVisit, now)}` : "No visit booked"}
            </span>
            {r.todo === 0 ? (
              <Tag tone="healthy">Up to date</Tag>
            ) : (
              <>
                {r.notes > 0 && (
                  <Tag tone="watch">
                    {r.notes} note{r.notes === 1 ? "" : "s"}
                  </Tag>
                )}
                {r.tasks > 0 && (
                  <Tag tone="over">
                    {r.tasks} overdue task{r.tasks === 1 ? "" : "s"}
                  </Tag>
                )}
                {r.assessments > 0 && (
                  <Tag tone="available">
                    {r.assessments} assessment{r.assessments === 1 ? "" : "s"}
                  </Tag>
                )}
              </>
            )}
          </span>
        </span>
        <ChevronRight className="mt-3 size-5 flex-none text-ink-500" aria-hidden="true" />
      </Link>
    </li>
  );
}

function PatientRow({ r, now }: { r: Row; now: number }) {
  const router = useRouter();
  const href = `/therapist/patients/${r.id}`;
  const soon = r.nextVisit ? Date.parse(r.nextVisit) - now < DAY : false;
  return (
    <tr
      tabIndex={0}
      aria-label={`Open ${r.name}`}
      onClick={() => router.push(href)}
      onKeyDown={(e) => {
        if (e.key === "Enter") router.push(href);
      }}
      className="group cursor-pointer border-b border-border transition-colors duration-(--duration-fast) last:border-0 hover:bg-accent-tint/40 focus-visible:bg-accent-tint/40 focus-visible:outline-none"
    >
      <td className="px-5 py-3.5">
        <span className="flex items-center gap-3">
          <Avatar name={r.name} kind="patient" size={42} />
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-semibold text-ink-900">
              <span className="truncate">{r.name}</span>
              {r.safetyFlag && (
                <span className="inline-flex items-center gap-1 rounded-full bg-over-bg px-2 py-0.5 text-caption font-semibold text-over">
                  <ShieldAlert className="size-3" aria-hidden="true" /> Precaution
                </span>
              )}
            </span>
            <span className="block truncate text-caption text-ink-500">
              <span className="font-mono">{r.mrn}</span>
              {r.age ? ` · ${r.age}` : ""} · {r.suburb}
            </span>
          </span>
        </span>
      </td>
      <td className="px-3 py-3.5">
        <span className="flex flex-wrap gap-1.5">
          {r.episodes.map((e) => (
            <Tag key={e.needId} tone="available">
              {e.support}
            </Tag>
          ))}
        </span>
      </td>
      <td className="px-3 py-3.5">
        {r.nextVisit ? (
          <span className="flex items-center gap-2.5">
            <DateLeaf iso={r.nextVisit} now={now} />
            <span className="flex flex-col">
              <span
                className={cn("text-small font-semibold", soon ? "text-accent" : "text-ink-900")}
              >
                {nextLabel(r.nextVisit, now)}
              </span>
              <span className="text-caption text-ink-500">{timeOfDay(r.nextVisit)}</span>
            </span>
          </span>
        ) : (
          <span className="inline-flex rounded-full border border-dashed border-border-strong px-2.5 py-0.5 text-caption text-ink-500">
            No visit booked
          </span>
        )}
      </td>
      <td className="px-3 py-3.5">
        <span className="flex flex-wrap gap-1.5">
          {r.todo === 0 ? (
            <Tag tone="healthy">Up to date</Tag>
          ) : (
            <>
              {r.notes > 0 && (
                <Tag tone="watch">
                  {r.notes} note{r.notes === 1 ? "" : "s"}
                </Tag>
              )}
              {r.tasks > 0 && (
                <Tag tone="over">
                  {r.tasks} overdue task{r.tasks === 1 ? "" : "s"}
                </Tag>
              )}
              {r.assessments > 0 && (
                <Tag tone="available">
                  {r.assessments} assessment{r.assessments === 1 ? "" : "s"}
                </Tag>
              )}
            </>
          )}
        </span>
      </td>
      <td className="px-5 py-3.5">
        <span className="flex items-center justify-end gap-1">
          {r.conversationId && (
            <ButtonLink
              href={`/messages?c=${r.conversationId}`}
              size="icon-sm"
              variant="ghost"
              aria-label={`Message ${r.name}`}
              onClick={(e) => e.stopPropagation()}
            >
              <MessageCircle className="size-4" aria-hidden="true" />
            </ButtonLink>
          )}
          <ChevronRight
            className="size-5 text-ink-500 transition-transform duration-(--duration-fast) group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </td>
    </tr>
  );
}
