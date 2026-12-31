"use client";

import {
  AlertTriangle,
  AudioLines,
  Check,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Trash2,
  Video,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { fits, MultiSelect } from "@/components/ui/multi-select";
import { cn } from "@/lib/cn";
import { api, useNow, useResource } from "@/lib/live/client";
import {
  RECORDING_RETENTION_DAYS,
  type RecordingDto,
  type RecordingPlayback,
} from "@/lib/live/telehealth";
import { relativeTime, shortDate, slotLabel } from "@/lib/live/time";
import { ErrorNote, Skeleton } from "./bits";
import {
  Chip,
  FilterPill,
  KpiCards,
  PersonBadge,
  disciplineShort,
  type Kpi,
} from "./schedule-calendar";
import { TextField } from "./form-bits";

const minutes = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

const viewsOf = (r: RecordingDto) => r.accessLog.filter((a) => a.action === "Viewed").length;

function statusTone(status: RecordingDto["status"]) {
  return status === "Available"
    ? "healthy"
    : status === "Deleted per policy"
      ? "neutral"
      : status === "Access Restricted"
        ? "over"
        : "monitor";
}

const TZ = "Australia/Brisbane";
const dayKey = (ms: number | string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms));
const fmtAt = (ms: number | string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(ms)).replace(",", "");

/** "0:04", "42:10", "1:08:20". */
const length = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, "0");
  return h && sec > 3600
    ? `${h}:${String(m).padStart(2, "0")}:${s}`
    : `${Math.floor(sec / 60)}:${s}`;
};

/** "Review", "Session", "Initial assessment" for the line under the patient's name. */
function visitLabel(purpose: string) {
  const p = purpose.toLowerCase();
  if (p.includes("initial")) return "Initial assessment";
  if (p.includes("assessment")) return "Assessment";
  if (p.includes("review")) return "Review";
  if (p.includes("telehealth")) return "Telehealth";
  return "Session";
}

const SHORT = 60;
const RANGES = [
  { id: "7", label: "Last 7 days" },
  { id: "30", label: "Last 30 days" },
  { id: "90", label: "Last 90 days" },
  { id: "all", label: "All time" },
];
type Access = "" | "Available" | "Access Restricted";

const restrictedNote = (r: RecordingDto) =>
  r.discipline === "Psychology" ? "Psychology · treating clinician only" : "Clinical Lead only";

/**
 * Telehealth recordings (section 12): one table, grouped by day, with consent, the session note
 * and access on each row. Review is purpose-limited, with no download and every play logged.
 */
