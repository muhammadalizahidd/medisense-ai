"use client";

import {
  CalendarDays,
  CircleDot,
  Film,
  FileText,
  HeartHandshake,
  Search,
  Settings,
  Stethoscope,
  Target,
  Users,
  Video,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, useNow, useResource } from "@/lib/live/client";
import {
  bucketOf,
  clipLength,
  inTab,
  needsNote,
  teleTabs,
  type TeleHubDto,
  type TeleRow,
  type TeleTab,
} from "@/lib/live/telehealth-hub";
import { timeOfDay } from "@/lib/live/time";
import { useDeviceTest } from "../../telehealth/use-device-test";
import { ErrorNote, Skeleton } from "../bits";
import { MultiPill } from "../clinical/parts";
import { BookVisitPanel } from "../quick-book";
import { SelfView } from "../telehealth-room";
import { ClipViewer } from "./clip-viewer";
import { DetailRail } from "./detail-rail";
import { ListTable } from "./list-table";
import { NoteOpener } from "./note-opener";
import { card, dayText, firstName } from "./parts";
import { RecordingCards, RecordingsRail } from "./recordings-tab";

const DAY = 86_400_000;
const PAST_DAYS = 30;

const tabLabel: Record<TeleTab, string> = {
  all: "All",
  upcoming: "Upcoming",
  past: "Past",
  notes: "Notes to write",
  recordings: "Recordings",
};

type Filters = {
  q: string;
  date: string;
  program: string;
  therapy: string;
  status: string;
  clips: string;
  goal: string;
};
const blank: Filters = {
  q: "",
  date: "",
  program: "",
  therapy: "",
  status: "",
  clips: "",
  goal: "",
};

const dates = [
  { id: "today", label: "Today" },
  { id: "week", label: "7 days either side" },
  { id: "month", label: "30 days either side" },
];
const statuses = [
  { id: "waiting", label: "In waiting room" },
  { id: "sent", label: "Link sent" },
  { id: "unsent", label: "Link not sent" },
  { id: "good", label: "Good call" },
  { id: "drops", label: "Had drops" },
  { id: "note", label: "Note to write" },
];
const clipChoices = [
  { id: "with", label: "With clips" },
  { id: "without", label: "Without clips" },
];

const brisbaneDay = (ms: number) => Math.floor((ms + 10 * 3_600_000) / DAY);

function matches(r: TeleRow, f: Filters, now: number) {
  const q = f.q.trim().toLowerCase();
  if (q && !`${r.patient} ${r.clips.map((c) => c.title).join(" ")}`.toLowerCase().includes(q))
    return false;
  const gap = Math.abs(brisbaneDay(Date.parse(r.start)) - brisbaneDay(now));
  if (f.date === "today" && gap !== 0) return false;
  if (f.date === "week" && gap > 7) return false;
  if (f.date === "month" && gap > 30) return false;
  if (f.program && r.program !== f.program) return false;
  if (f.therapy && r.discipline !== f.therapy) return false;
  if (f.goal && !r.clips.some((c) => c.goalTitle === f.goal)) return false;
  if (f.clips && (f.clips === "with") !== r.clips.length > 0) return false;
  switch (f.status) {
    case "waiting":
      return r.callState === "Waiting";
    case "sent":
      return r.callState === "Not started" && Boolean(r.linkSentAt);
    case "unsent":
      return r.callState === "Not started" && !r.linkSentAt;
    case "good":
      return r.callState === "Ended" && r.drops === 0;
    case "drops":
      return r.drops > 0;
    case "note":
      return needsNote(r);
    default:
      return true;
  }
}

const cardTones = {
  available: ["bg-available-bg text-available", "text-available"],
  healthy: ["bg-healthy-bg text-healthy", "text-healthy"],
  violet: ["bg-kind-violet/12 text-kind-violet", "text-kind-violet"],
  over: ["bg-over-bg text-over", "text-over"],
  watch: ["bg-watch-bg text-watch", "text-watch"],
} as const;

