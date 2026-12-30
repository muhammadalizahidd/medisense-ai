"use client";

import {
  Baby,
  Building2,
  CalendarDays,
  NotebookPen,
  ReceiptText,
  RefreshCw,
  Timer,
  UserX,
  House,
  Lock,
  type LucideIcon,
  School,
  Search,
  Trees,
  Video,
  X,
} from "lucide-react";
import { useState } from "react";
import { shortDiscipline, VisitRow } from "@/components/care/visit-row";
import { ButtonLink } from "@/components/ui/button";
import { programLook } from "@/components/ui/care-tags";
import { FilterChips } from "@/components/ui/filter-chips";
import { PageHeader } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { fits, MultiSelect } from "@/components/ui/multi-select";
import { SortTh, useSort } from "@/components/ui/sort";
import { Paged } from "@/components/ui/table-pager";
import { Tag } from "@/components/ui/tag";
import { useNow, useResource } from "@/lib/live/client";
import {
  attendanceStates,
  attendanceTone,
  recordTone,
  sessionModes,
  type SessionRow,
} from "@/lib/live/sessions";
import { programChoices, type Program } from "@/lib/live/program";
import { shortDate, timeOfDay } from "@/lib/live/time";
import { cn } from "@/lib/cn";
import { ErrorNote, LiveBadge, Skeleton } from "./bits";
import { td, th } from "./funding-bits";
import { KpiBand, tableBox, tableHead, when } from "./ops-bits";

const DAY = 86_400_000;

/** Each visit setting's icon, for the Mode tag. */
const MODE_ICON: Record<string, LucideIcon> = {
  Home: House,
  School,
  Daycare: Baby,
  "Day Program": Building2,
  Community: Trees,
  Telehealth: Video,
};

/** Where a visit happens, as an outline tag with its icon. */
export function ModeTag({ mode }: { mode: string }) {
  const Icon = MODE_ICON[mode];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-tag border border-border-strong px-2 py-0.5 text-caption font-medium whitespace-nowrap text-ink-700">
      {Icon && <Icon className="size-3.5 text-accent" aria-hidden="true" />}
      {mode}
    </span>
  );
}

type Range = "today" | "week" | "past" | "upcoming" | "all";

