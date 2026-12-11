"use client";

import { useAiEnabled } from "@/components/ai/ai-switch";
import {
  BellRing,
  CalendarClock,
  ChevronLeft,
  ClipboardList,
  ChevronRight,
  Clock,
  Copy,
  History,
  Link2,
  MapPin,
  MonitorPlay,
  Send,
  ShieldAlert,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { Select } from "@/components/ui/select";
import { Dialog } from "@/components/ui/dialog";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cancelReasons } from "@/lib/live/catalogue";
import { api, preload, useNow, useResource } from "@/lib/live/client";
import {
  assignmentModes,
  boardUrl,
  bookingStatuses,
  TIMEZONE_LABEL,
  type AssignmentMode,
  type BookingStatus,
  type ScheduleBoardDto,
  type ScheduleEventDto,
} from "@/lib/live/scheduling";
import { relativeTime } from "@/lib/live/time";
import { cn } from "@/lib/cn";
import { BookingWizard } from "./booking-wizard";
import { BookVisitPanel } from "./quick-book";
import { VisitBooking } from "./intake/visit-booking";
import { ExceptionsPanel, RemindersPanel, ResourcesPanel } from "./schedule-panels";
import { therapyIcon } from "./therapy-cards";
import { ErrorNote, Skeleton } from "./bits";
import {
  ClearFilters,
  ClinicianWeek,
  DAY,
  DayTimeline,
  DuePanel,
  FilterPill,
  InkSegmented,
  KpiCards,
  Legend,
  MonthBoard,
  OneClinicianBar,
  QueuePanel,
  TeamWeek,
  clinicianWeekKpis,
  dayKpis,
  dayStart,
  exceptionsOf,
  fmt,
  keyOf,
  kindOf,
  listed,
  monthKpis,
  patientsDue,
  periodOf,
  planWeek,
  settingOf,
  settings,
  time,
  weekKpis,
  weekdayOf,
  within,
  type View,
} from "./schedule-calendar";
import { TextArea, Tick } from "./form-bits";

/** Scheduling is four pages in the menu; each shows one of these. */
export type ScheduleSection = "calendar" | "resources" | "reminders" | "exceptions";

const SECTION_TITLE: Record<ScheduleSection, string> = {
  calendar: "Scheduling calendar",
  resources: "Resources and leave",
  reminders: "Reminders",
  exceptions: "Exceptions and audit",
};

const statusTone: Record<
  BookingStatus,
  "watch" | "monitor" | "live" | "healthy" | "over" | "neutral"
> = {
  Held: "watch",
  Confirmed: "monitor",
  "In Progress": "live",
  Completed: "healthy",
  "Unable to Complete": "over",
  Cancelled: "neutral",
  "No-show": "over",
  Rescheduled: "neutral",
};

/* ------------------------------------------------------------------ board */

