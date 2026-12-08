"use client";

import { Mic, MicOff, Pause, Play, Square } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import type { RecordingDto } from "@/lib/live/assess";
import type { SessionFull } from "@/lib/live/sessions";
import { AudioPlayer } from "./audio-player";
import { clock } from "./assessment/recording-bar";
import { useAssessmentRecorder } from "./assessment/use-assessment-recorder";
import { when } from "./ops-bits";

export const sessionAudioUrl = (id: string, purpose: string) =>
  `/api/care/sessions/${id}/recording?purpose=${encodeURIComponent(purpose)}`;

/**
 * The session's voice recording. It starts by itself once the clinician has checked in with the
 * recording left on, stays visible to everyone in the room, and ends with the session.
 */
export function SessionRecorder({ p, reload }: { p: SessionFull; reload: () => void }) {
  const endpoint = `/api/care/sessions/${p.id}/recording`;
  const r = p.recording && !p.recording.deleted ? p.recording : null;
  const rec = useAssessmentRecorder({
    id: p.id,
    recording: p.recording,
    onChange: reload,
    endpoint,
  });
  const live = p.attendance === "In Progress";
  const tried = useRef(false);

  // Recording is on by default: start as soon as the check-in agreed to it, once per visit to the page.
  useEffect(() => {
    if (tried.current || !p.canEdit || !live || !p.recordingConsent || r) return;
    tried.current = true;
    void rec.start();
  }, [p.canEdit, live, p.recordingConsent, r, rec]);

  // The session ended on the server, so hand over the last part of audio from this browser.
  useEffect(() => {
    if (r?.status === "stopped" && rec.capturing) void rec.finish();
  }, [r?.status, rec]);

  if (p.mode === "Telehealth" || (!p.canEdit && !p.recording)) return null;
  const active = r?.status === "recording" || r?.status === "paused";
  const orphaned = active && !rec.capturing;

  if (r?.status === "stopped") return <SessionAudio id={p.id} recording={r} />;
  if (!live && !r) return null;
  return (
    <section
      aria-label="Voice recording"
      role="status"
      className={
        active
          ? "mt-2 flex flex-wrap items-center gap-3 rounded-card border border-over bg-over-bg px-4 py-2.5"
          : "mt-2 flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-2.5"
      }
    >
      {active ? (
        <>
          <Mic
            aria-hidden="true"
            className={
              r?.status === "recording" ? "size-4 animate-pulse text-over" : "size-4 text-ink-500"
            }
          />
          <span className="text-small font-semibold text-ink-900">
            {r?.status === "paused" ? "Recording paused" : "Recording this session"}{" "}
            <span className="font-mono">{clock(rec.elapsed)}</span>
          </span>
          {rec.waiting > 0 && (
            <span className="text-caption text-ink-700">Some audio is not saved yet</span>
          )}
          {orphaned && (
            <span className="text-caption text-ink-700">
              This browser lost the microphone. End the session to keep what was saved.
            </span>
          )}
          <span className="ml-auto flex items-center gap-2">
            {!orphaned && r?.status === "recording" && (
              <Button size="sm" disabled={rec.busy} onClick={rec.pause}>
                <Pause className="size-3.5" aria-hidden="true" /> Pause
              </Button>
            )}
            {!orphaned && r?.status === "paused" && (
              <Button size="sm" disabled={rec.busy} onClick={rec.resume}>
                <Play className="size-3.5" aria-hidden="true" /> Resume
              </Button>
            )}
            <Button size="sm" disabled={rec.busy} onClick={rec.stop}>
              <Square className="size-3.5" aria-hidden="true" /> Stop
            </Button>
          </span>
        </>
      ) : (
        <>
          <MicOff className="size-4 text-ink-500" aria-hidden="true" />
          <span className="text-small text-ink-700">
            {rec.problem
              ? rec.problem
              : p.recordingConsent
                ? "Starting the recording…"
                : "Not recording. It was switched off at check-in."}
          </span>
          {p.recordingConsent && !rec.busy && (
            <Button className="ml-auto" size="sm" onClick={rec.start}>
              <Mic className="size-3.5" aria-hidden="true" /> Start recording
            </Button>
          )}
        </>
      )}
    </section>
  );
}

/**
 * A finished recording with its length and a play button. Used on the session and in Progress, so
 * the audio is found wherever the session is being reviewed. Each play is written to the access log.
 */
export function SessionAudio({
  id,
  recording,
  purpose = "Review of the session",
  compact,
}: {
  id: string;
  recording: RecordingDto;
  purpose?: string;
  compact?: boolean;
}) {
  if (recording.deleted)
    return (
      <p className="text-caption text-ink-500">
        Recording deleted by {recording.deleted.byName}, {when(recording.deleted.at)}.
      </p>
    );
  return (
    <section
      aria-label="Session recording"
      className={
        compact
          ? "flex flex-col gap-2"
          : "mt-2 flex flex-col gap-2 rounded-card border border-border bg-surface px-4 py-3"
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <Mic className="size-4 text-ink-500" aria-hidden="true" />
        <span className="text-small font-semibold text-ink-900">Session recording</span>
        <Tag tone="outline">
          <span className="font-mono">{clock(recording.durationSec)}</span>
        </Tag>
        {recording.status === "stopped" ? (
          recording.canPlay ? null : (
            <span className="ml-auto text-caption text-ink-500">
              Only the treating clinician and a Clinical Lead can play it
            </span>
          )
        ) : (
          <span className="ml-auto text-caption text-ink-500">Still recording</span>
        )}
      </div>
      {recording.status === "stopped" && recording.canPlay && (
        <AudioPlayer src={sessionAudioUrl(id, purpose)} />
      )}
    </section>
  );
}
