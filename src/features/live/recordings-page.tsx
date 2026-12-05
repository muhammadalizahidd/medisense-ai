"use client";

import { Paged } from "@/components/ui/table-pager";
import { AudioLines, Lock, PlayCircle, Search, ShieldCheck, Trash2, Video } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { Avatar } from "@/components/ui/premium";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { api, useResource } from "@/lib/live/client";
import { type RecordingDto, type RecordingPlayback } from "@/lib/live/telehealth";
import { relativeTime, shortDate, slotLabel } from "@/lib/live/time";
import { EmptyNote, ErrorNote, LiveBadge, Skeleton } from "./bits";
import { TextField } from "./form-bits";

const minutes = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

type Status = "" | RecordingDto["status"];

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

/**
 * Telehealth recordings (section 12), kept simple: a search, a status switch and one row per
 * recording. Each opens with the player first; the transcript, access log and the Clinical Lead's
 * controls sit under "More details". Review is purpose-limited, with no download and every view
 * logged.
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
  const [status, setStatus] = useState<Status>("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
    setVisit(new URLSearchParams(window.location.search).get("visit"));
  }, []);
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  const all = data?.recordings ?? [];
  const one = visit ? all.filter((r) => r.visitId === visit) : [];
  const query = q.trim().toLowerCase();
  const shown = (one.length ? one : all)
    .filter(
      (r) =>
        (!query || `${r.patient} ${r.therapist} ${r.discipline}`.toLowerCase().includes(query)) &&
        (!status || r.status === status),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  const selected = all.find((r) => r.id === open) ?? null;

  return (
    <>
      {!embedded && (
        <PageHeader
          eyebrow="Telehealth"
          title="Recordings"
          description="Recorded only with the patient's consent. No downloads; every review is logged."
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
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-10 min-w-48 flex-1 items-center gap-2 rounded-full border border-border-strong bg-surface px-4 focus-within:border-accent focus-within:shadow-focus">
              <Search className="size-4 text-ink-500" aria-hidden="true" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search patient or therapist"
                aria-label="Search recordings"
                className="min-w-0 flex-1 border-0 bg-transparent text-small outline-none focus-visible:shadow-none"
              />
            </label>
            <Segmented<Status>
              label="Status"
              value={status}
              onChange={setStatus}
              options={[
                { id: "", label: "All" },
                { id: "Available", label: "Available" },
                { id: "Access Restricted", label: "Restricted" },
              ]}
            />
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
          {shown.length === 0 ? (
            <EmptyNote title="No recordings match.">Try another search or status.</EmptyNote>
          ) : (
            <Paged key={`${visit}|${query}|${status}`} rows={shown} noun="recordings">
              {(page) => (
                <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-lift">
                  {page.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setOpen(r.id)}
                        className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent-tint/40"
                      >
                        <span className="relative flex-none">
                          <Avatar name={r.patient} size={40} kind="patient" />
                          <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-accent-fill text-on-accent ring-2 ring-surface">
                            <PlayCircle className="size-3" aria-hidden="true" />
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-ink-900">
                            {r.patient}
                          </span>
                          <span className="block truncate text-caption text-ink-500">
                            {r.at ? shortDate(r.at) : "Recording"} · {minutes(r.durationSec)}
                            {r.discipline ? ` · ${r.discipline}` : ""}
                          </span>
                        </span>
                        <Tag tone={statusTone(r.status)}>{r.status}</Tag>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Paged>
          )}
        </div>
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
                {selected.at ? slotLabel(selected.at) : "Recording"} ·{" "}
                {minutes(selected.durationSec)}
              </span>
              <Tag tone={selected.consent.recording ? "healthy" : "outline"}>
                Recording consent {selected.consent.recording ? "given" : "not given"}
              </Tag>
              <Tag tone={selected.consent.transcription ? "healthy" : "outline"}>
                Transcription {selected.consent.transcription ? "consented" : "not consented"}
              </Tag>
              <Link
                href={`/therapist/sessions/${selected.visitId}`}
                className="text-caption font-semibold text-accent"
              >
                Open visit
              </Link>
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
  // Writing a reason of your own opens only when asked for.
  const [own, setOwn] = useState(false);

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
  if (r.deleted)
    return (
      <p className="text-small text-ink-700">
        Deleted {relativeTime(r.deleted.at)} by {r.deleted.byName}: {r.deleted.reason}.
      </p>
    );
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      {playing ? (
        <>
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
              playsInline
              controlsList="nodownload"
              onContextMenu={(e) => e.preventDefault()}
              className="aspect-video w-full rounded-card bg-call-stage"
            />
          ) : playing.audio ? (
            <div className="flex flex-col gap-3 rounded-card bg-call-stage p-4 text-call-ink">
              <p className="flex items-center gap-2 text-small">
                <AudioLines className="size-4" aria-hidden="true" /> Audio ·{" "}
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
            <p className="text-small text-ink-500">No media is stored for this recording.</p>
          )}
          <p className="flex items-center gap-1.5 text-caption text-ink-500">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            This review is logged with your purpose. Download is disabled.
          </p>
        </>
      ) : (
        <>
          <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-card bg-call-stage text-call-ink">
            <PlayCircle className="size-14 opacity-80" strokeWidth={1.25} aria-hidden="true" />
            <span className="absolute top-3 left-3 rounded-full bg-call-tile px-2.5 py-1 text-caption">
              {minutes(r.durationSec)}
            </span>
          </div>
          {viewable ? (
            <div className="flex flex-col gap-2">
              <p className="text-small font-semibold text-ink-900">Why are you watching?</p>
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
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-accent-fill px-3.5 text-small font-semibold text-on-accent transition-colors hover:bg-accent-fill-hover disabled:opacity-50"
                  >
                    <PlayCircle className="size-4" aria-hidden="true" />
                    {q}
                  </button>
                ))}
                {!own && (
                  <button
                    type="button"
                    onClick={() => setOwn(true)}
                    className="inline-flex h-9 cursor-pointer items-center rounded-full border border-border-strong px-3.5 text-small font-semibold text-ink-700 hover:text-accent"
                  >
                    Another reason
                  </button>
                )}
              </div>
              {own && (
                <div className="flex flex-wrap items-end gap-2">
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
                    <PlayCircle className="size-4" aria-hidden="true" />
                    Watch
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-small text-ink-500">
              {r.status === "Processing"
                ? "Still processing. Refresh in a moment."
                : r.status === "Access Restricted"
                  ? "Access is restricted by the Clinical Lead."
                  : "Not available."}
            </p>
          )}
        </>
      )}
      {fail && (
        <p role="alert" className="text-small text-over">
          {fail}
        </p>
      )}

      {/* Everything else stays one tap away rather than crowding the player. */}
      <details className="rounded-card border border-border bg-surface">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-small font-semibold text-ink-900">
          More details
          <span className="text-caption font-normal text-ink-500">
            {viewsOf(r)} {viewsOf(r) === 1 ? "review" : "reviews"} logged
          </span>
        </summary>
        <div className="flex flex-col gap-4 border-t border-border px-4 py-4 text-small">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-700">
            <span className="flex items-center gap-2">
              <Avatar name={r.therapist} size={24} />
              {r.therapist}
              {r.discipline ? ` · ${r.discipline}` : ""}
            </span>
            {r.hasVideo && (
              <span className="flex items-center gap-1.5">
                <Video className="size-4 text-ink-500" aria-hidden="true" /> Video and sound
              </span>
            )}
            {r.retentionUntil && (
              <span className="text-ink-500">
                Review for deletion {shortDate(r.retentionUntil)}
              </span>
            )}
          </p>
          {r.transcript.length > 0 && (
            <div>
              <h3 className="mb-2 label-caps text-ink-500">Transcript (consented)</h3>
              <ol className="flex max-h-56 flex-col gap-2 overflow-y-auto rounded-card bg-sunken p-3">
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
              <p className="text-ink-500">Not viewed yet.</p>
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
          {r.canManage && (
            <div className="flex flex-wrap items-end gap-2 border-t border-border pt-4">
              <Button
                size="sm"
                disabled={busy}
                onClick={() => act({ action: "restrict", on: r.status !== "Access Restricted" })}
              >
                <Lock className="size-3.5" aria-hidden="true" />
                {r.status === "Access Restricted" ? "Restore access" : "Restrict access"}
              </Button>
              <div className="min-w-52 flex-1">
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
        </div>
      </details>
    </div>
  );
}