export function ScheduleBoard({ section = "calendar" }: { section?: ScheduleSection }) {
  const ai = useAiEnabled();
  const [view, setView] = useState<View>("day");
  const [anchor, setAnchor] = useState(() => dayStart(Date.now()));
  const [clinician, setClinician] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [visitType, setVisitType] = useState("");
  const [setting, setSetting] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<ScheduleEventDto | null>(null);
  const [booking, setBooking] = useState<ScheduleBoardDto["unscheduled"][number] | null>(null);
  const [moving, setMoving] = useState<{ e: ScheduleEventDto; start: string } | null>(null);
  const [quick, setQuick] = useState<
    false | true | { therapistId: string; discipline: string; after: string }
  >(false);
  // Old links named a tab (?tab=reminders); each tab is its own page now.
  useEffect(() => {
    if (section !== "calendar") return;
    const old = new URLSearchParams(window.location.search).get("tab");
    if (old === "resources" || old === "reminders" || old === "exceptions") {
      window.location.replace(`/care/schedule/${old}`);
    }
  }, [section]);

  const now = useNow() ?? anchor;
  const monday = keyOf(anchor - (weekdayOf(anchor) - 1) * DAY);
  // One month at a time: the views inside it share one answer, and the months either side are
  // fetched in the background, so moving around never waits.
  const url = boardUrl(anchor);
  const { data, error, loading, reload } = useResource<{ board: ScheduleBoardDto }>(
    url,
    (e) => e.type === "care",
  );
  const board = data?.board;
  useEffect(() => {
    if (!board) return;
    const mid = (dir: -1 | 1) => {
      const d = new Date(anchor + 10 * 3_600_000);
      d.setUTCMonth(d.getUTCMonth() + dir, 15);
      return d.getTime();
    };
    preload([boardUrl(mid(-1)), boardUrl(mid(1))]);
  }, [board, anchor]);

  const team = (board?.therapists ?? []).filter(
    (t) => (!clinician || t.id === clinician) && (!discipline || t.discipline === discipline),
  );
  const events = (board?.events ?? []).filter(
    (e) =>
      (!clinician || e.therapistId === clinician) &&
      (!discipline || e.discipline === discipline) &&
      (!visitType || kindOf(e) === visitType) &&
      (!setting || settingOf(e) === setting) &&
      (!status || e.status === status),
  );
  const period = periodOf(view, anchor);
  const exceptions = exceptionsOf(
    events.filter((e) =>
      view === "day" ? new Date(e.start).getTime() >= dayStart(now) : within(e, period),
    ),
    board?.therapists ?? [],
  );
  const one = view === "week" && clinician ? team[0] : undefined;
  const weekDays = [0, 1, 2, 3, 4].map((i) => period.from + i * DAY);
  const plan = one ? planWeek(one, weekDays, events, now) : [];
  const due = one ? patientsDue(one, events, now) : [];
  const filtering = Boolean(clinician || discipline || visitType || setting || status);
  const clear = () => {
    setClinician("");
    setDiscipline("");
    setVisitType("");
    setSetting("");
    setStatus("");
  };

  function step(dir: -1 | 1) {
    if (view === "day") setAnchor((a) => a + dir * DAY);
    else if (view === "week") setAnchor((a) => a + dir * 7 * DAY);
    else {
      const d = new Date(anchor + 10 * 3_600_000);
      d.setUTCMonth(d.getUTCMonth() + dir, 1);
      setAnchor(dayStart(d.getTime() - 10 * 3_600_000 + 12 * 3_600_000));
    }
  }
  const label =
    view === "day"
      ? fmt(anchor, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : view === "week"
        ? `${one ? `${one.name} · ` : ""}${fmt(weekDays[0]!, { day: "numeric" })} – ${fmt(weekDays[4]!, { day: "numeric", month: "long", year: "numeric" })}`
        : fmt(anchor, { month: "long", year: "numeric" });

  // The switch moves at once; the server is told afterwards and the switch goes back if it says no.
  const [pickedMode, setPickedMode] = useState<AssignmentMode | null>(null);
  // Once the board shows the change, it leads again (another admin may change it later).
  if (pickedMode && board?.mode === pickedMode) setPickedMode(null);
  const mode = pickedMode ?? board?.mode;
  function changeMode(next: AssignmentMode) {
    const before = mode;
    if (next === before) return;
    setPickedMode(next);
    api("/api/care/schedule", { body: { mode: next } })
      .then(() => {
        toast(`Assignment mode: ${next}`, { tone: "success" });
        reload();
      })
      .catch((e: unknown) => {
        setPickedMode(before ?? null);
        toast("Couldn't change the mode", {
          tone: "error",
          detail: e instanceof Error ? e.message : "",
        });
      });
  }

  const disciplines = [...new Set((board?.therapists ?? []).map((t) => t.discipline))].sort();
  const kpis = !board
    ? null
    : one
      ? clinicianWeekKpis(one, plan, due, now)
      : view === "month"
        ? monthKpis(board, team, events, period, now, exceptions)
        : view === "week"
          ? weekKpis(board, team, events, period, now, exceptions)
          : dayKpis(board, team, events, anchor, now, exceptions);
  const inMonth = events.filter((e) => within(e, period));

  const pills = (
    <>
      <FilterPill
        label="Clinician"
        value={clinician}
        onChange={setClinician}
        options={(board?.therapists ?? []).map((t) => ({ id: t.id, label: t.name }))}
      />
      <FilterPill
        label="Therapy"
        value={discipline}
        onChange={setDiscipline}
        options={disciplines.map((d) => ({ id: d, label: d }))}
      />
      <FilterPill
        label="Visit type"
        value={visitType}
        onChange={setVisitType}
        options={[
          { id: "assessment", label: "Assessment" },
          { id: "session", label: "Session" },
          { id: "review", label: "Review" },
        ]}
      />
      <FilterPill
        label="Location"
        value={setting}
        onChange={setSetting}
        options={settings.map((s) => ({ id: s, label: s }))}
      />
    </>
  );
  const navButton =
    "flex h-10 cursor-pointer items-center justify-center rounded-control border border-border bg-surface text-small font-semibold text-ink-900 transition-colors hover:border-border-strong active:scale-[0.98]";

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-h1-compact font-bold tracking-tight text-ink-900">
            {SECTION_TITLE[section]}
          </h1>
          <span className="inline-flex items-center gap-1.5 text-small text-ink-500">
            <span aria-hidden="true" className="size-2 rounded-full bg-ink-500" /> Live · Brisbane
            time
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {board && mode && (
            <InkSegmented
              label="Assignment mode"
              value={mode}
              onChange={changeMode}
              options={assignmentModes
                .filter((m) => ai || m !== "AI Assisted")
                .map((m) => ({
                  id: m,
                  label:
                    m === "Rules-Based Auto"
                      ? "Auto assign"
                      : m === "AI Assisted"
                        ? "AI assisted"
                        : m,
                }))}
            />
          )}
          <Button variant="primary" onClick={() => setQuick(true)}>
            + Book a visit
          </Button>
        </div>
      </header>

      {kpis ? <KpiCards items={kpis} /> : <Skeleton className="h-24" />}

      {quick && (
        <Sheet
          title="Book a visit"
          description="Book for an existing patient, or add someone new and book them in one go."
          onClose={() => {
            setQuick(false);
            reload();
          }}
          size="lg"
          fluid
        >
          <BookVisitPanel
            startWith={quick === true ? "existing" : "new"}
            prefill={quick === true ? undefined : quick}
            onDone={() => reload()}
          />
        </Sheet>
      )}

      {section === "resources" && (
        <ResourcesPanel monday={monday} onWeek={(dir) => setAnchor((a) => a + dir * 7 * DAY)} />
      )}
      {section === "reminders" &&
        (board ? (
          <RemindersPanel board={board} onChanged={reload} />
        ) : (
          <Skeleton className="h-96" />
        ))}
      {section === "exceptions" &&
        (board ? (
          <ExceptionsPanel board={board} monday={monday} onOpen={setOpen} />
        ) : (
          <Skeleton className="h-96" />
        ))}
      {section === "calendar" && (
        <div className="flex flex-col gap-4">
          {board?.restricted && (
            <p className="rounded-control bg-canvas px-4 py-2.5 text-small text-ink-700">
              Finance view: site, safety and clinical details are hidden. Times, people and outcomes
              only.
            </p>
          )}
          <div
            data-no-photo
            className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_360px]"
          >
            <section className="min-w-0 rounded-card border border-border bg-surface">
              <div className="flex flex-col gap-3 border-b border-border p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <InkSegmented
                    label="Calendar view"
                    value={view}
                    onChange={setView}
                    options={[
                      { id: "day", label: "Day" },
                      { id: "week", label: "Week" },
                      { id: "month", label: "Month" },
                    ]}
                  />
                  <button
                    type="button"
                    aria-label="Previous"
                    onClick={() => step(-1)}
                    className={cn(navButton, "w-10")}
                  >
                    <ChevronLeft className="size-4" strokeWidth={2.5} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnchor(dayStart(Date.now()))}
                    className={cn(navButton, "px-3.5")}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    aria-label="Next"
                    onClick={() => step(1)}
                    className={cn(navButton, "w-10")}
                  >
                    <ChevronRight className="size-4" strokeWidth={2.5} aria-hidden="true" />
                  </button>
                  <h2 className="ml-2 text-section font-semibold text-ink-900 sm:text-h2 sm:tracking-tight">
                    {label}
                  </h2>
                  {view === "day" && <div className="ml-auto flex flex-wrap gap-2">{pills}</div>}
                </div>
                {view !== "day" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-1 label-caps text-ink-700">Filter</span>
                    {pills}
                    <FilterPill
                      label="Status"
                      value={status}
                      onChange={setStatus}
                      options={bookingStatuses.map((s) => ({ id: s, label: s }))}
                    />
                    <ClearFilters onClick={clear} />
                  </div>
                )}
              </div>
              <Legend view={view} />
              {one && (
                <OneClinicianBar
                  t={one}
                  load={(() => {
                    const roster = plan.reduce(
                      (m, c) => m + (c.roster ? c.roster.end - c.roster.start : 0),
                      0,
                    );
                    return roster
                      ? Math.round(
                          ((roster - plan.reduce((m, c) => m + c.freeMinutes, 0)) / roster) * 100,
                        )
                      : 0;
                  })()}
                  onClear={() => setClinician("")}
                />
              )}
              {error && !data ? (
                <div className="p-6">
                  <ErrorNote message={error} onRetry={reload} />
                </div>
              ) : loading && !data ? (
                <div className="p-4">
                  <Skeleton className="h-[560px]" />
                </div>
              ) : view === "month" ? (
                <MonthBoard
                  anchor={anchor}
                  events={events}
                  team={team}
                  onDay={(d) => {
                    setAnchor(d);
                    setView("day");
                  }}
                />
              ) : view === "week" ? (
                one ? (
                  <ClinicianWeek
                    t={one}
                    plan={plan}
                    onOpen={setOpen}
                    onBook={(t, after) =>
                      setQuick({ therapistId: t.id, discipline: t.discipline, after })
                    }
                  />
                ) : (
                  <TeamWeek
                    days={weekDays}
                    events={events}
                    team={team}
                    onOpen={setOpen}
                    onPick={(t) => setClinician(t.id)}
                  />
                )
              ) : (
                <DayTimeline
                  day={anchor}
                  events={events}
                  team={team}
                  showAll={Boolean(clinician)}
                  onOpen={setOpen}
                  onMove={(e, start) => setMoving({ e, start })}
                  onBook={(t, after) =>
                    setQuick({ therapistId: t.id, discipline: t.discipline, after })
                  }
                />
              )}
            </section>
            <div className="relative min-h-96">
              <div className="flex h-full flex-col xl:absolute xl:inset-0">
                {board &&
                  (one ? (
                    <DuePanel
                      t={one}
                      due={due}
                      onBook={() =>
                        setQuick({
                          therapistId: one.id,
                          discipline: one.discipline,
                          after: new Date(now).toISOString(),
                        })
                      }
                    />
                  ) : (
                    <QueuePanel
                      key={view === "month" ? "month" : "other"}
                      board={board}
                      exceptions={exceptions}
                      monthStats={
                        view === "month"
                          ? [
                              {
                                value: exceptions.filter((i) => i.group === "leave").length,
                                label: "leave clashes",
                              },
                              {
                                value: exceptions.filter((i) => i.group === "hours").length,
                                label: "out of hours",
                              },
                              {
                                value: inMonth.filter(
                                  (e) => listed(e) && weekdayOf(new Date(e.start).getTime()) > 5,
                                ).length,
                                label: "weekend visits",
                              },
                              {
                                value: inMonth.filter((e) => e.status === "Cancelled").length,
                                label: "cancelled",
                              },
                            ]
                          : undefined
                      }
                      onBook={setBooking}
                      onFix={setOpen}
                      now={now}
                    />
                  ))}
              </div>
            </div>
          </div>
          {filtering && view === "day" && (
            <button
              type="button"
              onClick={clear}
              className="self-start text-small font-semibold text-accent hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {moving && (
        <MoveSheet
          move={moving}
          onClose={() => setMoving(null)}
          onDone={() => {
            setMoving(null);
            reload();
          }}
        />
      )}
      {open && (
        <AppointmentSheet
          event={(board?.events ?? []).find((e) => e.id === open.id) ?? open}
          onClose={() => setOpen(null)}
          onChanged={reload}
        />
      )}
      {booking && (
        <BookingWizard
          item={booking}
          mode={mode ?? (ai ? "AI Assisted" : "Manual")}
          onClose={() => setBooking(null)}
          onBooked={() => {
            setBooking(null);
            reload();
          }}
        />
      )}
    </>
  );
}