/** Module 14 screen: My Sessions (therapist) and Sessions (care team). */
export function SessionList({
  base,
  embedded = false,
}: {
  base: "/therapist/sessions" | "/care/sessions";
  /** Inside Sessions and notes, which brings its own title. */
  embedded?: boolean;
}) {
  const { data, error, loading, reload } = useResource<{ rows: SessionRow[] }>(
    "/api/care/sessions",
    (e) => e.type === "care",
  );
  const clock = useNow();
  const [range, setRange] = useState<Range>("all");
  const [att, setAtt] = useState<string[]>([]);
  const [mode, setMode] = useState<string[]>([]);
  const [service, setService] = useState<string[]>([]);
  const [program, setProgram] = useState<Program | "all">("all");
  const sort = useSort();
  const [q, setQ] = useState("");
  const mine = base === "/therapist/sessions";
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  // Date figures wait for the browser clock, so the first render matches the server's.
  if (loading || !data || clock === null) return <Skeleton className="h-[760px]" />;
  const now = clock;
  const all = data.rows;
  const t = new Date(now);
  const dayStart = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
  const inRange = (r: SessionRow) => {
    const s = new Date(r.start).getTime();
    if (range === "today") return s >= dayStart && s < dayStart + DAY;
    if (range === "week") return s >= dayStart - 3 * DAY && s < dayStart + 4 * DAY;
    if (range === "past") return s < now;
    if (range === "upcoming") return s >= now;
    return true;
  };
  const services = [...new Set(all.map((r) => r.discipline))].sort();
  const query = q.trim().toLowerCase();
  const base0 = all.filter(inRange).filter((r) => fits(att, r.attendance) && fits(mode, r.mode));
  const nearest = base0
    .filter((r) => fits(service, r.discipline))
    .filter((r) => program === "all" || r.group === program)
    .filter(
      (r) =>
        !query ||
        `${r.ref} ${r.apt} ${r.participant} ${r.participantId} ${r.therapist}`
          .toLowerCase()
          .includes(query),
    )
    .sort((a, b) => {
      // Live work first, then the nearest sessions.
      const live = (r: SessionRow) => (r.attendance === "In Progress" ? 0 : 1);
      return (
        live(a) - live(b) ||
        Math.abs(new Date(a.start).getTime() - now) - Math.abs(new Date(b.start).getTime() - now)
      );
    });
  const rows = sort.apply(nearest, {
    patient: (r) => r.participant,
    when: (r) => r.start,
    mode: (r) => r.mode,
    note: (r) => r.record,
    attendance: (r) => r.attendance,
  });
  const happened = (r: SessionRow) =>
    ["Completed", "Partially Completed", "Safety Stop"].includes(r.attendance);
  const today = all.filter((r) => {
    const s = new Date(r.start).getTime();
    return s >= dayStart && s < dayStart + DAY;
  });
  return (
    <>
      {!embedded && (
        <PageHeader
          eyebrow="Live care"
          title={mine ? "My sessions" : "Sessions"}
          description="Prepare, conduct, document and hand over every visit"
          actions={<LiveBadge />}
        />
      )}
      {mine && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-small font-semibold text-ink-500">Program</span>
          <FilterChips<Program | "all">
            label="Program"
            value={program}
            onChange={setProgram}
            options={[
              { id: "all", label: "All" },
              ...programChoices(all.map((r) => r.group)).map((p) => ({
                id: p,
                label: p,
                icon: programLook[p].icon,
                iconClass: programLook[p].icons,
              })),
            ]}
          />
        </div>
      )}
      <KpiBand
        variant={mine ? "kpi" : "band"}
        label="Session figures"
        items={[
          {
            label: "Today",
            value: today.length,
            sub: "sessions booked today",
            icon: CalendarDays,
            onClick: () => setRange("today"),
          },
          {
            label: "In progress",
            value: all.filter((r) => r.attendance === "In Progress").length,
            sub: "checked in, not yet ended",
            icon: Timer,
            kpiTone: "available",
            onClick: () => {
              setRange("all");
              setAtt(["In Progress"]);
            },
          },
          {
            label: "Notes to sign",
            value: all.filter((r) => happened(r) && !["Signed", "Amended"].includes(r.record))
              .length,
            sub: "documentation outstanding",
            icon: NotebookPen,
            tone: "watch",
            onClick: () => {
              setRange("past");
              setAtt(["Completed"]);
            },
          },
          {
            label: "Did not attend",
            value: all.filter((r) => r.attendance === "No Show").length,
            sub: "no note needed",
            icon: UserX,
            tone: all.some((r) => r.attendance === "No Show") ? "over" : undefined,
            onClick: () => {
              setRange("all");
              setAtt(["No Show"]);
            },
          },
          {
            label: "Unverified",
            value: all.filter((r) => happened(r) && r.verification === "Unverified").length,
            sub: "delivered, awaiting finance",
            icon: ReceiptText,
            kpiTone: "watch",
          },
          {
            label: "Sync issues",
            value: all.filter((r) => r.sync !== "Synced").length,
            sub: "unsynced drafts or conflicts",
            icon: RefreshCw,
            kpiTone: "healthy",
            tone: all.some((r) => r.sync === "Conflict") ? "over" : undefined,
          },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface p-3">
        <Segmented<Range>
          label="Date range"
          value={range}
          onChange={setRange}
          options={[
            { id: "all", label: "All" },
            { id: "today", label: "Today" },
            { id: "week", label: "This week" },
            { id: "past", label: "Past" },
            { id: "upcoming", label: "Upcoming" },
          ]}
        />
        <div className="w-48">
          <MultiSelect aria-label="Attendance" className="h-9" value={att} onChange={setAtt}>
            <option value="">Any attendance</option>
            {attendanceStates.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </MultiSelect>
        </div>
        <div className="w-48">
          <MultiSelect aria-label="Mode" className="h-9" value={mode} onChange={setMode}>
            <option value="">Any mode</option>
            {sessionModes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </MultiSelect>
        </div>
        <div className="w-52">
          <MultiSelect
            aria-label="Therapy type"
            className="h-9"
            value={service}
            onChange={setService}
          >
            <option value="">Any therapy type</option>
            {services.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </MultiSelect>
        </div>
        <label className="flex h-9 min-w-56 flex-1 items-center gap-2 rounded-control border border-border-strong bg-surface px-3 focus-within:shadow-focus">
          <Search className="size-4 text-ink-500" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search sessions"
            placeholder="Session, appointment, patient or MRN"
            className="min-w-0 flex-1 bg-transparent text-small outline-none placeholder:text-ink-500"
          />
          {q && (
            <button
              type="button"
              aria-label="Clear"
              onClick={() => setQ("")}
              className="cursor-pointer text-ink-500"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </label>
      </div>
      <Paged
        key={`${range}|${att}|${mode}|${service}|${program}|${query}|${sort.key}`}
        rows={rows}
        noun="sessions"
      >
        {(page) =>
          mine ? (
            <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-5">
              {page.map((r) => (
                <VisitRow
                  key={r.id}
                  time={timeOfDay(r.start)}
                  length={shortDate(r.start)}
                  purpose={r.purpose || "Session"}
                  meta={
                    r.series
                      ? `${r.series.index} of ${r.series.total} · ${shortDiscipline(r.discipline)}`
                      : shortDiscipline(r.discipline)
                  }
                  name={r.participant}
                  program={r.group}
                  readiness={{
                    label: r.attendance,
                    tone: attendanceTone[r.attendance],
                  }}
                  line={[r.place, `Note: ${r.record}`, r.sync !== "Synced" && r.sync]
                    .filter(Boolean)
                    .join(" · ")}
                  mode={r.mode}
                  action={
                    <ButtonLink size="sm" variant="primary" href={`${base}/${r.id}`}>
                      {r.attendance === "In Progress" ? "Resume" : "Open"}
                    </ButtonLink>
                  }
                />
              ))}
              {!page.length && (
                <p className="rounded-control border border-dashed border-border-strong px-4 py-8 text-center text-small text-ink-500">
                  No sessions match these filters.
                </p>
              )}
            </div>
          ) : (
            <div className={tableBox}>
              <table className="w-full text-left text-small">
                <thead className={tableHead}>
                  <tr>
                    <SortTh sort={sort} id="patient" className={th}>
                      Patient
                    </SortTh>
                    <SortTh sort={sort} id="when" className={th}>
                      When
                    </SortTh>
                    <SortTh sort={sort} id="mode" className={th}>
                      Mode
                    </SortTh>
                    <SortTh sort={sort} id="note" className={th}>
                      Note
                    </SortTh>
                    <th className={th}>Next step</th>
                    <SortTh sort={sort} id="attendance" className={th}>
                      Attendance
                    </SortTh>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {page.map((r) => (
                    <tr key={r.id} className="hover:bg-canvas">
                      <td className={td}>
                        <a
                          href={`${base}/${r.id}`}
                          className="flex items-center gap-1.5 font-semibold text-ink-900 hover:text-accent hover:no-underline"
                        >
                          {r.participant}
                          {r.restricted && (
                            <Lock
                              className="size-3 text-ink-500"
                              aria-label="Restricted discipline"
                            />
                          )}
                        </a>
                        <span className="font-mono text-caption text-ink-500">
                          {r.participantId}
                        </span>
                      </td>
                      <td className={cn(td, "whitespace-nowrap")}>
                        <span className="block text-ink-900">{when(r.start)}</span>
                        <span className="text-caption text-ink-500">
                          {r.discipline}
                          {base === "/care/sessions" ? ` · ${r.therapist}` : ""}
                        </span>
                      </td>
                      <td className={cn(td, "whitespace-nowrap")}>
                        <ModeTag mode={r.mode} />
                      </td>
                      <td className={td}>
                        <Tag tone={recordTone[r.record]}>{r.record}</Tag>
                        {r.sync !== "Synced" && (
                          <span className="mt-1 block text-caption text-over">{r.sync}</span>
                        )}
                      </td>
                      <td className={td}>
                        <Tag tone="outline">{r.next}</Tag>
                      </td>
                      <td className={td}>
                        <Tag tone={attendanceTone[r.attendance]}>{r.attendance}</Tag>
                      </td>
                    </tr>
                  ))}
                  {!page.length && (
                    <tr>
                      <td colSpan={6} className="px-5 py-12 text-center text-small text-ink-500">
                        No sessions match these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )
        }
      </Paged>
    </>
  );
}
