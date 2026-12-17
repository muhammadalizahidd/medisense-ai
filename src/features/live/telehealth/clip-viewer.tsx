"use client";

import {
  FilePlus,
  Lock,
  Maximize,
  MicOff,
  Pause,
  Play,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Avatar } from "@/components/ui/premium";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import { clipLength, type ClipDto, type TeleRow } from "@/lib/live/telehealth-hub";
import { timeOfDay } from "@/lib/live/time";
import { TextArea } from "../form-bits";
import { dayText, Figure, firstName, Pairs } from "./parts";

const SPEEDS = [0.5, 1, 1.5, 2];
const label = "label-caps mb-2 text-ink-500";

/**
 * A clip over the page. Playback is simulated on the drawn stage; every open is written to the
 * clip's view log, and there is no download.
 */
export function ClipViewer({
  patient,
  rows,
  clipId,
  onSelect,
  onClose,
  onChanged,
}: {
  patient: TeleRow;
  /** This patient's calls, for the strip and for Prev and Next. */
  rows: TeleRow[];
  clipId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const clips = rows.flatMap((r) => r.clips);
  const index = clips.findIndex((c) => c.id === clipId);
  const clip = clips[index];
  if (!clip) return null;
  const visit = rows.find((r) => r.visitId === clip.visitId) ?? patient;
  return (
    <Viewer
      key={clip.id}
      clip={clip}
      visit={visit}
      clips={clips}
      index={index}
      onSelect={onSelect}
      onClose={onClose}
      onChanged={onChanged}
    />
  );
}

function Viewer({
  clip,
  visit,
  clips,
  index,
  onSelect,
  onClose,
  onChanged,
}: {
  clip: ClipDto;
  visit: TeleRow;
  clips: ClipDto[];
  index: number;
  onSelect: (id: string) => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const seen = useRef(false);

  async function act(body: Record<string, unknown>, done?: string) {
    setBusy(true);
    try {
      await api(`/api/telehealth/${clip.visitId}/hub`, { body: { ...body, clipId: clip.id } });
      if (done) toast(done);
      onChanged();
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", { tone: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    void act({ action: "clip-view" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one view per opening
  }, []);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setTime((v) => Math.min(clip.durationSec, v + 0.25 * speed)), 250);
    return () => clearInterval(t);
  }, [playing, speed, clip.durationSec]);
  const running = playing && time < clip.durationSec;

  const go = (step: number) => {
    const next = clips[(index + step + clips.length) % clips.length];
    if (next) onSelect(next.id);
  };

  return (
    <Dialog
      title={clip.title}
      size="xl"
      description={`${visit.patient} · ${visit.program} · ${visit.visitLabel} · ${dayText(visit.start)} · recorded ${timeOfDay(clip.recordedAt)} by ${clip.byName}`}
      actions={
        <>
          <Button size="sm" disabled={clips.length < 2} onClick={() => go(-1)}>
            ‹ Prev clip
          </Button>
          <Button size="sm" disabled={clips.length < 2} onClick={() => go(1)}>
            Next clip ›
          </Button>
        </>
      }
      footer={
        <>
          <p className="flex items-center gap-2 text-small text-ink-500">
            <MicOff className="size-4" aria-hidden="true" />
            The call was not recorded · only this clip
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setRemoving(true)}>
              <Trash2 className="size-4 text-over" aria-hidden="true" />
              Delete clip
            </Button>
            <Button onClick={() => setEditing(clip.comment)}>Edit comment</Button>
            <Button
              variant="primary"
              disabled={busy || clip.inNote}
              onClick={() => void act({ action: "clip-note" }, "Added to the note")}
            >
              <FilePlus className="size-4" aria-hidden="true" />
              {clip.inNote ? "Added to note" : "Add to note"}
            </Button>
          </div>
        </>
      }
      onRequestClose={onClose}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <div ref={stage} className="relative overflow-hidden rounded-card bg-call-stage">
            <div className="aspect-video">
              <Figure />
            </div>
            <div className="absolute top-3 left-3 flex flex-wrap gap-2 text-caption font-semibold text-call-ink">
              <span className="rounded-full bg-call-tile px-3 py-1">
                {clip.goalCode} · {clip.goalTitle}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-call-tile px-3 py-1">
                <Lock className="size-3" aria-hidden="true" />
                Clinical record · view only
              </span>
            </div>
            <div className="flex flex-col gap-2 bg-call-tile px-4 py-3 text-call-ink">
              {clip.markers.length > 0 && (
                <div className="relative h-6">
                  {clip.markers.map((m) => (
                    <button
                      key={m.label}
                      type="button"
                      onClick={() => setTime(m.at)}
                      style={{ left: `${(m.at / clip.durationSec) * 100}%` }}
                      className="absolute -translate-x-1/2 cursor-pointer rounded-tag bg-accent-fill px-2 py-0.5 text-caption whitespace-nowrap text-on-accent"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  aria-label={running ? "Pause" : "Play"}
                  onClick={() => {
                    if (time >= clip.durationSec) setTime(0);
                    setPlaying(!running);
                  }}
                  className="flex size-9 cursor-pointer items-center justify-center rounded-full bg-call-stage"
                >
                  {running ? <Pause className="size-4" /> : <Play className="size-4" />}
                </button>
                <span className="text-small tabular-nums">
                  {clipLength(time)} / {clipLength(clip.durationSec)}
                </span>
                <input
                  type="range"
                  aria-label="Timeline"
                  min={0}
                  max={clip.durationSec}
                  step={0.25}
                  value={time}
                  onChange={(e) => setTime(Number(e.target.value))}
                  className="min-w-32 flex-1 accent-(--color-accent-fill)"
                />
                <button
                  type="button"
                  aria-label={`Speed ${speed} times`}
                  onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1)}
                  className="cursor-pointer text-small font-semibold"
                >
                  {speed}×
                </button>
                <button
                  type="button"
                  aria-label={volume ? "Mute" : "Unmute"}
                  onClick={() => setVolume(!volume)}
                  className="cursor-pointer"
                >
                  {volume ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
                </button>
                <button
                  type="button"
                  aria-label="Full screen"
                  onClick={() => void stage.current?.requestFullscreen?.()}
                  className="cursor-pointer"
                >
                  <Maximize className="size-4" />
                </button>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface p-3 text-small text-ink-500">
            <span>{firstName(visit.patient)}&rsquo;s clips</span>
            {clips.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-current={c.id === clip.id}
                onClick={() => onSelect(c.id)}
                className={cn(
                  "w-32 cursor-pointer overflow-hidden rounded-control border-2 bg-call-stage text-left",
                  c.id === clip.id ? "border-accent-fill" : "border-transparent",
                )}
              >
                <span className="block aspect-video">
                  <Figure />
                </span>
                <span className="block truncate px-2 py-1 text-caption text-call-ink">
                  {c.goalCode} · {clipLength(c.durationSec)}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <section>
            <h3 className={label}>Goal</h3>
            <div className="rounded-card border border-border bg-surface p-3">
              <p className="text-small font-semibold text-ink-900">
                {clip.goalCode} · {clip.goalTitle}
              </p>
              {clip.target && (
                <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Baseline", clip.baseline],
                    ["This session", clip.result || "Not scored"],
                    ["Target", clip.target],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-control bg-sunken p-2">
                      <p className="label-caps text-ink-500">{k}</p>
                      <p className="text-small font-bold text-ink-900">{v}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
          <section>
            <h3 className={label}>Therapist comment</h3>
            {editing === null ? (
              <p className="rounded-card border border-border bg-surface p-3 text-small text-ink-900">
                {clip.comment || <span className="text-ink-500">No comment yet.</span>}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <TextArea label="Comment" value={editing} onChange={setEditing} rows={4} />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy}
                    onClick={async () => {
                      if (await act({ action: "clip-comment", text: editing }, "Comment saved"))
                        setEditing(null);
                    }}
                  >
                    Save comment
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </section>
          <section>
            <h3 className={label}>Consent</h3>
            <Pairs
              rows={[
                ["Given by", visit.consentBy],
                ["How", visit.consentHow || "recorded"],
                ["When", visit.consentAt ? dayText(visit.consentAt) : ""],
                ["Covers", "short clips for their care"],
              ]}
            />
          </section>
          <section>
            <h3 className={label}>Who can watch · viewed by</h3>
            <ul className="flex flex-col gap-2 text-small">
              {[...clip.views]
                .reverse()
                .slice(0, 5)
                .map((v) => (
                  <li key={v.at} className="flex items-center gap-2">
                    <Avatar name={v.byName} size={28} />
                    <span className="min-w-0 flex-1 truncate text-ink-900">
                      {v.byName} · {v.role}
                    </span>
                    <span className="text-caption text-ink-500">
                      {dayText(v.at)} · {timeOfDay(v.at)}
                    </span>
                  </li>
                ))}
            </ul>
            <p className="mt-2 text-small text-ink-500">
              Treating clinicians only · download is off
            </p>
          </section>
        </div>
      </div>
      {removing && (
        <ConfirmDialog
          title="Delete this clip?"
          confirmLabel="Delete clip"
          danger
          busy={busy}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            if (await act({ action: "clip-delete" }, "Clip deleted")) onClose();
          }}
        >
          It is removed from the clinical record. The deletion is logged with your name.
        </ConfirmDialog>
      )}
    </Dialog>
  );
}