function Figure({
  icon: Icon,
  value,
  label,
  note,
  tone,
  onClick,
}: {
  icon: LucideIcon;
  value: number;
  label: string;
  note: string;
  tone: keyof typeof cardTones;
  onClick: () => void;
}) {
  const [tile, figure] = cardTones[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(card, "flex cursor-pointer items-center gap-3 p-4 text-left hover:shadow-lift")}
    >
      <span className={cn("flex size-11 flex-none items-center justify-center rounded-card", tile)}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className={cn("block text-h2 font-bold tabular-nums", figure)}>{value}</span>
        <span className="block text-small font-bold text-ink-900">{label}</span>
        <span className="block truncate text-caption text-ink-500">{note}</span>
      </span>
    </button>
  );
}

function CameraTest({ name, onClose }: { name: string; onClose: () => void }) {
  const device = useDeviceTest();
  return (
    <Sheet title="Test my camera" description="Nothing is recorded." onClose={onClose}>
      <div className="flex flex-col gap-3">
        <SelfView on label={`${name} (you)`} />
        <Button variant="primary" loading={device.testing} onClick={() => void device.test()}>
          {device.tested ? "Test again" : "Test camera and microphone"}
        </Button>
        {device.tested && (
          <p role="status" className="text-small text-ink-900">
            Camera {device.camera ? "working" : "not available"} · microphone{" "}
            {device.microphone
              ? device.level > 0.03
                ? "working, sound heard"
                : "connected, no sound heard"
              : "not available"}
          </p>
        )}
      </div>
    </Sheet>
  );
}

