"use client";

import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Hand,
  House,
  ListChecks,
  MessageSquare,
  NotebookPen,
  Target,
  Video,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { UnwellButton } from "@/features/admin-flow/people/unwell-button";
import { shortDiscipline, VisitRow } from "@/components/care/visit-row";
import { Button, ButtonLink } from "@/components/ui/button";
import { programLook, settingOf, visitKindOf } from "@/components/ui/care-tags";
import { FilterChips, type ChipOption } from "@/components/ui/filter-chips";
import { KpiRow, TintCard } from "@/components/ui/kpi-card";
import { Select } from "@/components/ui/select";
import { api, useNow, useResource } from "@/lib/live/client";
import { isPracticeId } from "@/lib/admin-flow/live-visits";
import type { TaskRow } from "@/lib/live/coord";
import { programChoices, type Program } from "@/lib/live/program";
import { greetingAt, timeOfDay } from "@/lib/live/time";
import type { AppointmentDto, ConversationDto, TherapistHomeDto } from "@/lib/live/types";
import { readinessOf } from "@/lib/live/visit-readiness";
import type { WorkspaceDto, WsVisit } from "@/lib/live/workspace";
import type { DocRow } from "@/lib/live/docs";
import {
  docsToFinish,
  myFollowUps,
  myOverdueTasks,
  notesToFinish,
} from "@/lib/live/workspace-counts";
import { ErrorNote, LiveBadge, Skeleton } from "./bits";
import { NoteSheet } from "./care-sheets";
import {
  dayKey,
  dayOfMonth,
  fullDay,
  minutesBetween,
  shortDay,
  weekLabel,
  weekOf,
} from "./today/dates";
import { filtersFrom, matches, matchesVisit, stillOn, type TodayFilters } from "./today/filters";
import {
  NotesByType,
  OtherWork,
  Suggestions,
  type Suggestion,
  type WorkItem,
} from "./today/right-rail";
import { TodoModal, todosFrom } from "./today/todos";
import { UpNext } from "./today/up-next";
import { VisitDrawer } from "./visit-drawer";

type Kind = "all" | "assessment" | "session" | "review" | "telehealth" | "home";

const kinds: { id: Kind; label: string; icon?: typeof House; iconClass?: string }[] = [
  { id: "all", label: "All visits" },
  {
    id: "assessment",
    label: "Assessments",
    icon: ClipboardList,
    iconClass: "text-visit-assessment",
  },
  { id: "session", label: "Sessions", icon: CalendarCheck, iconClass: "text-visit-session" },
  { id: "review", label: "Reviews", icon: Target, iconClass: "text-visit-review" },
  { id: "telehealth", label: "Telehealth", icon: Video },
  { id: "home", label: "Home", icon: House },
];

const ofKind = (kind: Kind, v: WsVisit) =>
  kind === "all" ||
  (kind === "telehealth" && v.mode === "Telehealth") ||
  (kind === "home" && v.mode === "Home") ||
  visitKindOf(v.purpose) === kind;

