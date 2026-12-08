"use client";

import { Mic, MicOff, Pause, Play, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import type { AssessDto } from "@/lib/live/assess";
import { when } from "../ops-bits";
import type { Post } from "../assess-workspace";
import type { AssessmentRecorder } from "./use-assessment-recorder";

export const clock = (sec: number) =>
  `${Math.floor(sec / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(sec % 60)
    .toString()
    .padStart(2, "0")}`;

/**
 * Always visible while the assessment is under way, so nobody in the room is ever unsure whether
 * their voice is being recorded. It also says plainly when it is not, and why.
 */
export function RecordingBar({ a, rec }: { a: AssessDto; rec: AssessmentRecorder }) {
  const r = a.recording && !a.recording.deleted ? a.recording : null;
  const agreed = a.recordingConsent === "Obtained";
  const started = Boolean(a.startedAt) || a.status !== "Requested";
  const live = r?.status === "recording" || r?.status === "paused";
  // Recording was left running when the page was closed: only ending it makes sense now.
  const orphaned = live && !rec.capturing;
  if (a.mode === "Telehealth")
    return a.canEdit && started ? (
      <section
        aria-label="Telehealth recording"
        className="rounded-card border border-border bg-surface px-4 py-2.5"
      >
        <RoomCard a={a} compact />
      </section>
    ) : null;
  if (!a.canEdit && !live) return null;
  if (!started && !r && !a.canEdit) return null;

  return (
    <section
      aria-label="Voice recording"
      role="status"
      className={
        live
          ? "flex flex-wrap items-center gap-3 rounded-card border border-over bg-over-bg px-4 py-2.5"
          : "flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-2.5"
      }
    >
      {live ? (
        <>
          <span
            aria-hidden="true"
            className={
              r?.status === "recording"
                ? "size-2.5 animate-pulse rounded-full bg-over-dot"
                : "size-2.5 rounded-full bg-ink-400"
            }
          />
          <span className="text-small font-semibold text-ink-900">
            {r?.status === "paused" ? "Recording paused" : "Recording"}{" "}
            <span className="font-mono">{clock(rec.elapsed)}</span>
          </span>
          {rec.waiting > 0 && (
            <span className="text-caption text-ink-700">Some audio is not saved yet</span>
          )}
          {orphaned && (
            <span className="text-caption text-ink-700">
              This browser lost the microphone. End the recording to keep what was saved.
            </span>
          )}
          <span className="ml-auto flex items-center gap-2">
            {a.canEdit && !orphaned && r?.status === "recording" && (
              <Button size="sm" disabled={rec.busy} onClick={rec.pause}>
                <Pause className="size-3.5" aria-hidden="true" /> Pause
              </Button>
            )}
            {a.canEdit && !orphaned && r?.status === "paused" && (
              <Button size="sm" disabled={rec.busy} onClick={rec.resume}>
                <Play className="size-3.5" aria-hidden="true" /> Resume
              </Button>
            )}
            {a.canEdit && (
              <Button size="sm" disabled={rec.busy} onClick={rec.stop}>
                <Square className="size-3.5" aria-hidden="true" /> End recording
              </Button>
            )}
          </span>
        </>
      ) : r?.status === "stopped" ? (
        <>
          <Mic className="size-4 text-ink-500" aria-hidden="true" />
          <span className="text-small text-ink-900">
            Recording saved · <span className="font-mono">{clock(r.durationSec)}</span> · Saved to
            the patient record
          </span>
        </>
      ) : agreed && started ? (
        <>
          <Mic className="size-4 text-ink-500" aria-hidden="true" />
          <span className="text-small text-ink-700">
            Voice recording agreed. It starts when you start the assessment.
          </span>
          {a.canEdit && (
            <Button className="ml-auto" size="sm" disabled={rec.busy} onClick={rec.start}>
              <Mic className="size-3.5" aria-hidden="true" /> Start recording
            </Button>
          )}
        </>
      ) : (
        <>
          <MicOff className="size-4 text-ink-500" aria-hidden="true" />
          <span className="text-small text-ink-700">
            Not recording.{" "}
            {a.recordingConsent === "Declined"
              ? "Voice recording was declined."
              : "Voice recording has not been agreed."}
          </span>
        </>
      )}
      {rec.problem && <p className="w-full text-caption font-semibold text-over">{rec.problem}</p>}
    </section>
  );
}

/** Step 4: play the saved audio, see who has played it, and (for a Clinical Lead) delete it. */
export function RecordingPanel({
  a,
  canDelete,
  post,
}: {
  a: AssessDto;
  canDelete: boolean;
  post?: Post;
}) {
  const r = a.recording;
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  if (a.mode === "Telehealth" && a.room)
    return (
      <section className="rounded-card border border-border bg-surface p-5">
        <RoomCard a={a} post={post} />
      </section>
    );
  if (!r) return null;
  if (r.deleted)
    return (
      <p className="rounded-card border border-border bg-sunken px-5 py-3 text-small text-ink-700">
        The voice recording was deleted by {r.deleted.byName}, {when(r.deleted.at)}:{" "}
        {r.deleted.reason}
      </p>
    );
  const src = `/api/care/assessments/${a.id}/recording?purpose=${encodeURIComponent("Review in the assessment")}`;
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Mic className="size-4 text-ink-500" aria-hidden="true" />
        <h3 className="text-section text-ink-900">Voice recording</h3>
        <Tag tone="outline">
          <span className="font-mono">{clock(r.durationSec)}</span>
        </Tag>
        {r.retentionUntil && (
          <span className="text-caption text-ink-500">Kept until {when(r.retentionUntil)}</span>
        )}
      </div>
      {r.status !== "stopped" ? (
        <p className="mt-2 text-small text-ink-700">End the recording to play it back.</p>
      ) : r.canPlay ? (
        <div className="mt-3 flex flex-col gap-3">
          {playing ? (
            <audio controls autoPlay src={src} className="w-full">
              <track kind="captions" />
            </audio>
          ) : (
            <Button className="self-start" size="sm" onClick={() => setPlaying(true)}>
              <Play className="size-3.5" aria-hidden="true" /> Play recording
            </Button>
          )}
          {r.accessLog.length > 0 && (
            <ul className="divide-y divide-border rounded-control border border-border text-caption">
              {r.accessLog.map((l, i) => (
                <li key={i} className="flex flex-wrap gap-x-3 px-3 py-1.5 text-ink-700">
                  <span className="font-semibold text-ink-900">{l.action}</span>
                  <span>{l.byName}</span>
                  <span className="text-ink-500">{l.purpose}</span>
                  <span className="ml-auto text-ink-500">{when(l.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="mt-2 text-small text-ink-700">
          A recording exists. Only the assessing therapist and a Clinical Lead can play it.
        </p>
      )}
      {canDelete && r.status === "stopped" && (
        <div className="mt-4 border-t border-border pt-3">
          {asking ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Why delete the recording"
                placeholder="Why is it being deleted?"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="h-9 min-w-60 flex-1 rounded-control border border-border-strong px-2 text-small"
              />
              <Button
                size="sm"
                variant="danger"
                disabled={reason.trim().length < 5}
                onClick={async () => {
                  const res = await fetch(`/api/care/assessments/${a.id}/recording`, {
                    method: "DELETE",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ reason }),
                  });
                  if (res.ok) window.location.reload();
                  else
                    setError(
                      ((await res.json().catch(() => ({}))) as { error?: string }).error ??
                        "It could not be deleted.",
                    );
                }}
              >
                Delete for good
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setAsking(true)}>
              <Trash2 className="size-3.5" aria-hidden="true" /> Delete recording
            </Button>
          )}
          {error && <p className="mt-2 text-caption text-over">{error}</p>}
        </div>
      )}
    </section>
  );
}

/**
 * Telehealth visits are recorded by the room, so the assessment shows that recording's status
 * instead of starting a second one. Linking ties the room's recording to this assessment.
 */
export function RoomCard({ a, post, compact }: { a: AssessDto; post?: Post; compact?: boolean }) {
  const room = a.room;
  const href = "/telehealth/recordings";
  if (!room)
    return (
      <p className="text-small text-ink-700">
        This is a telehealth visit, so the video room records it, with the patient&apos;s agreement.
        No room has been opened for this patient yet; the voice recorder is not used.
      </p>
    );
  const recorded = room.recordingStatus === "Available" || room.recordingStatus === "Processing";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Mic className="size-4 text-ink-500" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-small text-ink-700">
        <p className="font-semibold text-ink-900">Recorded in the telehealth room</p>
        <p>
          Room {room.state.toLowerCase()} since {when(room.at)}.{" "}
          {room.consentGiven
            ? recorded
              ? `Recording ${room.recordingStatus.toLowerCase()}, ${clock(room.durationSec)}.`
              : `Recording: ${room.recordingStatus.toLowerCase()}.`
            : "The patient has not agreed to recording in the room, so nothing is recorded."}
        </p>
      </div>
      {room.linked ? (
        <Tag tone="outline">Linked to this assessment</Tag>
      ) : (
        a.canEdit &&
        post &&
        !compact && (
          <Button size="sm" onClick={() => post({ type: "linkroom" }, "Room recording linked")}>
            Link this recording
          </Button>
        )
      )}
      <a href={href} className="text-small font-semibold text-accent hover:underline">
        Open recordings
      </a>
    </div>
  );
}