const flagTone = {
  conflict: "over",
  leave: "over",
  blocked: "over",
  change: "watch",
  risk: "over",
  funding: "watch",
  intake: "watch",
  referral: "watch",
} as const;

function AppointmentSheet({
  event: e,
  onClose,
  onChanged,
}: {
  event: ScheduleEventDto;
  onClose: () => void;
  onChanged: () => void;
}) {
  const now = useNow() ?? 0;
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"cancel" | "move" | "noshow" | null>(null);
  const [reason, setReason] = useState<(typeof cancelReasons)[number]>("Appointment clash");
  const [by, setBy] = useState<"medisense" | "client">("medisense");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [attempts, setAttempts] = useState("");
  const [concern, setConcern] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [moveReason, setMoveReason] = useState<string>(moveReasons[0]);
  const upcoming =
    (e.rawStatus === "booked" || e.rawStatus === "tentative") && new Date(e.start).getTime() > now;
  const past = e.rawStatus === "booked" && new Date(e.start).getTime() <= now;

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await fn();
      toast(done, { tone: "success" });
      onChanged();
      setPanel(null);
      return true;
    } catch (err) {
      toast("Couldn't do that", { tone: "error", detail: err instanceof Error ? err.message : "" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={`${e.ref} · ${e.patient}`}
      description={`${e.purpose} · ${e.support}`}
      onRequestClose={onClose}
      meta={
        <span className="flex flex-wrap items-center gap-2">
          <Tag tone={statusTone[e.status]}>{e.status}</Tag>
          <Tag
            tone={
              e.confirmation === "Confirmed by participant"
                ? "healthy"
                : e.confirmation === "Change requested"
                  ? "watch"
                  : "outline"
            }
          >
            {e.confirmation.replace("participant", "patient")}
          </Tag>
          {e.series && (
            <Tag tone="outline">
              Visit {e.series.index} of {e.series.total}
            </Tag>
          )}
        </span>
      }
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <dl className="grid overflow-hidden rounded-card border border-border bg-surface md:grid-cols-3">
            {(
              [
                [
                  Clock,
                  `When · ${TIMEZONE_LABEL}`,
                  `${fmt(e.start, { weekday: "short", day: "numeric", month: "short" })}, ${time(e.start)}–${time(e.end)}`,
                ],
                [UserRound, "Clinician", `${e.therapist} · ${e.discipline}`],
                [
                  e.modality === "Telehealth" ? MonitorPlay : MapPin,
                  "Where",
                  e.modality === "Telehealth"
                    ? "Telehealth: no travel; recording off by default"
                    : [e.location, e.site?.siteName, e.site?.address].filter(Boolean).join(" · "),
                ],
              ] as const
            ).map(([Icon, label, value]) => (
              <div
                key={label}
                className="flex gap-3 border-b border-border px-4 py-3.5 last:border-0 md:border-r md:border-b-0"
              >
                <Icon className="mt-0.5 size-4 flex-none text-ink-500" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">
                    {label}
                  </dt>
                  <dd className="text-small text-ink-900">{value}</dd>
                </div>
              </div>
            ))}
          </dl>

          {/* The patient and the visit at a glance, so the left column reads as one record. */}
          <section className="grid gap-px overflow-hidden rounded-card border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-center gap-3 bg-surface px-4 py-3.5 sm:col-span-2 lg:col-span-1">
              <Avatar name={e.patient} kind="patient" size={40} />
              <div className="min-w-0">
                <p className="text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">
                  Patient
                </p>
                <Link
                  href={`/care/${e.clientId}`}
                  className="block truncate text-small font-semibold text-ink-900 hover:text-accent"
                >
                  {e.patient}
                </Link>
              </div>
            </div>
            {(
              [
                ["Therapy type", e.discipline, therapyIcon(e.discipline)],
                ["Service", e.support, ClipboardList],
                ["Visit type", e.purpose, CalendarClock],
                [
                  "Location",
                  e.modality === "Telehealth" ? "Telehealth" : e.location || "In person",
                  e.modality === "Telehealth" ? MonitorPlay : MapPin,
                ],
                [
                  "Length",
                  `${Math.round((Date.parse(e.end) - Date.parse(e.start)) / 60_000)} minutes${e.series ? ` · visit ${e.series.index} of ${e.series.total}` : ""}`,
                  Clock,
                ],
              ] as const
            ).map(([label, value, Icon]) => (
              <div key={label} className="flex items-center gap-3 bg-surface px-4 py-3.5">
                <span className="grid size-9 flex-none place-items-center rounded-control bg-accent-tint text-accent">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">
                    {label}
                  </p>
                  <p className="truncate text-small font-semibold text-ink-900">{value}</p>
                </div>
              </div>
            ))}
          </section>

          {e.modality === "Telehealth" && (
            <div className="flex gap-3 rounded-control border border-accent/30 bg-accent-tint/40 px-4 py-3 text-small text-ink-700">
              <MonitorPlay className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
              <span>
                <strong className="text-ink-900">Telehealth.</strong> The clinician confirms
                suitability and sends the one-time joining link from the video room. The waiting
                room checks who is joining; recording stays off until consent is documented, and the
                visit goes ahead unrecorded if it&apos;s declined.{" "}
                <Link href="/telehealth/recordings" className="font-semibold text-accent">
                  Recordings
                </Link>
              </span>
            </div>
          )}
          {e.site &&
            (e.site.accessNotes ||
              e.site.siteContact ||
              e.site.parking ||
              e.site.supportPerson) && (
              <div className="rounded-control bg-canvas px-4 py-3 text-small text-ink-700">
                {e.site.accessNotes && (
                  <p>
                    <strong className="text-ink-900">Access:</strong> {e.site.accessNotes}
                  </p>
                )}
                {e.site.parking && (
                  <p>
                    <strong className="text-ink-900">Parking:</strong> {e.site.parking}
                  </p>
                )}
                {e.site.pets && (
                  <p>
                    <strong className="text-ink-900">Pets/environment:</strong> {e.site.pets}
                  </p>
                )}
                {e.site.siteContact && (
                  <p>
                    <strong className="text-ink-900">Site contact:</strong> {e.site.siteContact}{" "}
                    {e.site.sitePhone}
                  </p>
                )}
                {e.site.supportPerson && (
                  <p>
                    <strong className="text-ink-900">Support person:</strong> {e.site.supportPerson}
                  </p>
                )}
              </div>
            )}

          <VisitBooking booking={e.booking} />
          {e.flags.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {e.flags.map((f, i) => (
                <li
                  key={i}
                  className={cn(
                    "flex items-start gap-2 rounded-control px-3 py-2 text-small",
                    flagTone[f.kind] === "over"
                      ? "bg-over-bg text-ink-900"
                      : "bg-watch-bg text-ink-900",
                  )}
                >
                  <ShieldAlert
                    className={cn(
                      "mt-0.5 size-4 flex-none",
                      flagTone[f.kind] === "over" ? "text-over" : "text-watch",
                    )}
                    aria-hidden="true"
                  />
                  {f.label}
                </li>
              ))}
            </ul>
          )}

          {(upcoming || past) && (
            <div className="flex flex-wrap gap-2">
              {upcoming && (
                <>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={async () => {
                      setPanel("move");
                      setSlots(null);
                      try {
                        const r = await api<{ slots: string[] }>(`/api/visits/${e.id}/times`);
                        setSlots(r.slots);
                      } catch {
                        setSlots([]);
                      }
                    }}
                  >
                    <CalendarClock className="size-3.5" aria-hidden="true" /> Reschedule
                  </Button>
                  <Button size="sm" variant="soft-danger" onClick={() => setPanel("cancel")}>
                    <X className="size-3.5" aria-hidden="true" /> Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const r = await api<{ link?: string }>(`/api/care/schedule/${e.id}`, {
                          body: { type: "patient-link" },
                        });
                        setLink(`${window.location.origin}${r.link}`);
                      }, "Patient link created")
                    }
                  >
                    <Link2 className="size-3.5" aria-hidden="true" /> Patient link
                  </Button>
                </>
              )}
              {past && (
                <Button size="sm" variant="soft-danger" onClick={() => setPanel("noshow")}>
                  Record did not attend
                </Button>
              )}
              <Link
                href={`/care/${e.clientId}`}
                className="inline-flex h-8 items-center rounded-control px-3 text-caption font-semibold text-accent hover:bg-accent-tint hover:no-underline"
              >
                Open patient →
              </Link>
            </div>
          )}

          {link && (
            <div className="flex items-center gap-2 rounded-control border border-border bg-canvas p-2">
              <code className="min-w-0 flex-1 truncate px-1 text-caption">{link}</code>
              <Button
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(link);
                  toast("Link copied", { tone: "success" });
                }}
              >
                <Copy className="size-3.5" aria-hidden="true" /> Copy
              </Button>
            </div>
          )}

          {panel === "cancel" && (
            <div className="bubble-in flex flex-col gap-3 rounded-card border border-over/30 bg-over-bg/40 p-4">
              <p className="text-small font-semibold">Cancel {e.ref}</p>
              <Select
                aria-label="Reason"
                value={reason}
                onChange={(ev) => setReason(ev.target.value as typeof reason)}
              >
                {cancelReasons.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
              <Select
                aria-label="Who cancelled"
                value={by}
                onChange={(ev) => setBy(ev.target.value as typeof by)}
              >
                <option value="medisense">Medisense cancelled (never charged)</option>
                <option value="client">The participant cancelled (notice rules apply)</option>
              </Select>
              <p className="text-caption text-ink-700">
                It leaves the itinerary; the history stays on record.
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  loading={busy}
                  onClick={() =>
                    run(
                      () => api(`/api/visits/${e.id}/cancel`, { body: { by, reason } }),
                      "Appointment cancelled",
                    )
                  }
                >
                  Confirm cancellation
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>
                  Keep it
                </Button>
              </div>
            </div>
          )}

          {panel === "move" && (
            <div className="bubble-in flex flex-col gap-3 rounded-card border border-accent/30 bg-accent-tint/40 p-4">
              <p className="text-small font-semibold">New time with {e.therapist}</p>
              <Select
                aria-label="Reason for the move"
                value={moveReason}
                onChange={(ev) => setMoveReason(ev.target.value)}
              >
                {moveReasons.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
              {slots === null ? (
                <Skeleton className="h-10" />
              ) : slots.length === 0 ? (
                <p className="text-small text-ink-700">
                  No free times in the next two weeks. Try another clinician from the patient
                  record.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {slots.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () =>
                            api(`/api/care/schedule/${e.id}`, {
                              body: {
                                type: "move",
                                start: s,
                                expectedStart: e.start,
                                reason: moveReason || "Rescheduled by scheduling",
                              },
                            }),
                          "Moved: the original is kept in history",
                        )
                      }
                      className="h-9 cursor-pointer rounded-control border border-border-strong bg-surface px-3 text-caption font-semibold transition-all hover:-translate-y-px hover:border-accent hover:text-accent active:scale-95"
                    >
                      {fmt(s, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </button>
                  ))}
                </div>
              )}
              <p className="text-caption text-ink-700">
                The old time is recorded as cancelled by Medisense (never charged) and the new visit
                replaces it.
              </p>
            </div>
          )}

          {panel === "noshow" && (
            <div className="bubble-in flex flex-col gap-3 rounded-card border border-over/30 bg-over-bg/40 p-4">
              <TextArea
                label="Attempts to reach them"
                required
                rows={2}
                value={attempts}
                onChange={setAttempts}
                placeholder="Called twice at 9:10 and 9:25, SMS sent, booking contact called"
              />
              <Tick checked={concern} onChange={setConcern}>
                There&apos;s a safety concern to follow up
              </Tick>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="soft-danger"
                  loading={busy}
                  disabled={attempts.trim().length < 3}
                  onClick={() =>
                    run(
                      () =>
                        api(`/api/care/schedule/${e.id}`, {
                          body: { type: "no-show", attempts, concern },
                        }),
                      "Recorded as did not attend",
                    )
                  }
                >
                  Record did not attend
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>
                  Back
                </Button>
              </div>
            </div>
          )}

          {e.changeRequests.some((r) => !r.resolved) && (
            <section>
              <h4 className="mb-2 text-label font-semibold tracking-[0.1em] text-ink-500 uppercase">
                Change requests
              </h4>
              {e.changeRequests.map((r, i) =>
                r.resolved ? null : (
                  <div
                    key={i}
                    className="mb-2 flex items-start justify-between gap-3 rounded-control bg-watch-bg px-3 py-2 text-small"
                  >
                    <span>
                      {r.note}
                      <span className="block text-caption text-ink-500">{relativeTime(r.at)}</span>
                    </span>
                    <Button
                      size="sm"
                      variant="soft"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () =>
                            api(`/api/care/schedule/${e.id}`, {
                              body: { type: "resolve-change", index: i },
                            }),
                          "Marked resolved",
                        )
                      }
                    >
                      Resolve
                    </Button>
                  </div>
                ),
              )}
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-5" aria-label="Reminders and history">
          {e.reminders.length > 0 && (
            <section className="overflow-hidden rounded-card border border-border bg-surface">
              <h4 className="flex items-center gap-1.5 border-b border-border px-4 py-3 text-small font-semibold text-ink-900">
                <BellRing className="size-4 text-ink-500" aria-hidden="true" /> Reminders
                <span className="ml-auto text-caption font-normal text-ink-500">Simulated</span>
              </h4>
              <ul className="divide-y divide-border">
                {e.reminders.map((r) => (
                  <li key={r.trigger} className="flex items-center gap-3 px-4 py-2.5 text-small">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink-900">
                        {r.trigger} · {r.channel}
                      </span>
                      <span className="block text-caption text-ink-500">
                        {fmt(r.due, {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                        {r.note && ` · ${r.note}`}
                      </span>
                    </span>
                    <Tag
                      tone={
                        r.status === "Failed"
                          ? "over"
                          : r.status === "Queued"
                            ? "outline"
                            : r.status === "Suppressed"
                              ? "neutral"
                              : "healthy"
                      }
                    >
                      {r.status}
                    </Tag>
                    {r.status === "Failed" && (
                      <Button
                        size="sm"
                        variant="soft"
                        disabled={busy}
                        onClick={() =>
                          run(
                            () =>
                              api(`/api/care/schedule/${e.id}`, {
                                body: { type: "resend", trigger: r.trigger },
                              }),
                            "Reminder resent",
                          )
                        }
                      >
                        <Send className="size-3.5" aria-hidden="true" /> Resend
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="overflow-hidden rounded-card border border-border bg-surface">
            <h4 className="flex items-center gap-1.5 border-b border-border px-4 py-3 text-small font-semibold text-ink-900">
              <History className="size-4 text-ink-500" aria-hidden="true" /> History
            </h4>
            <ol className="relative mx-4 my-4 ml-6 border-l border-border pl-5">
              {e.history.map((h, i) => (
                <li key={i} className="relative pb-3 last:pb-0">
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-surface bg-accent-fill"
                  />
                  <p className="text-small text-ink-900">{h.label}</p>
                  <p className="text-caption text-ink-500">
                    {h.by} ·{" "}
                    {fmt(h.at, {
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </Dialog>
  );
}

const moveReasons = [
  "Requested by participant",
  "Clinician availability",
  "Clash with another visit",
  "Site access",
  "Other",
] as const;

function MoveSheet({
  move,
  onClose,
  onDone,
}: {
  move: { e: ScheduleEventDto; start: string };
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState<string>(moveReasons[0]);
  const [busy, setBusy] = useState(false);
  const { e, start } = move;
  const when = (iso: string) =>
    fmt(iso, {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "numeric",
      minute: "2-digit",
    });
  return (
    <Sheet
      title={`Move ${e.ref}`}
      description={`${e.patient} · ${e.support} with ${e.therapist}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep the current time
          </Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api(`/api/care/schedule/${e.id}`, {
                  body: { type: "move", start, expectedStart: e.start, reason },
                });
                toast("Visit moved", {
                  tone: "success",
                  detail:
                    "The participant and clinician were notified; the original is kept in history.",
                });
                onDone();
              } catch (err) {
                toast("Couldn't move it", {
                  tone: "error",
                  detail: err instanceof Error ? err.message : "",
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            Move and notify
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ol className="relative ml-2 border-l-2 border-dashed border-border pl-5">
          <li className="relative pb-4">
            <span
              aria-hidden="true"
              className="absolute top-1 -left-[27px] size-3 rounded-full border-2 border-surface bg-border-strong"
            />
            <p className="text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">Now</p>
            <p className="text-small text-ink-500 line-through">{when(e.start)}</p>
          </li>
          <li className="relative">
            <span
              aria-hidden="true"
              className="absolute top-1 -left-[27px] size-3 rounded-full border-2 border-surface bg-accent-fill"
            />
            <p className="text-label font-semibold tracking-[0.08em] text-accent uppercase">
              New time
            </p>
            <p className="text-body font-semibold text-ink-900">{when(start)}</p>
            <p className="text-caption text-ink-500">{TIMEZONE_LABEL}</p>
          </li>
        </ol>
        <Select aria-label="Reason" value={reason} onChange={(ev) => setReason(ev.target.value)}>
          {moveReasons.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
        <p className="text-caption text-ink-500">
          The clinician&apos;s hours, leave, travel buffers and other visits are checked before
          anything changes. If someone else changed this visit meanwhile, nothing is overwritten.
        </p>
      </div>
    </Sheet>
  );
}