const shortProgram: Record<Program, string> = {
  "Early Childhood": "EC",
  NDIS: "NDIS",
  "Workers Comp": "WC",
  "Aged Care": "Aged",
  Private: "Private",
  DVA: "DVA",
  Other: "Other",
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The therapist's start of day: what is next, this week's visits and what still needs writing. */
export function TodayPage() {
  const live = (e: { type: string }) => e.type === "care" || e.type === "notification";
  const { data, error, loading, reload } = useResource<WorkspaceDto>("/api/care/workspace", live);
  const home = useResource<TherapistHomeDto>("/api/care/therapist", live);
  const docs = useResource<{ rows: DocRow[] }>("/api/care/documentation", live);
  const followUps = useResource<{ rows: TaskRow[] }>("/api/care/coordination", live);
  const chats = useResource<{ conversations: ConversationDto[] }>(
    "/api/conversations",
    (e) => e.type === "message" || e.type === "read" || e.type === "care",
  );
  const clock = useNow();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("all");
  const [open, setOpen] = useState<WsVisit | null>(null);
  const [note, setNote] = useState<{ visit: AppointmentDto; rough?: string } | null>(null);
  const [allTodos, setAllTodos] = useState(false);
  const [allToBook, setAllToBook] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data) return <TodaySkeleton />;

  const now = clock ?? Date.parse(data.now);
  const filters = filtersFrom(new URLSearchParams(params.toString()));
  const change = (next: Partial<TodayFilters>) => {
    const query = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value === "all") query.delete(key);
      else query.set(key, value);
    }
    router.replace(`${pathname}${query.size ? `?${query}` : ""}`, { scroll: false });
  };

  const week = weekOf(data.today);
  const inWeek = data.visits
    .filter((v) => stillOn(v) && dayKey(v.start) >= week.from && dayKey(v.start) <= week.to)
    .sort((a, b) => a.start.localeCompare(b.start));
  const visits = inWeek.filter((v) => matchesVisit(data, filters, v));
  const next =
    data.visits
      .filter(
        (v) =>
          v.status === "booked" &&
          new Date(v.end).getTime() > now &&
          matchesVisit(data, filters, v),
      )
      .sort((a, b) => a.start.localeCompare(b.start))[0] ?? null;
  const listed = visits.filter((v) => ofKind(kind, v));
  const ahead = visits.filter((v) => v.status === "booked" && new Date(v.end).getTime() > now);
  const assessments = visits.filter((v) => visitKindOf(v.purpose) === "assessment");
  const sessions = visits.filter((v) => visitKindOf(v.purpose) === "session");
  const tele = visits.filter((v) => v.mode === "Telehealth");
  const nextLine = (list: WsVisit[], none: string, series = false, link = false) => {
    const pick = list.find((v) => ahead.includes(v));
    if (!pick) return list.length ? "None still to come this week" : none;
    const count = series && pick.series ? ` · ${pick.series.index} of ${pick.series.total}` : "";
    const sent =
      link && data.telehealth.find((t) => t.visitId === pick.id)?.link === "Sent"
        ? " · link sent"
        : "";
    return `Next: ${shortDay(pick.start)} ${timeOfDay(pick.start)} · ${pick.clientName.split(" ")[0]}${count}${sent}`;
  };
  const toBook = data.toBook.filter(
    (r) => matches(data, filters, r) && (kind === "all" || kind === "review"),
  );
  const todayCount = data.visits.filter((v) => stillOn(v) && dayKey(v.start) === data.today).length;

  const allNotes = docsToFinish(docs.data?.rows ?? []);
  const notes = allNotes
    .filter((n) => matches(data, filters, n))
    .sort((a, b) => a.encounterAt.localeCompare(b.encounterAt));
  const late = notes.filter((n) => n.lateDays > 0);
  const oldest = notes[0]?.lateDays ?? 0;
  const toRecord = (home.data?.toRecord ?? []).filter((v) => matches(data, filters, v));
  const tasks = myFollowUps(followUps.data?.rows ?? [])
    .filter((r) => matches(data, filters, { clientId: r.clientId }))
    .sort((a, b) => (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9"));
  const overdueIds = new Set(myOverdueTasks(followUps.data?.rows ?? []).map((f) => f.id));
  const overdueCount = tasks.filter((r) => overdueIds.has(r.id)).length;
  const unreadChats = (chats.data?.conversations ?? []).filter(
    (c) => c.unread > 0 && matches(data, filters, { clientId: c.clientId }),
  );
  const unread = unreadChats.length;
  const split = new Map<Program, number>();
  for (const v of visits) split.set(v.program, (split.get(v.program) ?? 0) + 1);

  const requests = home.data?.requests.length ?? 0;
  const todos = todosFrom(data, requests, now, allNotes);
  const caseload = new Set(data.clients.map((c) => c.id));
  const patients = data.clients.filter((c) => matches(data, filters, { clientId: c.id }));
  const mine = new Map<Program, number>();
  for (const c of patients) {
    const program = data.programs[c.id] ?? "Other";
    mine.set(program, (mine.get(program) ?? 0) + 1);
  }

  const work: WorkItem[] = [
    ...(requests
      ? [
          {
            key: "requests",
            title: plural(requests, "new patient request"),
            meta: "Accept or decline so nobody is left waiting",
            due: "",
            tag: "New",
            tone: "available" as const,
            kind: "request" as const,
            href: "/therapist/patients",
          },
        ]
      : []),
    ...data.reports
      .filter((r) => matches(data, filters, { clientId: clientIdFor(data, r.clientName) }))
      .map((r) => ({
        key: `r-${r.id}`,
        title: `${r.kind} · ${r.clientName}`,
        meta: `Due ${shortDay(r.due)}`,
        due: r.due,
        tag: Date.parse(r.due) < now ? "Overdue" : "Report",
        tone: Date.parse(r.due) < now ? ("over" as const) : ("neutral" as const),
        kind: "report" as const,
        href: r.href,
      })),
    ...tasks
      .filter((r) => r.dueAt !== null)
      .map((r) => {
        const meeting = /meeting|conference/i.test(`${r.title} ${r.category}`);
        return {
          key: `f-${r.id}`,
          title: r.participant ? `${r.title} · ${r.participant}` : r.title,
          meta: `Due ${shortDay(r.dueAt ?? data.now)}`,
          due: r.dueAt ?? "",
          tag: meeting ? "Meeting" : overdueIds.has(r.id) ? "Overdue" : "Task",
          tone: meeting
            ? ("neutral" as const)
            : overdueIds.has(r.id)
              ? ("over" as const)
              : ("watch" as const),
          kind: meeting ? ("meeting" as const) : ("task" as const),
          href: `/therapist/coordination/${r.id}`,
        };
      }),
  ]
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 3);

  async function prepare(visit: WsVisit) {
    setBusy(`prepare-${visit.id}`);
    setFailed(null);
    try {
      await api(`/api/visits/${visit.id}/ai-briefing`, { method: "POST" });
      setOpen(visit);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "AI isn't available.");
    } finally {
      setBusy(null);
    }
  }

  // Only drafts AI can really make: a late note with session text to work from, and a brief.
  const suggestions: Suggestion[] = [
    // The draft works from the visit's own record, so it starts from the visit list.
    ...notesToFinish(data)
      .filter((n) => n.ageHours > 48 && matches(data, filters, n))
      .flatMap((n) => {
        const visit = n.visit;
        const rough = visit ? sessionText(visit) : "";
        if (!visit || rough.length < 15) return [];
        return [
          {
            key: `note-${n.visitId}`,
            title: `Draft ${n.clientName}'s note`,
            detail: `From what you recorded on ${shortDay(n.visitAt)} · you check before signing`,
            run: () => setNote({ visit, rough }),
          },
        ];
      })
      .slice(0, 2),
    ...data.visits
      .filter(
        (v) =>
          v.status === "booked" &&
          // A brief needs the patient's record, which a Calendar-only visit doesn't have yet.
          !isPracticeId(v.id) &&
          new Date(v.start).getTime() > now &&
          visitKindOf(v.purpose) === "assessment" &&
          matchesVisit(data, filters, v),
      )
      .slice(0, 1)
      .map((v) => ({
        key: `prepare-${v.id}`,
        title: `Prepare ${v.clientName}'s assessment`,
        detail: `Brief from the referral for ${shortDay(v.start)}`,
        run: () => prepare(v),
      })),
  ];

  const chips: ChipOption<Program | "all">[] = [
    { id: "all", label: "All" },
    ...programChoices(Object.values(data.programs)).map((p) => ({
      id: p,
      label: p,
      icon: programLook[p].icon,
      iconClass: programLook[p].icons,
    })),
  ];
  const therapies = [...new Set(data.visits.map((v) => v.discipline))];
  const settings = [...new Set(data.visits.map((v) => settingOf(v.mode)))];
  const days = [...new Set(listed.map((v) => dayKey(v.start)))];

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-title font-bold text-ink-900">
            {greetingAt(now)}, {data.therapist.name.split(" ")[0]}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-small text-ink-500">
            {fullDay(data.now)} · {todayCount ? plural(todayCount, "visit") : "no visits"} today
            <LiveBadge />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <UnwellButton />
          <ButtonLink href="/therapist/schedule">
            <CalendarDays className="size-4" aria-hidden="true" /> My schedule
          </ButtonLink>
          <ButtonLink variant="primary" href="/therapist/documentation">
            <NotebookPen className="size-4" aria-hidden="true" /> Finish notes ({allNotes.length})
          </ButtonLink>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-small font-semibold text-ink-500">Program</span>
          <FilterChips
            label="Program"
            options={chips}
            value={filters.program}
            onChange={(program) => change({ program })}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Select
            chip
            aria-label="Therapy"
            prefix="Therapy"
            lead={<Hand className="size-3.5" aria-hidden="true" />}
            value={filters.therapy}
            onChange={(e) => change({ therapy: e.target.value })}
          >
            <option value="all">All</option>
            {therapies.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
          <Select
            chip
            aria-label="Setting"
            prefix="Setting"
            lead={<House className="size-3.5" aria-hidden="true" />}
            value={filters.setting}
            onChange={(e) => change({ setting: e.target.value })}
          >
            <option value="all">All</option>
            {settings.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </div>
      </div>

      <KpiRow>
        <TintCard
          tone="assessment"
          icon={ClipboardList}
          title="Assessments"
          value={assessments.length}
          caption={`this week · ${assessments.filter((v) => v.status !== "completed").length} to finish`}
          next={nextLine(assessments, "No assessments booked")}
          action="Open assessments"
          href="/therapist/assessments"
        />
        <TintCard
          tone="session"
          icon={CalendarCheck}
          title="Sessions"
          value={sessions.length}
          caption={`this week · ${toRecord.length} to close off`}
          next={nextLine(sessions, "No sessions booked", true)}
          action="Open sessions"
          href="/therapist/schedule?range=past"
        />
        <TintCard
          tone="telehealth"
          icon={Video}
          title="Telehealth"
          value={tele.length}
          caption="this week"
          next={nextLine(tele, "No video visits booked", false, true)}
          action="Open telehealth"
          href="/therapist/schedule/telehealth"
        />
        <TintCard
          tone="message"
          icon={MessageSquare}
          title="Messages"
          value={unread}
          caption={unread === 1 ? "unread conversation" : "unread conversations"}
          next={
            unreadChats[0]
              ? `${unreadChats[0].title.split(" ")[0]}: “${(unreadChats[0].lastMessage ?? "").slice(0, 38)}…”`
              : "All read"
          }
          action="Reply"
          href="/messages"
        />
        <TintCard
          tone="note"
          icon={NotebookPen}
          title="Notes"
          value={notes.length}
          caption={
            notes.length === 0
              ? "all signed"
              : `to finish · ${late.length === notes.length ? "all late" : `${late.length} late`}`
          }
          next={
            notes.length
              ? `Oldest: ${notes[0]?.participant ?? ""}${oldest ? ` · ${oldest} day${oldest === 1 ? "" : "s"} late` : ""}`
              : "Nothing waiting"
          }
          action="Finish notes"
          href="/therapist/documentation"
        />
        <TintCard
          tone="followup"
          icon={ListChecks}
          title="Tasks"
          value={tasks.length}
          caption={`open · ${overdueCount} overdue`}
          next={
            tasks[0]
              ? `${tasks[0].title}${tasks[0].dueAt ? ` · due ${dayOfMonth(tasks[0].dueAt)}` : ""}`
              : "Nothing open"
          }
          action="Open tasks"
          href="/therapist/coordination"
        />
      </KpiRow>

      {failed && (
        <p role="alert" className="rounded-control bg-over-bg px-4 py-2 text-small text-over">
          {failed}
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,665fr)_minmax(0,300fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {/* Keyed so one patient's brief never shows under the next one's name while it loads. */}
          <UpNext key={next?.id ?? "none"} visit={next} data={data} now={now} onOpen={setOpen} />

          <FilterChips<Kind>
            label="Visit type"
            options={kinds.map((k) => ({
              ...k,
              count: visits.filter((v) => ofKind(k.id, v)).length,
            }))}
            value={kind}
            onChange={setKind}
          />

          <section
            aria-label="This week"
            className="rounded-card border border-border bg-surface p-5"
          >
            <header className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-card font-bold text-ink-900">
                {week.nextWeek ? "Next week" : "This week"}
                <span className="ml-2 text-small font-normal text-ink-500">
                  {weekLabel(week.from)}
                </span>
              </h2>
              <Link href="/therapist/schedule" className="text-small font-semibold text-accent">
                Open schedule <ArrowRight className="inline size-4" aria-hidden="true" />
              </Link>
            </header>
            {days.length === 0 && toBook.length === 0 && (
              <p className="mt-4 rounded-control border border-dashed border-border-strong px-4 py-6 text-center text-small text-ink-500">
                {inWeek.length ? "No visits match these filters." : "No visits booked this week."}
              </p>
            )}
            {days.map((day) => (
              <div key={day} className="mt-4">
                <h3 className="mb-2 text-caption font-bold tracking-[0.05em] text-ink-500 uppercase">
                  {shortDay(day)}
                  {day === data.today && " · today"}
                </h3>
                <div className="flex flex-col gap-2">
                  {listed
                    .filter((v) => dayKey(v.start) === day)
                    .map((v) => (
                      <Row key={v.id} v={v} now={now} onOpen={setOpen} />
                    ))}
                </div>
              </div>
            ))}
            {toBook.length > 0 && (
              <div className="mt-4">
                <h3 className="mb-2 text-caption font-bold tracking-[0.05em] text-ink-500 uppercase">
                  To book
                </h3>
                <div className="flex flex-col gap-2">
                  {toBook.slice(0, allToBook ? undefined : 3).map((r) => (
                    <VisitRow
                      key={r.planId}
                      time="—"
                      length="to book"
                      purpose="Review"
                      meta={`${r.overdue ? "Overdue since" : "Due"} ${dayOfMonth(r.due)}`}
                      name={r.clientName}
                      program={data.programs[r.clientId] ?? null}
                      readiness={{ label: "Not booked", tone: "over" }}
                      line="No review visit booked"
                      action={
                        <ButtonLink
                          size="sm"
                          variant="primary"
                          href={`/therapist/patients/${r.clientId}`}
                        >
                          Book
                        </ButtonLink>
                      }
                    />
                  ))}
                </div>
                {toBook.length > 3 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-2"
                    aria-expanded={allToBook}
                    onClick={() => setAllToBook(!allToBook)}
                  >
                    {allToBook ? "Show fewer" : `Show all ${toBook.length} to book`}
                  </Button>
                )}
              </div>
            )}
          </section>

          <section
            aria-label="My patients"
            className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-border bg-surface px-5 py-4"
          >
            <Figure
              value={patients.length}
              label={["My patients", ...[...mine].map(([p, n]) => `${shortProgram[p]} ${n}`)].join(
                " · ",
              )}
            />
            <Figure
              value={new Set(visits.map((v) => v.clientId).filter((id) => caseload.has(id))).size}
              label={week.nextWeek ? "Seeing next week" : "Seeing this week"}
            />
            <Figure
              value={data.noVisit.filter((id) => matches(data, filters, { clientId: id })).length}
              label="Active plan, no visit booked"
              tone="text-watch"
            />
            <Figure
              value={patients.filter((c) => c.safetyFlag).length}
              label="Precaution to read"
              tone="text-over"
            />
            <ButtonLink href="/therapist/patients" className="ml-auto">
              Open patients <ArrowRight className="size-4" aria-hidden="true" />
            </ButtonLink>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <NotesByType notes={notes} />
          <OtherWork items={work} total={todos.length} onSeeAll={() => setAllTodos(true)} />
          <Suggestions items={suggestions} busy={busy} />
        </div>
      </div>

      {allTodos && (
        <TodoModal
          todos={todos}
          onClose={() => setAllTodos(false)}
          onNote={(visit) => {
            setAllTodos(false);
            setNote({ visit });
          }}
        />
      )}
      {open && (
        <VisitDrawer
          key={open.id}
          visitId={open.id}
          onClose={() => setOpen(null)}
          onChanged={reload}
        />
      )}
      {note && (
        <NoteSheet
          visit={note.visit}
          initialRough={note.rough}
          autoDraft={note.rough !== undefined}
          onClose={() => setNote(null)}
          onSaved={reload}
        />
      )}
    </div>
  );
}

const clientIdFor = (data: WorkspaceDto, name: string) =>
  data.clients.find((c) => c.name === name)?.id ?? null;

/** What the session itself recorded, for the note draft to work from. */
const sessionText = (v: AppointmentDto) =>
  [v.session?.interventions, v.session?.response, v.session?.incidents, v.session?.followUp]
    .filter(Boolean)
    .join("\n")
    .trim();

function Row({ v, now, onOpen }: { v: WsVisit; now: number; onOpen: (v: WsVisit) => void }) {
  const readiness = readinessOf(v);
  const starts = new Date(v.start).getTime();
  const href = `/therapist/sessions/${v.id}`;
  const line = v.changeRequest
    ? v.changeRequest
    : v.readiness === "Address Unconfirmed"
      ? "Address needs checking"
      : [
          v.mode === "Telehealth" ? "Video consultation" : v.suburb || v.location,
          v.precaution && v.precaution.split(/[.;]/)[0]?.slice(0, 40),
        ]
          .filter(Boolean)
          .join(" · ");
  const action =
    readiness?.tone === "over" && v.changeRequest ? (
      <Button size="sm" variant="primary" onClick={() => onOpen(v)}>
        Review
      </Button>
    ) : v.checkIn && !v.checkOut && v.status === "booked" ? (
      <ButtonLink size="sm" variant="primary" href={href}>
        Resume
      </ButtonLink>
    ) : v.status === "booked" && now >= starts - 30 * 60_000 && now <= Date.parse(v.end) ? (
      <ButtonLink size="sm" variant="primary" href={href}>
        Start visit
      </ButtonLink>
    ) : v.status === "booked" ? (
      <Button size="sm" variant="primary" onClick={() => onOpen(v)}>
        Prepare
      </Button>
    ) : (
      <Button size="sm" onClick={() => onOpen(v)}>
        Open
      </Button>
    );
  return (
    <VisitRow
      time={timeOfDay(v.start)}
      length={`${minutesBetween(v.start, v.end)} min`}
      purpose={v.purpose}
      meta={
        v.series
          ? `${v.series.index} of ${v.series.total} · ${shortDiscipline(v.discipline)}`
          : shortDiscipline(v.discipline)
      }
      name={v.clientName}
      program={v.program}
      readiness={readiness}
      line={line}
      mode={v.mode}
      action={action}
      onOpen={() => onOpen(v)}
    />
  );
}

function Figure({
  value,
  label,
  tone = "text-ink-900",
}: {
  value: number;
  label: string;
  tone?: string;
}) {
  return (
    <p className="max-w-44 min-w-28 flex-1">
      <span className={`block text-card font-bold tabular-nums ${tone}`}>{value}</span>
      <span className="block text-small text-ink-500">{label}</span>
    </p>
  );
}

function TodaySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-16 w-80" />
      <Skeleton className="h-8" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-36" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,665fr)_minmax(0,300fr)]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-64" />
          <Skeleton className="h-96" />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      </div>
    </div>
  );
}
