"use client";

import { Paged } from "@/components/ui/table-pager";
import {
  ArrowDownUp,
  AudioLines,
  Clock3,
  Eye,
  Lock,
  PlayCircle,
  Search,
  ShieldCheck,
  Trash2,
  Video,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { MetricBand } from "@/components/ui/metric-band";
import { PageHeader } from "@/components/ui/page";
import { Avatar } from "@/components/ui/premium";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { api, useNow, useResource } from "@/lib/live/client";
import {
  RECORDING_RETENTION_DAYS,
  type RecordingDto,
  type RecordingPlayback,
} from "@/lib/live/telehealth";
import { relativeTime, shortDate, slotLabel } from "@/lib/live/time";
import { EmptyNote, ErrorNote, LiveBadge, Skeleton } from "./bits";
import { TextField } from "./form-bits";

const minutes = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
const hoursOf = (sec: number) =>
  sec >= 3600
    ? `${Math.floor(sec / 3600)}h ${Math.round((sec % 3600) / 60)}m`
    : `${Math.round(sec / 60)}m`;

/**
 * Telehealth recordings (section 12): purpose-limited review, no download, every view logged,
 * access restriction and deletion by a Clinical Lead under the retention policy.
 */
type Status = "" | RecordingDto["status"];
type Period = "all" | "7" | "30" | "90";
type Sort = "newest" | "oldest" | "longest" | "patient" | "reviewed";

const DAY = 86_400_000;
const viewsOf = (r: RecordingDto) => r.accessLog.filter((a) => a.action === "Viewed").length;
const th = "px-4 py-3 text-left label-caps whitespace-nowrap text-ink-500";
const td = "px-4 py-3 align-middle";

function statusTone(status: RecordingDto["status"]) {
  return status === "Available"
    ? "healthy"
    : status === "Deleted per policy"
      ? "neutral"
      : status === "Access Restricted"
        ? "over"
        : "monitor";
}

/**
 * Telehealth recordings (section 12): every recording in one list to search, filter and sort;
 * each opens in a window with the player, transcript and access log. Review is purpose-limited,
 * with no download and every view logged; a Clinical Lead can restrict or delete per policy.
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
  const [visit, setVisit] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [therapist, setTherapist] = useState("");
  const [therapy, setTherapy] = useState("");
  const [status, setStatus] = useState<Status>("");
  const [period, setPeriod] = useState<Period>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const now = useNow();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
    setVisit(new URLSearchParams(window.location.search).get("visit"));
  }, []);
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  const all = data?.recordings ?? [];
  const one = visit ? all.filter((r) => r.visitId === visit) : [];
  const therapists = [...new Set(all.map((r) => r.therapist))].sort();
  const therapies = [...new Set(all.map((r) => r.discipline).filter(Boolean))].sort();
  const query = q.trim().toLowerCase();
  const filtered = (one.length ? one : all).filter(
    (r) =>
      (!query || `${r.patient} ${r.therapist} ${r.discipline}`.toLowerCase().includes(query)) &&
      (!therapist || r.therapist === therapist) &&
      (!therapy || r.discipline === therapy) &&
      (!status || r.status === status) &&
      (period === "all" || !now || (r.at && now - Date.parse(r.at) <= Number(period) * DAY)),
  );
  const shown = [...filtered].sort((a, b) =>
    sort === "oldest"
      ? a.at.localeCompare(b.at)
      : sort === "longest"
        ? b.durationSec - a.durationSec
        : sort === "patient"
          ? a.patient.localeCompare(b.patient)
          : sort === "reviewed"
            ? viewsOf(b) - viewsOf(a)
            : b.at.localeCompare(a.at),
  );
  const selected = all.find((r) => r.id === open) ?? null;
  const filtering = Boolean(query || therapist || therapy || status || period !== "all");
  const pick = (s: Status) => setStatus(status === s ? "" : s);

  return (
    <>
      {!embedded && (
        <PageHeader
          eyebrow="Telehealth"
          title="Telehealth recordings"
          description={`Recorded only with the patient's consent. Kept ${RECORDING_RETENTION_DAYS} days (proposed), then reviewed for deletion. No downloads; every review is logged.`}
          actions={<LiveBadge />}
        />
      )}
      {!data ? (
        <Skeleton className="h-40" />
      ) : all.length === 0 ? (
        <EmptyNote title="No recordings.">
          Recordings appear here after a consented telehealth visit is recorded.
        </EmptyNote>
      ) : (
        <div className="flex flex-col gap-6">
          <MetricBand
            label="Recording figures"
            metrics={[
              {
                label: "Recordings",
                value: all.length,
                onSelect: () => setStatus(""),
                selected: status === "",
              },
              {
                label: "Recorded time",
                value: hoursOf(all.reduce((n, r) => n + r.durationSec, 0)),
                icon: Clock3,
              },
              {
                label: "Available",
                value: all.filter((r) => r.status === "Available").length,
                onSelect: () => pick("Available"),
                selected: status === "Available",
              },
              {
                label: "Reviews logged",
                value: all.reduce((n, r) => n + viewsOf(r), 0),
                icon: Eye,
              },
              {
                label: "Restricted",
                value: all.filter((r) => r.status === "Access Restricted").length,
                tone: "over",
                onSelect: () => pick("Access Restricted"),
                selected: status === "Access Restricted",
              },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface p-3 shadow-lift">
            <label className="flex h-9 min-w-56 flex-1 items-center gap-2 rounded-control border border-border-strong bg-surface px-3 focus-within:border-accent focus-within:shadow-focus">
              <Search className="size-4 text-ink-500" aria-hidden="true" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Patient, therapist or therapy type"
                aria-label="Search recordings"
                className="min-w-0 flex-1 border-0 bg-transparent text-small outline-none focus-visible:shadow-none"
              />
            </label>
            <div className="w-48">
              <Select
                aria-label="Therapist"
                className="h-9"
                value={therapist}
                onChange={(e) => setTherapist(e.target.value)}
              >
                <option value="">All therapists</option>
                {therapists.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </div>
            <div className="w-48">
              <Select
                aria-label="Therapy type"
                className="h-9"
                value={therapy}
                onChange={(e) => setTherapy(e.target.value)}
              >
                <option value="">All therapy types</option>
                {therapies.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </div>
            <div className="w-44">
              <Select
                aria-label="Status"
                className="h-9"
                value={status}
                onChange={(e) => setStatus(e.target.value as Status)}
              >
                <option value="">Any status</option>
                <option>Available</option>
                <option>Access Restricted</option>
                <option>Processing</option>
                <option>Deleted per policy</option>
              </Select>
            </div>
            <Segmented<Period>
              label="Recorded"
              value={period}
              onChange={setPeriod}
              options={[
                { id: "all", label: "All time" },
                { id: "7", label: "7 days" },
                { id: "30", label: "30 days" },
                { id: "90", label: "90 days" },
              ]}
            />
            <div className="ml-auto flex items-center gap-2">
              <ArrowDownUp className="size-4 text-ink-500" aria-hidden="true" />
              <div className="w-44">
                <Select
                  aria-label="Sort"
                  className="h-9"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="longest">Longest first</option>
                  <option value="patient">Patient A–Z</option>
                  <option value="reviewed">Most reviewed</option>
                </Select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 text-small text-ink-500">
            <span>
              {shown.length} of {all.length} recording{all.length === 1 ? "" : "s"}
            </span>
            <span className="flex items-center gap-3">
              {filtering && (
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    setTherapist("");
                    setTherapy("");
                    setStatus("");
                    setPeriod("all");
                  }}
                  className="cursor-pointer font-semibold text-accent"
                >
                  Clear filters
                </button>
              )}
              {one.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setVisit(null);
                    window.history.replaceState(null, "", window.location.pathname);
                  }}
                  className="cursor-pointer font-semibold text-accent"
                >
                  Show all recordings
                </button>
              )}
            </span>
          </div>

          {shown.length === 0 ? (
            <EmptyNote title="No recordings match.">Change or clear the filters above.</EmptyNote>
          ) : (
            <Paged
              key={`${visit}|${query}|${therapist}|${therapy}|${status}|${period}|${sort}`}
              rows={shown}
              noun="recordings"
            >
              {(page) => (
                <div className="overflow-x-auto rounded-card border border-border bg-surface shadow-lift">
                  <table className="w-full text-small">
                    <thead className="bg-sunken">
                      <tr>
                        <th className={th}>Patient</th>
                        <th className={th}>Therapist</th>
                        <th className={th}>Recorded</th>
                        <th className={th}>Length</th>
                        <th className={th}>Reviews</th>
                        <th className={th}>Status</th>
                        <th className={th} />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {page.map((r) => (
                        <tr
                          key={r.id}
                          onClick={() => setOpen(r.id)}
                          className="cursor-pointer transition-colors hover:bg-accent-tint/40"
                        >
                          <td className={td}>
                            <span className="flex items-center gap-2.5">
                              <Avatar name={r.patient} size={32} kind="patient" />
                              <span className="font-semibold text-ink-900">{r.patient}</span>
                            </span>
                          </td>
                          <td className={td}>
                            <span className="flex items-center gap-2.5">
                              <Avatar name={r.therapist} size={28} />
                              <span>
                                <span className="block text-ink-900">{r.therapist}</span>
                                <span className="text-caption text-ink-500">{r.discipline}</span>
                              </span>
                            </span>
                          </td>
                          <td className={cn(td, "whitespace-nowrap text-ink-700")}>
                            {r.at ? slotLabel(r.at) : "—"}
                          </td>
                          <td className={cn(td, "whitespace-nowrap")}>
                            <span className="inline-flex items-center gap-1.5 text-ink-700">
                              {r.hasVideo ? (
                                <Video
                                  className="size-4 text-accent"
                                  aria-label="Video and sound"
                                />
                              ) : (
                                <AudioLines
                                  className="size-4 text-accent"
                                  aria-label="Sound only"
                                />
                              )}
                              {minutes(r.durationSec)}
                            </span>
                          </td>
                          <td className={cn(td, "text-ink-700 tabular-nums")}>{viewsOf(r)}</td>
                          <td className={td}>
                            <Tag tone={statusTone(r.status)}>{r.status}</Tag>
                          </td>
                          <td className={cn(td, "text-right")}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpen(r.id);
                              }}
                              disabled={Boolean(r.deleted)}
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control bg-accent-fill px-3 text-caption font-semibold text-on-accent transition-colors hover:bg-accent-fill-hover disabled:cursor-not-allowed disabled:bg-sunken disabled:text-ink-500"
                            >
                              <PlayCircle className="size-4" aria-hidden="true" />
                              {r.deleted ? "Deleted" : "Watch"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Paged>
          )}
        </div>
      )}
      {selected && (
        <Sheet
          size="lg"
          fluid
          title={`${selected.patient} · ${selected.at ? slotLabel(selected.at) : "Recording"}`}
          description={
            <span className="flex flex-wrap items-center gap-2">
              <Tag tone={statusTone(selected.status)}>{selected.status}</Tag>
              <span>
                {selected.therapist}
                {selected.discipline ? ` · ${selected.discipline}` : ""}
              </span>
            </span>
          }
          onClose={() => setOpen(null)}
        >
          <Recording key={selected.id} r={selected} onChanged={reload} />
        </Sheet>
      )}
    </>
  );
}

/** One-click reasons, so a Clinical Lead can review any recording quickly; each is still logged. */
const QUICK_PURPOSES = [
  "Quality review",
  "Clinical supervision",
  "Progress report",
  "Complaint or incident review",
];

function Recording({ r, onChanged }: { r: RecordingDto; onChanged: () => void }) {
  const [purpose, setPurpose] = useState("");
  const [reason, setReason] = useState("");
  const [playing, setPlaying] = useState<RecordingPlayback | null>(null);
  const [track, setTrack] = useState<"video" | "audio">("video");
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setFail(null);
    try {
      const res = await api<{ playback?: RecordingPlayback }>(
        `/api/telehealth/recordings/${r.id}`,
        {
          body,
        },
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
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-small text-ink-700">
        <span className="flex items-center gap-2">
          <Avatar name={r.therapist} size={24} />
          {r.therapist}
        </span>
        <span className="flex items-center gap-1.5">
          <Clock3 className="size-4 text-ink-500" aria-hidden="true" />
          {minutes(r.durationSec)} recorded
        </span>
        {r.discipline && <span>{r.discipline}</span>}
        {r.hasVideo && (
          <span className="flex items-center gap-1.5">
            <Video className="size-4 text-ink-500" aria-hidden="true" /> Video and sound
          </span>
        )}
        {r.retentionUntil && !r.deleted && (
          <span className="text-ink-500">Review for deletion {shortDate(r.retentionUntil)}</span>
        )}
      </div>
      {r.deleted ? (
        <p className="text-small text-ink-700">
          Deleted {relativeTime(r.deleted.at)} by {r.deleted.byName}: {r.deleted.reason}.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 xl:col-span-4">
            {playing ? (
              <div className="flex flex-col gap-3">
                {playing.video && playing.audio && (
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
                {track === "video" && playing.video ? (
                  <video
                    key={playing.video}
                    src={playing.video}
                    controls
                    autoPlay
                    controlsList="nodownload"
                    onContextMenu={(e) => e.preventDefault()}
                    className="aspect-video w-full rounded-card bg-call-stage"
                  />
                ) : playing.audio ? (
                  <div className="flex flex-col gap-3 rounded-card bg-call-stage p-5 text-call-ink">
                    <div className="flex items-center gap-3">
                      <Avatar name={r.patient} size={48} kind="patient" />
                      <div>
                        <p className="text-section">{r.patient}</p>
                        <p className="text-caption opacity-75">
                          Audio track · {minutes(r.durationSec)}
                        </p>
                      </div>
                      <AudioLines className="ml-auto size-6 opacity-75" aria-hidden="true" />
                    </div>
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
                  <p className="text-small text-ink-500">No media is stored for this recording.</p>
                )}
                <p className="flex items-center gap-1.5 text-caption text-ink-500">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  This review is logged with your purpose. Download is disabled.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-card bg-call-stage">
                  <div className="flex items-center gap-6 opacity-90">
                    <Avatar name={r.patient} size={64} kind="patient" />
                    <Avatar name={r.therapist} size={44} />
                  </div>
                  <span className="absolute top-3 left-3 rounded-full bg-call-tile px-2.5 py-1 text-caption text-call-ink">
                    {minutes(r.durationSec)}
                  </span>
                  <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-call-tile px-2.5 py-1 text-caption text-call-ink">
                    <Lock className="size-3" aria-hidden="true" /> Choose a purpose to play
                  </span>
                </div>
                {viewable && (
                  <div>
                    <p className="mb-1.5 text-caption font-semibold text-ink-700">Watch now for</p>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_PURPOSES.map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setPurpose(q);
                            void act({ action: "view", purpose: q });
                          }}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-accent/40 bg-accent-tint px-3 text-caption font-semibold text-accent transition-colors hover:bg-accent-fill hover:text-on-accent disabled:opacity-50"
                        >
                          <PlayCircle className="size-3.5" aria-hidden="true" />
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <TextField
                  label="Or write your own purpose"
                  required
                  value={purpose}
                  onChange={setPurpose}
                  placeholder="For example, checking goal measures for the progress report"
                />
                <Button
                  variant="primary"
                  disabled={busy || !viewable || purpose.trim().length < 5}
                  onClick={() => act({ action: "view", purpose })}
                >
                  <PlayCircle className="size-4" aria-hidden="true" />
                  Review with this purpose
                </Button>
                {!viewable && (
                  <p className="text-caption text-ink-500">
                    {r.status === "Processing"
                      ? "Still processing. Refresh in a moment."
                      : r.status === "Access Restricted"
                        ? "Access is restricted by the Clinical Lead."
                        : "Not available."}
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-5 lg:col-span-7 xl:col-span-8">
            {r.transcript.length > 0 && (
              <div>
                <h3 className="mb-2 label-caps text-ink-500">Transcript (consented)</h3>
                <ol className="flex max-h-56 flex-col gap-2 overflow-y-auto rounded-card border border-border bg-sunken p-3 text-small">
                  {r.transcript.map((t, i) => (
                    <li key={i}>
                      <span
                        className={cn(
                          "font-semibold",
                          t.speaker === r.therapist ? "text-accent" : "text-ink-900",
                        )}
                      >
                        {t.speaker}:
                      </span>{" "}
                      <span className="text-ink-700">{t.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <div>
              <h3 className="mb-2 label-caps text-ink-500">Access log</h3>
              {r.accessLog.length === 0 ? (
                <p className="text-small text-ink-500">Not viewed yet.</p>
              ) : (
                <ol className="flex max-h-40 flex-col gap-1.5 overflow-y-auto text-caption">
                  {[...r.accessLog].reverse().map((a) => (
                    <li key={a.at}>
                      <strong>{a.action}</strong> by {a.byName}, {relativeTime(a.at)}
                      {a.purpose && <span className="block text-ink-500">{a.purpose}</span>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}
      {r.canManage && !r.deleted && (
        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-border pt-4">
          <Button
            size="sm"
            disabled={busy}
            onClick={() => act({ action: "restrict", on: r.status !== "Access Restricted" })}
          >
            <Lock className="size-3.5" aria-hidden="true" />
            {r.status === "Access Restricted" ? "Restore access" : "Restrict access"}
          </Button>
          <div className="min-w-60 flex-1">
            <TextField label="Reason for deletion" value={reason} onChange={setReason} />
          </div>
          <Button
            size="sm"
            disabled={busy || reason.trim().length < 5}
            onClick={() => act({ action: "delete", reason })}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Delete per policy
          </Button>
        </div>
      )}
      {fail && (
        <p role="alert" className="mt-3 text-small text-over">
          {fail}
        </p>
      )}
    </div>
  );
}