/** Every video visit the therapist runs, with the recordings tab for consented clips. */
export function TelehealthHub() {
  const { data, error, reload } = useResource<TeleHubDto>(
    "/api/telehealth/hub",
    (e) => e.type === "care",
  );
  const now = useNow();
  const [tab, setTab] = useState<TeleTab>("all");
  const [f, setF] = useState<Filters>(blank);
  const [picked, setPicked] = useState<string | null>(null);
  const [older, setOlder] = useState(false);
  const [viewing, setViewing] = useState<{ clientId: string; clipId: string } | null>(null);
  const [noting, setNoting] = useState<TeleRow | null>(null);
  const [testing, setTesting] = useState(false);
  const [booking, setBooking] = useState(false);
  const [withdrawing, setWithdrawing] = useState<TeleRow | null>(null);

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("tab") as TeleTab | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
    if (asked && teleTabs.includes(asked)) setTab(asked);
  }, []);

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (!data || now === null)
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-16" />
        <Skeleton className="h-28" />
        <Skeleton className="h-120" />
      </div>
    );

  const rows = data.rows;
  const goTab = (t: TeleTab) => {
    setTab(t);
    setF(blank);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  };

  const recent = older
    ? rows
    : rows.filter((r) => now - Date.parse(r.start) < PAST_DAYS * DAY || needsNote(r));
  const shown = (tab === "recordings" ? rows : recent).filter(
    (r) => inTab(r, tab, now) && matches(r, f, now),
  );
  // By default the latest held call still waiting on its note, one with a clip first.
  const toWrite = shown.filter((r) => r.callState === "Ended" && needsNote(r)).reverse();
  const selected =
    shown.find((r) => r.visitId === picked) ??
    toWrite.find((r) => r.clips.length > 0) ??
    toWrite[0] ??
    shown[0];

  const today = rows.filter((r) => brisbaneDay(Date.parse(r.start)) === brisbaneDay(now));
  const waiting = rows.filter((r) => r.callState === "Waiting");
  const week = rows.filter((r) => {
    const d = brisbaneDay(Date.parse(r.start)) - brisbaneDay(now);
    return bucketOf(r, now) !== "past" && d >= 0 && d < 7;
  });
  const notes = recent.filter(needsNote);
  const issues = rows.filter((r) => r.drops > 0 && now - Date.parse(r.start) < PAST_DAYS * DAY);
  const clips = rows.flatMap((r) => r.clips);
  const clipPatients = new Set(rows.filter((r) => r.clips.length).map((r) => r.clientId)).size;

  const hubAct = async (r: TeleRow, body: Record<string, unknown>, done: string) => {
    try {
      await api(`/api/telehealth/${r.visitId}/hub`, { body });
      toast(done);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", { tone: "error" });
    }
  };

  const option = (id: string) => ({ id, label: id });
  const unique = (list: string[]) => [...new Set(list)].sort().map(option);
  const pill = (
    key: keyof Filters,
    label: string,
    icon: LucideIcon,
    options: { id: string; label: string }[],
  ) => (
    <MultiPill
      label={label}
      icon={icon}
      single
      active={Boolean(f[key])}
      value={f[key] ? [f[key]] : []}
      options={[{ id: "", label: `Any ${label.toLowerCase()}` }, ...options]}
      onChange={(v) => setF((x) => ({ ...x, [key]: v.at(-1) ?? "" }))}
    />
  );

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-small text-ink-500">
            <Link href="/therapist/schedule" className="hover:underline">
              Schedule
            </Link>{" "}
            › Telehealth
          </p>
          <PageTitle className="text-title font-bold text-ink-900">Telehealth</PageTitle>
          <p className="text-small text-ink-500">
            All telehealth visits · calls are not recorded · consented short clips only
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setTesting(true)}>
            <Settings className="size-4" aria-hidden="true" />
            Test my camera
          </Button>
          <Button variant="primary" onClick={() => setBooking(true)}>
            + Book telehealth
          </Button>
        </div>
      </header>

      <section aria-label="Summary" className="kpi-row">
        <Figure
          icon={Video}
          tone="available"
          value={today.length}
          label="Today"
          note={
            today.map((r) => `${firstName(r.patient)} · ${timeOfDay(r.start)}`).join(", ") ||
            "Nothing booked"
          }
          onClick={() => {
            goTab("all");
            setF({ ...blank, date: "today" });
          }}
        />
        <Figure
          icon={Users}
          tone="healthy"
          value={waiting.length}
          label="In waiting room"
          note={
            waiting[0]?.waitingSince
              ? `${firstName(waiting[0].patient)} joined ${timeOfDay(waiting[0].waitingSince)}`
              : "Nobody waiting"
          }
          onClick={() => {
            goTab("all");
            setF({ ...blank, status: "waiting" });
          }}
        />
        <Figure
          icon={CalendarDays}
          tone="violet"
          value={week.length}
          label="This week"
          note={
            week
              .slice(0, 2)
              .map((r) => `${dayText(r.start).split(" ")[0]} ${firstName(r.patient)}`)
              .join(" · ") || "Nothing coming"
          }
          onClick={() => goTab("upcoming")}
        />
        <Figure
          icon={FileText}
          tone="over"
          value={notes.length}
          label="Notes to write"
          note={notes.length ? "after held calls" : "All signed"}
          onClick={() => goTab("notes")}
        />
        {tab === "recordings" ? (
          <Figure
            icon={Film}
            tone="healthy"
            value={clips.length}
            label="Clips kept"
            note={`${clipPatients} patients · ${clipLength(clips.reduce((n, c) => n + c.durationSec, 0))}`}
            onClick={() => goTab("recordings")}
          />
        ) : (
          <Figure
            icon={WifiOff}
            tone="watch"
            value={issues.length}
            label="Call issues"
            note="last 30 days"
            onClick={() => {
              goTab("past");
              setF({ ...blank, status: "drops" });
            }}
          />
        )}
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className={cn(card, "flex flex-wrap items-center gap-2 p-3")}>
            <label className="flex h-10 min-w-52 flex-1 items-center gap-2 rounded-control border border-border-strong px-3 focus-within:shadow-focus">
              <Search className="size-4 text-ink-500" aria-hidden="true" />
              <input
                type="search"
                value={f.q}
                onChange={(e) => setF((x) => ({ ...x, q: e.target.value }))}
                placeholder={tab === "recordings" ? "Search patient or clip" : "Search patient"}
                aria-label="Search"
                className="min-w-0 flex-1 bg-transparent text-body outline-none"
              />
            </label>
            {pill("date", "Date", CalendarDays, dates)}
            {pill("program", "Program", HeartHandshake, unique(rows.map((r) => r.program)))}
            {tab === "recordings" &&
              pill("goal", "Goal", Target, unique(clips.map((c) => c.goalTitle)))}
            {pill("therapy", "Therapy", Stethoscope, unique(rows.map((r) => r.discipline)))}
            {tab !== "recordings" && (
              <>
                {pill("status", "Status", CircleDot, statuses)}
                {pill("clips", "Clips", Film, clipChoices)}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2" role="tablist">
            {teleTabs.map((t) => {
              const count = (t === "recordings" ? rows : recent).filter((r) =>
                inTab(r, t, now),
              ).length;
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => goTab(t)}
                  className={cn(
                    "h-9 cursor-pointer rounded-full border px-4 text-small font-bold",
                    tab === t
                      ? "border-select bg-select text-on-select"
                      : "border-border bg-surface text-ink-900 hover:bg-sunken",
                  )}
                >
                  {tabLabel[t]} {count}
                </button>
              );
            })}
            {tab === "recordings" && (
              <span className="ml-auto text-small text-ink-500">
                Only past sessions with recording consent
              </span>
            )}
          </div>

          {tab === "recordings" ? (
            <RecordingCards
              rows={shown}
              onClip={(r, c) => setViewing({ clientId: r.clientId, clipId: c.id })}
              onWriteNote={setNoting}
              onWithdraw={setWithdrawing}
              onAddToNote={(r) => {
                const next = r.clips.find((c) => !c.inNote);
                if (next)
                  void hubAct(r, { action: "clip-note", clipId: next.id }, "Added to the note");
              }}
            />
          ) : shown.length ? (
            <ListTable
              rows={shown}
              now={now}
              selected={selected?.visitId ?? null}
              onSelect={setPicked}
              onWriteNote={setNoting}
              footer={
                <>
                  <span>Calls are never recorded · only consented short clips are kept</span>
                  <Button size="sm" variant="ghost" onClick={() => setOlder(!older)}>
                    {older ? "Show recent calls only" : "Show older calls"}
                  </Button>
                </>
              }
            />
          ) : (
            <div className="rounded-card border border-dashed border-border-strong p-6 text-small text-ink-500">
              No telehealth visits match.{" "}
              <Button size="sm" variant="ghost" onClick={() => goTab("all")}>
                Clear filters
              </Button>
            </div>
          )}
        </div>

        {tab === "recordings" ? (
          <RecordingsRail
            rows={rows}
            now={now}
            onConsent={(r, given) =>
              void hubAct(
                r,
                { action: "consent", given, how: "signed form" },
                given ? "Consent recorded" : "Consent withdrawn · clips hidden",
              )
            }
          />
        ) : (
          selected && (
            <DetailRail
              row={selected}
              now={now}
              onClip={(c) => setViewing({ clientId: selected.clientId, clipId: c.id })}
              onWriteNote={setNoting}
            />
          )
        )}
      </div>

      {viewing &&
        (() => {
          const theirs = rows.filter((r) => r.clientId === viewing.clientId);
          return theirs[0] ? (
            <ClipViewer
              patient={theirs[0]}
              rows={theirs}
              clipId={viewing.clipId}
              onSelect={(clipId) => setViewing({ ...viewing, clipId })}
              onClose={() => setViewing(null)}
              onChanged={reload}
            />
          ) : null;
        })()}
      {withdrawing && (
        <ConfirmDialog
          title="Record that consent was withdrawn?"
          confirmLabel="Withdraw consent"
          danger
          onClose={() => setWithdrawing(null)}
          onConfirm={() => {
            void hubAct(
              withdrawing,
              { action: "consent", given: false, how: "signed form" },
              "Consent withdrawn · clips hidden",
            );
            setWithdrawing(null);
          }}
        >
          {withdrawing.patient}&rsquo;s clips are hidden from everyone and admin is told.
        </ConfirmDialog>
      )}
      {noting && (
        <NoteOpener
          clientId={noting.clientId}
          visitId={noting.visitId}
          onClose={() => setNoting(null)}
          onSaved={reload}
        />
      )}
      {testing && <CameraTest name={data.therapist} onClose={() => setTesting(false)} />}
      {booking && (
        <Sheet
          title="Book telehealth"
          description="Choose the patient, then a time. Set the visit to Telehealth."
          size="lg"
          onClose={() => setBooking(false)}
        >
          <BookVisitPanel
            startWith="existing"
            onDone={() => {
              setBooking(false);
              reload();
            }}
          />
        </Sheet>
      )}
    </div>
  );
}