export function RecordingsPage({
  embedded = false,
}: {
  /** Inside Sessions and notes, which brings its own title. */
  embedded?: boolean;
} = {}) {
  const { data, error, reload } = useResource<{ recordings: RecordingDto[] }>(
    "/api/telehealth/recordings",
    (e) => e.type === "care",
  );
  const now = useNow() ?? 0;
  const [visit, setVisit] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState<RecordingDto | null>(null);
  const [q, setQ] = useState("");
  const [therapy, setTherapy] = useState<string[]>([]);
  const [therapist, setTherapist] = useState<string[]>([]);
  const [range, setRange] = useState("90");
  const [note, setNote] = useState<string[]>([]);
  const [access, setAccess] = useState<Access>("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
    setVisit(new URLSearchParams(window.location.search).get("visit"));
  }, []);
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  const all = (data?.recordings ?? []).filter((r) => !r.deleted);
  const one = visit ? all.filter((r) => r.visitId === visit) : [];
  const days = range === "all" ? Infinity : Number(range);
  const recent = all.filter((r) => !r.at || now - Date.parse(r.at) <= days * 86_400_000);
  const query = q.trim().toLowerCase();
  const shown = (one.length ? one : recent)
    .filter(
      (r) =>
        (!query ||
          `${r.patient} ${r.therapist} ${r.discipline} ${r.purpose}`
            .toLowerCase()
            .includes(query)) &&
        fits(therapy, r.discipline) &&
        fits(therapist, r.therapist) &&
        fits(note, r.note) &&
        (!access || r.status === access),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  const selected = all.find((r) => r.id === open) ?? null;

  const drafts = recent.filter((r) => r.note === "draft").length;
  const missing = recent.filter((r) => r.note === "none").length;
  const short = recent.filter((r) => r.durationSec < SHORT).length;
  const restricted = recent.filter((r) => r.status === "Access Restricted");
  const consented = recent.filter((r) => r.consent.recording).length;
  const rangeLabel = RANGES.find((x) => x.id === range)?.label.toLowerCase() ?? "";
  const kpis: Kpi[] = [
    { label: "Recordings", value: String(recent.length), sub: rangeLabel },
    {
      label: "Waiting for a note",
      value: String(drafts + missing),
      sub: `${drafts} in draft · ${missing} not started`,
      tone: drafts + missing ? "watch" : undefined,
    },
    {
      label: "Need checking",
      value: String(short),
      sub: "very short (under 1 min)",
      tone: short ? "watch" : undefined,
    },
    {
      label: "Restricted",
      value: String(restricted.length),
      sub: restricted.length
        ? restricted.every((r) => r.discipline === "Psychology")
          ? "psychology · treating clinician only"
          : "Clinical Lead only"
        : "none restricted",
      tone: restricted.length ? "over" : undefined,
    },
    {
      label: "Consent",
      value: recent.length ? `${Math.round((consented / recent.length) * 100)}%` : "–",
      sub:
        consented === recent.length
          ? "all recordings have consent"
          : `${recent.length - consented} without consent`,
    },
  ];

  const today = dayKey(now);
  const yesterday = dayKey(now - 86_400_000);
  const groups: { label: string; rows: RecordingDto[] }[] = [];
  for (const r of shown) {
    const k = r.at ? dayKey(r.at) : "";
    const label =
      k === today
        ? `Today · ${fmtAt(r.at, { weekday: "short", day: "numeric", month: "short" })}`
        : k === yesterday
          ? fmtAt(r.at, { weekday: "short", day: "numeric", month: "short" })
          : "Earlier";
    const g = groups.find((x) => x.label === label);
    if (g) g.rows.push(r);
    else groups.push({ label, rows: [r] });
  }
  const therapies = [...new Set(all.map((r) => r.discipline).filter(Boolean))].sort();
  const therapists = [...new Set(all.map((r) => r.therapist))].sort();
  const th = "label-caps px-3 py-3 text-left font-semibold text-ink-700 first:pl-4";

  return (
    <div data-no-photo className="flex flex-col gap-4">
      {!embedded && (
        <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <PageTitle className="text-h1-compact font-bold tracking-tight text-ink-900">
            Telehealth recordings
          </PageTitle>
          <span className="inline-flex items-center gap-1.5 text-small text-ink-500">
            <span aria-hidden="true" className="size-2 rounded-full bg-ink-500" /> Live · only
            visits where the patient agreed to be recorded
          </span>
        </header>
      )}
      {!data ? (
        <>
          <Skeleton className="h-24" />
          <Skeleton className="h-96" />
        </>
      ) : (
        <>
          <div className="kpi-row">
            <KpiCards items={kpis} bare />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-10 min-w-56 flex-1 items-center gap-2 rounded-card border border-border bg-surface px-3.5 focus-within:border-accent focus-within:shadow-focus">
              <Search className="size-4 text-ink-500" aria-hidden="true" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search patient, therapist or visit"
                aria-label="Search recordings"
                className="min-w-0 flex-1 border-0 bg-transparent text-small outline-none focus-visible:shadow-none"
              />
            </label>
            <MultiSelect
              className="w-auto"
              prefix="Therapy"
              aria-label="Therapy"
              value={therapy}
              onChange={setTherapy}
            >
              {therapies.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </MultiSelect>
            <MultiSelect
              className="w-auto"
              prefix="Therapist"
              aria-label="Therapist"
              value={therapist}
              onChange={setTherapist}
            >
              {therapists.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </MultiSelect>
            <FilterPill
              label="Date"
              value={range}
              onChange={(v) => setRange(v || "all")}
              options={RANGES}
            />
            <MultiSelect
              className="w-auto"
              prefix="Note"
              aria-label="Note"
              value={note}
              onChange={setNote}
            >
              <option value="signed">Signed</option>
              <option value="draft">In draft</option>
              <option value="none">Not started</option>
            </MultiSelect>
            <div
              role="radiogroup"
              aria-label="Access"
              className="inline-flex items-center gap-0.5 rounded-card border border-border bg-surface p-1"
            >
              {(
                [
                  ["", "All"],
                  ["Available", "Available"],
                  ["Access Restricted", "Restricted"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id || "all"}
                  type="button"
                  role="radio"
                  aria-checked={access === id}
                  onClick={() => setAccess(id)}
                  className={cn(
                    "h-8 cursor-pointer rounded-control px-3 text-small transition-colors",
                    access === id
                      ? "bg-accent-fill font-semibold text-on-accent"
                      : "text-ink-700 hover:text-ink-900",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {one.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setVisit(null);
                window.history.replaceState(null, "", window.location.pathname);
              }}
              className="w-fit cursor-pointer text-small font-semibold text-accent"
            >
              Show all recordings
            </button>
          )}
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-[1180px] border-collapse text-small">
              <thead>
                <tr className="border-b border-border">
                  <th className={th}>Patient · visit</th>
                  <th className={th}>Therapist</th>
                  <th className={th}>When</th>
                  <th className={th}>Length</th>
                  <th className={th}>Consent</th>
                  <th className={th}>Session note</th>
                  <th className={th}>Access</th>
                  <th className={th}>Kept until</th>
                  <th className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              {groups.length === 0 ? (
                <tbody>
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-ink-500">
                      {all.length
                        ? "No recordings match. Try another search or filter."
                        : "Recordings appear here after a consented telehealth visit is recorded."}
                    </td>
                  </tr>
                </tbody>
              ) : (
                groups.map((g) => (
                  <tbody key={g.label}>
                    <tr className="border-b border-border bg-sunken">
                      <th
                        colSpan={9}
                        scope="colgroup"
                        className="px-4 py-2.5 text-left text-small font-semibold text-ink-900"
                      >
                        {g.label}
                      </th>
                    </tr>
                    {g.rows.map((r) => {
                      const recentDay = r.at && [today, yesterday].includes(dayKey(r.at));
                      const viewable =
                        r.status === "Available" ||
                        (r.status === "Access Restricted" && r.canManage);
                      return (
                        <tr key={r.id} className="border-b border-border last:border-b-0">
                          <td className="py-3 pr-3 pl-4">
                            <span className="flex items-center gap-3">
                              <PersonBadge name={r.patient} kind="patient" />
                              <span className="min-w-0">
                                <span className="block font-semibold text-ink-900">
                                  {r.patient}
                                </span>
                                <span className="block text-caption text-ink-500">
                                  {visitLabel(r.purpose)}
                                  {r.discipline ? ` · ${disciplineShort(r.discipline)}` : ""}
                                </span>
                              </span>
                            </span>
                          </td>
                          <td className="px-3 py-3 text-ink-900">{r.therapist}</td>
                          <td className="px-3 py-3 whitespace-nowrap text-ink-900">
                            {!r.at
                              ? "–"
                              : recentDay
                                ? fmtAt(r.at, { hour: "numeric", minute: "2-digit" })
                                : fmtAt(r.at, { weekday: "short", day: "numeric", month: "short" })}
                          </td>
                          <td className="px-3 py-3">
                            <span className="block font-bold text-ink-900 tabular-nums">
                              {length(r.durationSec)}
                            </span>
                            {r.durationSec < SHORT && (
                              <span className="flex items-center gap-1 text-caption text-watch">
                                <AlertTriangle className="size-3" aria-hidden="true" /> Very short ·
                                check
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {r.consent.recording ? (
                              <Chip tone="healthy">
                                <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                                {r.child && r.consentBy && r.consentBy !== r.patient
                                  ? "Given (guardian)"
                                  : r.consentAt
                                    ? `Given ${fmtAt(r.consentAt, { day: "numeric", month: "short" })}`
                                    : "Given"}
                              </Chip>
                            ) : (
                              <Chip tone="over">No consent</Chip>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {r.note === "signed" ? (
                              <Chip tone="healthy">
                                <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                                Note signed
                              </Chip>
                            ) : r.note === "draft" ? (
                              <Chip tone="watch">Note in draft</Chip>
                            ) : (
                              <Chip tone="over">No note yet</Chip>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {r.status === "Access Restricted" ? (
                              <>
                                <Chip tone="over">
                                  <Lock className="size-3" strokeWidth={2.5} aria-hidden="true" />
                                  Restricted
                                </Chip>
                                <span className="mt-1 block text-caption text-ink-500">
                                  {restrictedNote(r)}
                                </span>
                              </>
                            ) : r.status === "Available" ? (
                              <Chip tone="healthy">Available</Chip>
                            ) : (
                              <Chip tone="watch">{r.status}</Chip>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-ink-500">
                            {r.retentionUntil
                              ? fmtAt(r.retentionUntil, {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })
                              : "–"}
                          </td>
                          <td className="py-3 pr-4 pl-3">
                            <span className="flex justify-end gap-2">
                              {viewable ? (
                                <>
                                  <Button size="sm" variant="primary" onClick={() => setOpen(r.id)}>
                                    <Play className="size-3 fill-current" aria-hidden="true" /> Play
                                  </Button>
                                  <ButtonLink
                                    size="sm"
                                    variant="soft"
                                    href={`/therapist/sessions/${r.visitId}`}
                                  >
                                    Open note
                                  </ButtonLink>
                                </>
                              ) : r.status === "Access Restricted" ? (
                                <Button
                                  size="sm"
                                  disabled={r.requested}
                                  onClick={() => setAsking(r)}
                                >
                                  {r.requested ? "Access requested" : "Request access"}
                                </Button>
                              ) : null}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))
              )}
            </table>
          </div>
          <p className="flex flex-wrap gap-x-8 gap-y-1 rounded-card border border-border bg-surface px-4 py-3.5 text-small text-ink-500">
            <span>
              <strong className="font-semibold text-ink-900">Why recordings exist:</strong> to help
              write the session note.
            </span>
            <span>
              <strong className="font-semibold text-ink-900">Access:</strong> treating clinician and
              clinical lead. Every play is logged.
            </span>
            <span>
              <strong className="font-semibold text-ink-900">Kept:</strong> reviewed for deletion{" "}
              {RECORDING_RETENTION_DAYS} days after the visit.
            </span>
          </p>
        </>
      )}
      {selected && (
        <Sheet
          size="lg"
          fluid
          title={selected.patient}
          description={
            <span className="flex flex-wrap items-center gap-2">
              <Tag tone={statusTone(selected.status)}>{selected.status}</Tag>
              <span>
                {visitLabel(selected.purpose)} with {selected.therapist}
                {selected.at ? ` · ${slotLabel(selected.at)}` : ""}
              </span>
            </span>
          }
          onClose={() => setOpen(null)}
        >
          <Recording key={selected.id} r={selected} onChanged={reload} />
        </Sheet>
      )}
      {asking && (
        <RequestAccess
          r={asking}
          onClose={() => setAsking(null)}
          onDone={() => {
            setAsking(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

/** Asks a Clinical Lead to open a restricted recording; the ask is logged on the recording. */
function RequestAccess({
  r,
  onClose,
  onDone,
}: {
  r: RecordingDto;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  return (
    <Dialog
      title="Request access"
      description={`${r.patient} · ${restrictedNote(r)}. A Clinical Lead decides; your request is logged.`}
      size="sm"
      onRequestClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={busy || reason.trim().length < 5}
            onClick={async () => {
              setBusy(true);
              setFail(null);
              try {
                await api(`/api/telehealth/recordings/${r.id}`, {
                  body: { action: "request", reason: reason.trim() },
                });
                toast("Access requested from the Clinical Lead", { tone: "success" });
                onDone();
              } catch (e) {
                setFail(e instanceof Error ? e.message : "That didn't work.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Send request
          </Button>
        </>
      }
    >
      <TextField
        label="Why do you need it?"
        required
        value={reason}
        onChange={setReason}
        placeholder="For example, writing the progress report"
      />
      {fail && (
        <p role="alert" className="mt-2 text-small text-over">
          {fail}
        </p>
      )}
    </Dialog>
  );
}

const QUICK_PURPOSES = [
  { label: "Quality review", hint: "Checking how the visit went" },
  { label: "Clinical supervision", hint: "Talking it through with a lead" },
  { label: "Progress report", hint: "Writing up goals and change" },
  { label: "Complaint or incident review", hint: "Looking into a concern" },
];

const whenOf = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
    .format(new Date(iso))
    .replace(/,/g, "");

function Card({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h3 className="label-caps text-ink-700">{title}</h3>
        {aside}
      </header>
      <div className="px-4 py-3.5">{children}</div>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-small">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right font-semibold text-ink-900">{children}</dd>
    </div>
  );
}

function Recording({ r, onChanged }: { r: RecordingDto; onChanged: () => void }) {
  const [purpose, setPurpose] = useState("");
  const [reason, setReason] = useState("");
  const [playing, setPlaying] = useState<RecordingPlayback | null>(null);
  const [track, setTrack] = useState<"video" | "audio">("video");
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  // Writing a reason of your own opens only when asked for.
  const [own, setOwn] = useState(false);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setFail(null);
    try {
      const res = await api<{ playback?: RecordingPlayback }>(
        `/api/telehealth/recordings/${r.id}`,
        { body },
      );
      if (res.playback) {
        setPlaying(res.playback);
        setTrack(res.playback.video ? "video" : "audio");
      }
      onChanged();
    } catch (e) {
      setFail(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  const viewable = r.status === "Available" || (r.status === "Access Restricted" && r.canManage);
  if (r.deleted)
    return (
      <p className="text-small text-ink-700">
        Deleted {relativeTime(r.deleted.at)} by {r.deleted.byName}: {r.deleted.reason}.
      </p>
    );
  const views = viewsOf(r);
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        {/* The stage stays dark in every theme, like the video room. */}
        <div className="relative overflow-hidden rounded-card bg-call-stage text-call-ink">
          {playing ? (
            track === "video" && playing.video ? (
              <video
                key={playing.video}
                src={playing.video}
                controls
                autoPlay
                playsInline
                controlsList="nodownload"
                onContextMenu={(e) => e.preventDefault()}
                className="aspect-video w-full"
              />
            ) : playing.audio ? (
              <div className="flex aspect-video flex-col justify-end gap-4 p-6">
                <p className="flex items-center gap-2 text-small">
                  <AudioLines className="size-5" aria-hidden="true" /> Audio ·{" "}
                  {minutes(r.durationSec)}
                </p>
                <audio
                  key={playing.audio}
                  src={playing.audio}
                  controls
                  autoPlay
                  controlsList="nodownload"
                  className="w-full"
                />
              </div>
            ) : (
              <p className="flex aspect-video items-center justify-center text-small">
                No media is stored for this recording.
              </p>
            )
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-3">
              <span className="flex size-16 items-center justify-center rounded-full bg-accent-fill text-on-accent">
                <Play className="ml-1 size-7 fill-current" aria-hidden="true" />
              </span>
              <p className="text-small text-call-ink/80">
                {viewable
                  ? "Choose why you're watching to start"
                  : r.status === "Processing"
                    ? "Still processing. Refresh in a moment."
                    : r.status === "Access Restricted"
                      ? "Access is restricted by the Clinical Lead."
                      : "Not available."}
              </p>
            </div>
          )}
          <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-call-tile px-2.5 py-1 text-caption font-semibold tabular-nums">
            {length(r.durationSec)}
          </span>
          <span className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-call-tile px-2.5 py-1 text-caption">
            <ShieldCheck className="size-3.5" aria-hidden="true" /> No download · every play logged
          </span>
        </div>

        {playing && playing.video && playing.audio && (
          <Segmented
            label="Track"
            value={track}
            onChange={setTrack}
            options={[
              { id: "video", label: "Video" },
              { id: "audio", label: "Audio only" },
            ]}
          />
        )}

        {viewable && !playing && (
          <Card
            title="Why are you watching?"
            aside={<span className="text-caption text-ink-500">Saved in the access log</span>}
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {QUICK_PURPOSES.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setPurpose(q.label);
                    void act({ action: "view", purpose: q.label });
                  }}
                  className="group flex cursor-pointer items-center gap-3 rounded-control border border-border bg-surface px-3 py-2.5 text-left transition-colors hover:border-accent hover:bg-accent-tint disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="flex size-8 flex-none items-center justify-center rounded-full bg-accent-tint text-accent transition-colors group-hover:bg-accent-fill group-hover:text-on-accent">
                    <Play className="ml-0.5 size-3.5 fill-current" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-small font-semibold text-ink-900">{q.label}</span>
                    <span className="block text-caption text-ink-500">{q.hint}</span>
                  </span>
                </button>
              ))}
            </div>
            {own ? (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <div className="min-w-56 flex-1">
                  <TextField
                    label="Your reason"
                    required
                    value={purpose}
                    onChange={setPurpose}
                    placeholder="For example, checking goal measures"
                  />
                </div>
                <Button
                  variant="primary"
                  disabled={busy || purpose.trim().length < 5}
                  onClick={() => act({ action: "view", purpose })}
                >
                  <Play className="size-3.5 fill-current" aria-hidden="true" />
                  Play
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPurpose("");
                  setOwn(true);
                }}
                className="mt-3 cursor-pointer text-small font-semibold text-accent hover:underline"
              >
                Another reason
              </button>
            )}
          </Card>
        )}
        {fail && (
          <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
            {fail}
          </p>
        )}

        {r.transcript.length > 0 && (
          <Card title="Transcript (consented)">
            <ol className="flex max-h-64 flex-col gap-2.5 overflow-y-auto text-small">
              {r.transcript.map((t, i) => (
                <li key={i} className="flex gap-3">
                  <PersonBadge
                    name={t.speaker}
                    kind={t.speaker === r.therapist ? "staff" : "patient"}
                    size={28}
                  />
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block text-caption font-semibold",
                        t.speaker === r.therapist ? "text-accent" : "text-ink-900",
                      )}
                    >
                      {t.speaker}
                    </span>
                    <span className="text-ink-700">{t.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <Card title="Visit">
          <div className="mb-2 flex items-center gap-3">
            <PersonBadge name={r.therapist} kind="staff" size={40} />
            <span className="min-w-0">
              <span className="block text-small font-semibold text-ink-900">{r.therapist}</span>
              <span className="block text-caption text-ink-500">
                {r.discipline || "Clinician"} · {visitLabel(r.purpose)}
              </span>
            </span>
          </div>
          <dl className="divide-y divide-border">
            <Fact label="When">{r.at ? whenOf(r.at) : "–"}</Fact>
            <Fact label="Length">{length(r.durationSec)}</Fact>
            <Fact label="Media">
              {r.hasVideo ? (
                <span className="inline-flex items-center gap-1">
                  <Video className="size-3.5" aria-hidden="true" /> Video and sound
                </span>
              ) : (
                "Sound only"
              )}
            </Fact>
            <Fact label="Session note">
              {r.note === "signed" ? "Signed" : r.note === "draft" ? "In draft" : "Not started"}
            </Fact>
            <Fact label="Review for deletion">
              {r.retentionUntil ? shortDate(r.retentionUntil) : "–"}
            </Fact>
          </dl>
          <ButtonLink
            size="sm"
            variant="soft"
            href={`/therapist/sessions/${r.visitId}`}
            className="mt-3 w-full"
          >
            Open note
          </ButtonLink>
        </Card>

        <Card title="Consent">
          <ul className="flex flex-col gap-2 text-small">
            {(
              [
                ["Recording", r.consent.recording],
                ["Transcription", r.consent.transcription],
              ] as const
            ).map(([label, given]) => (
              <li key={label} className="flex items-center justify-between gap-3">
                <span className="text-ink-700">{label}</span>
                {given ? (
                  <Chip tone="healthy">
                    <Check className="size-3" strokeWidth={3} aria-hidden="true" /> Given
                  </Chip>
                ) : (
                  <Chip tone="neutral">Not given</Chip>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Access log"
          aside={
            <span className="text-caption text-ink-500">
              {views} {views === 1 ? "play" : "plays"}
            </span>
          }
        >
          {r.accessLog.length === 0 ? (
            <p className="text-small text-ink-500">Nobody has played it yet.</p>
          ) : (
            <ol className="flex max-h-48 flex-col gap-2.5 overflow-y-auto">
              {[...r.accessLog].reverse().map((a) => (
                <li key={a.at} className="flex gap-2.5 text-caption">
                  <PersonBadge name={a.byName} kind="staff" size={24} />
                  <span className="min-w-0">
                    <span className="block text-ink-900">
                      <strong className="font-semibold">{a.byName}</strong> ·{" "}
                      {a.action.toLowerCase()}
                    </span>
                    <span className="block text-ink-500">
                      {a.purpose ? `${a.purpose} · ` : ""}
                      {relativeTime(a.at)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        {r.canManage && (
          <Card title="Clinical Lead actions">
            <div className="flex flex-col gap-3">
              <Button
                size="sm"
                disabled={busy}
                onClick={() => act({ action: "restrict", on: r.status !== "Access Restricted" })}
              >
                <Lock className="size-3.5" aria-hidden="true" />
                {r.status === "Access Restricted" ? "Restore access" : "Restrict access"}
              </Button>
              <TextField label="Reason for deletion" value={reason} onChange={setReason} />
              <Button
                size="sm"
                variant="soft-danger"
                disabled={busy || reason.trim().length < 5}
                onClick={() => act({ action: "delete", reason })}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Delete per policy
              </Button>
            </div>
          </Card>
        )}
      </aside>
    </div>
  );
}
