"use client";

import { ArrowRight, Check, Circle, CloudOff, Mic, Pause, Play, Square, Video } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AiOnly, useAiText } from "@/components/ai/ai-switch";
import { AiDraft, Signature } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { Sheet, inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { api, useResource } from "@/lib/live/client";
import { gasLevels, goalProgress, type GasLevel } from "@/lib/live/ot-flow";
import { safetyStates, type SessionFull } from "@/lib/live/sessions";
import { GAS_UNIT, type PlanFullDto, type PlanSessionRow } from "@/lib/live/tplan";
import { cn } from "@/lib/cn";
import { ErrorNote } from "../bits";
import { th, td } from "../funding-bits";
import { dayOnly, ops, when } from "../ops-bits";
import { Lab, Pills, Tick, UCard, goodNote, note } from "./bits";
import { useUnified } from "./context";
import { applySessionAction } from "./session-optimistic";
import { useQueued } from "./use-queued";
import { useOnline, useOutbox } from "@/lib/live/outbox";

const gasLabel = (v: number) => (v > 0 ? `+${v}` : String(v));

const attendanceTone = (s: string) =>
  s === "Completed" || s === "Partially Completed"
    ? "healthy"
    : s === "In Progress" || s === "Arrived"
      ? "live"
      : s === "No Show" || s === "Safety Stop"
        ? "over"
        : s === "Cancelled"
          ? "neutral"
          : "outline";

/**
 * The plan goals a session rates and how to refresh the plan after a change. The assessment's
 * Sessions tab and the standalone session page both provide it, so they share one window.
 */
export const SessionPlan = createContext<{ goals: PlanFullDto["goals"]; reload: () => void }>({
  goals: [],
  reload: () => undefined,
});

export function SessionsTab() {
  const { plan, sessions, go, reloadPlan } = useUnified();
  const [open, setOpen] = useState<string | null>(null);

  if (!plan)
    return (
      <p className={note}>
        Sessions come from the treatment plan.{" "}
        <button
          type="button"
          className="cursor-pointer font-semibold text-accent hover:underline"
          onClick={() => go("plan")}
        >
          Go to the plan
        </button>
      </p>
    );
  const left = Math.max(0, (plan.ot.sessions ?? 0) - plan.booked);
  return (
    <div className="flex flex-col gap-4">
      <UCard
        title="Treatment sessions"
        sub={`${plan.ot.sessions ?? 0} planned · ${plan.booked} booked · ${sessions.filter((s) => ["Completed", "Partially Completed"].includes(s.attendance)).length} done`}
        action={
          left > 0 && (
            <Button size="sm" variant="secondary" onClick={() => go("plan", "pl-book")}>
              Book {left} more
            </Button>
          )
        }
      >
        {sessions.length ? (
          <div className="overflow-x-auto rounded-control border border-border">
            <table className="w-full text-small">
              <thead className="bg-sunken">
                <tr>
                  <th className={th}>#</th>
                  <th className={th}>When</th>
                  <th className={th}>Status</th>
                  <th className={th}>Note</th>
                  <th className={th}>Recording</th>
                  <th className={th}>Goal ratings</th>
                  <th className={th}>
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s, i) => (
                  <tr key={s.id} className="border-t border-border">
                    <td className={cn(td, "text-ink-500 tabular-nums")}>{i + 1}</td>
                    <td className={td}>
                      {when(s.start)}
                      <span className="block text-caption text-ink-500">{s.modality}</span>
                    </td>
                    <td className={td}>
                      <Tag tone={attendanceTone(s.attendance)}>
                        {s.attendance === "No Show" ? "Did not attend" : s.attendance}
                      </Tag>
                    </td>
                    <td className={cn(td, "text-ink-700")}>{s.record}</td>
                    <td className={cn(td, "text-ink-700")}>{s.recording}</td>
                    <td className={cn(td, "tabular-nums")}>
                      {Object.keys(s.gas).length
                        ? Object.entries(s.gas)
                            .map(
                              ([gid, v]) =>
                                `${plan.goals.findIndex((g) => g.id === gid) + 1}: ${gasLabel(v)}`,
                            )
                            .join(" · ")
                        : "–"}
                    </td>
                    <td className={cn(td, "text-right")}>
                      <Button
                        size="sm"
                        variant={s.attendance === "In Progress" ? "primary" : "secondary"}
                        onClick={() => setOpen(s.id)}
                      >
                        {["Confirmed", "Arrived", "In Progress"].includes(s.attendance) ||
                        s.attendance === "Scheduled"
                          ? "Open"
                          : "View"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-card border border-dashed border-border-strong p-6 text-center text-small text-ink-700">
            No sessions booked yet.{" "}
            <button
              type="button"
              className="cursor-pointer font-semibold text-accent hover:underline"
              onClick={() => go("plan", "pl-book")}
            >
              Book them from the plan
            </button>
          </p>
        )}
      </UCard>
      {open && (
        <SessionPlan.Provider value={{ goals: plan.goals, reload: reloadPlan }}>
          <SessionSheet
            id={open}
            row={sessions.find((s) => s.id === open) ?? null}
            onClose={() => setOpen(null)}
          />
        </SessionPlan.Provider>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ one session */

type PostFn = (body: unknown, ok: string) => Promise<boolean>;
export type StepId = "checkin" | "record" | "note" | "goals";

const ENDED = ["Completed", "Partially Completed", "Safety Stop", "No Show", "Cancelled"];

/** Session changes that can wait on the device while offline; signing always needs the server. */
const offlineSession = new Set(["attendee", "check-in", "end", "note", "intervention"]);

const sessionLabel: Record<string, string> = {
  attendee: "Recording agreement",
  "check-in": "Check-in",
  end: "End of session",
  note: "Session note",
  intervention: "Goal rating",
};

/**
 * One session as the window shows it: every change applies at once and is sent in order, or kept
 * on this device while offline. Signing the note needs the server's checks, so it waits for a
 * connection instead.
 */
export function useSessionRecord(id: string, onChange: () => void) {
  const url = `/api/care/sessions/${id}`;
  const { data, error, loading, reload } = useResource<{ session: SessionFull }>(
    url,
    (e) => e.type === "care",
  );
  const q = useQueued(url, data?.session ?? null, applySessionAction, reload);
  const { run } = q;
  const post: PostFn = async (body, ok) => {
    const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    const type = typeof b.type === "string" ? b.type : "";
    if (!offlineSession.has(type) || b.sign === true) {
      const res = await ops(url, body, ok);
      reload();
      onChange();
      return Boolean(res);
    }
    const goal =
      b.intervention && typeof b.intervention === "object" && "goalIds" in b.intervention
        ? String((b.intervention.goalIds as unknown[])[0] ?? "")
        : "";
    const r = await run(body, {
      label: sessionLabel[type] ?? "Session change",
      ok,
      // Only the latest note text and the latest rating per goal need to go.
      merge: type === "note" ? "note" : type === "intervention" ? `gas:${goal}` : undefined,
    });
    onChange();
    return r !== null;
  };
  return { s: q.view, error, loading, reload, post };
}

/** Says when session changes are waiting on this device for the connection. */
export function WaitingNote() {
  const box = useOutbox();
  const n = box.offline ? box.entries.length : 0;
  return (
    <p role="status" className="mb-3 flex min-h-5 items-center gap-1.5 text-caption text-ink-500">
      {n > 0 && (
        <>
          <CloudOff className="size-3.5" aria-hidden="true" />
          Offline · {n} change{n === 1 ? "" : "s"} kept on this device, saved when you&apos;re back
          online.
        </>
      )}
    </p>
  );
}

/** Where a session stands decides the step it opens on. */
export function stepFor(s: SessionFull): StepId {
  const signed = s.record === "Signed" || s.record === "Amended";
  if (!s.identity && !ENDED.includes(s.attendance)) return "checkin";
  if (!ENDED.includes(s.attendance)) return "record";
  if (!signed && s.note.subjective.trim().length < 3) return "note";
  return "goals";
}

function SessionSheet({
  id,
  row,
  onClose,
}: {
  id: string;
  row: PlanSessionRow | null;
  onClose: () => void;
}) {
  const { reload: reloadPlan } = useContext(SessionPlan);
  const { s, error, loading, reload, post } = useSessionRecord(id, reloadPlan);
  const [picked, setPicked] = useState<StepId | null>(null);
  return (
    <Sheet
      title={s ? `Session · ${dayOnly(s.start)}` : "Session"}
      description={s ? `${s.participant} · ${s.mode} · ${s.ref}` : undefined}
      onClose={onClose}
      size="xl"
      fluid
      tall
    >
      {error && !s ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !s ? (
        <div
          className="h-96 animate-pulse rounded-card bg-sunken"
          aria-label="Loading the session"
        />
      ) : (
        <>
          <WaitingNote />
          <SessionSteps
            s={s}
            step={picked ?? stepFor(s)}
            go={setPicked}
            post={post}
            recording={row?.recording ?? "Off"}
            onRecording={() => {
              reload();
              reloadPlan();
            }}
          />
        </>
      )}
    </Sheet>
  );
}

export function SessionSteps({
  s,
  step,
  go,
  post,
  recording,
  onRecording,
}: {
  s: SessionFull;
  step: StepId;
  go: (next: StepId | null) => void;
  post: PostFn;
  recording: string;
  onRecording: () => void;
}) {
  const ended = ENDED.includes(s.attendance);
  const signed = s.record === "Signed" || s.record === "Amended";
  // The note as last saved here, so the next step doesn't wait for the session to reload.
  const [saved, setSaved] = useState<string | null>(null);
  const text = saved ?? s.note.subjective;
  const steps: { id: StepId; label: string; done: boolean; open: boolean }[] = [
    { id: "checkin", label: "Check in", done: Boolean(s.identity), open: true },
    { id: "record", label: "Record", done: ended, open: Boolean(s.identity) || ended },
    {
      id: "note",
      label: "Note",
      done: signed || text.trim().length >= 3,
      open: ended,
    },
    { id: "goals", label: "Goals", done: signed, open: ended },
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-small text-ink-700">
        <Tag tone={attendanceTone(s.attendance)}>
          {s.attendance === "No Show" ? "Did not attend" : s.attendance}
        </Tag>
        {when(s.start)}
      </div>
      <ol
        role="tablist"
        aria-label="Session steps"
        className="grid grid-cols-2 gap-2 md:grid-cols-4"
      >
        {steps.map((x, i) => {
          const on = x.id === step;
          return (
            <li key={x.id} className="flex">
              <button
                type="button"
                role="tab"
                aria-selected={on}
                disabled={!x.open}
                onClick={() => go(x.id)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-card border px-4 py-3 text-left transition-colors duration-(--duration-fast) disabled:cursor-not-allowed disabled:opacity-55",
                  on
                    ? "border-accent bg-accent-tint"
                    : "border-border bg-surface hover:enabled:bg-sunken",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-8 flex-none items-center justify-center rounded-full text-small font-semibold",
                    x.done
                      ? "bg-healthy-bg text-healthy"
                      : on
                        ? "bg-accent-fill text-on-accent"
                        : "bg-sunken text-ink-700",
                  )}
                >
                  {x.done ? <Check className="size-4" /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-caption text-ink-500">Step {i + 1}</span>
                  <span className={cn("block text-section", on ? "text-accent" : "text-ink-900")}>
                    {x.label}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div role="tabpanel" aria-label={steps.find((x) => x.id === step)?.label}>
        {step === "checkin" && <CheckIn s={s} post={post} go={go} />}
        {step === "record" && (
          <RecordStep s={s} status={recording} onChange={onRecording} post={post} go={go} />
        )}
        {step === "note" && <NoteStep s={s} post={post} go={go} onSaved={setSaved} />}
        {step === "goals" && <GoalsStep s={s} text={text} post={post} go={go} />}
      </div>
    </div>
  );
}

/** One calm panel per step, centred at a readable width. */
function Panel({
  title,
  sub,
  children,
  wide = false,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section
      className={cn(
        "mx-auto w-full rounded-card border border-border bg-surface p-6 md:p-8",
        wide ? "max-w-5xl" : "max-w-2xl",
      )}
    >
      <h3 className="type-display text-h2 text-ink-900">{title}</h3>
      {sub && <p className="mt-1 text-body text-ink-700">{sub}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ 1. check in */

function CheckIn({
  s,
  post,
  go,
}: {
  s: SessionFull;
  post: PostFn;
  go: (n: StepId | null) => void;
}) {
  const [here, setHere] = useState(false);
  const [safety, setSafety] = useState<string>("Clear");
  const [agrees, setAgrees] = useState(false);
  const [busy, setBusy] = useState(false);
  if (s.identity)
    return (
      <Panel title="Checked in">
        <p className={goodNote}>
          Checked in by {s.identity.by} at {when(s.identity.at)}. Safety:{" "}
          {s.safety.status.toLowerCase()}.
        </p>
        {s.attendance === "In Progress" && (
          <div className="mt-6 flex justify-end">
            <Button variant="primary" onClick={() => go("record")}>
              Go to recording <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </Panel>
    );
  if (!s.canEdit)
    return (
      <Panel title="Check in">
        <p className={note}>Only the treating therapist can start this session.</p>
      </Panel>
    );
  return (
    <Panel title={`Start ${s.participant}'s session`} sub="A quick check before you begin.">
      <Tick on={here} onChange={setHere}>
        {s.participant} is here, and I&apos;ve confirmed who they are and where we are
      </Tick>
      <Tick on={agrees} onChange={setAgrees}>
        {s.participant} agrees to this session being recorded
      </Tick>
      <Lab>Safety today</Lab>
      <Pills
        label="Safety today"
        options={safetyStates}
        value={safety}
        onChange={(v) => setSafety(v as string)}
      />
      <div className="mt-6 flex justify-end">
        <Button
          variant="primary"
          disabled={!here || !safety || busy}
          onClick={async () => {
            setBusy(true);
            if (agrees) await consent(s, post);
            const ok = await post(
              {
                type: "check-in",
                identity: true,
                location: true,
                safety,
                safetyDetail: safety === "Clear" ? "" : "Raised at check-in",
                notes: "",
              },
              "Session started",
            );
            setBusy(false);
            if (ok) go(null);
          }}
        >
          Start session <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </Panel>
  );
}

/** The participant's agreement to recording, on the record the session already holds for them. */
const consent = (s: SessionFull, post: PostFn) =>
  post(
    {
      type: "attendee",
      attendee: {
        name: s.attendees.find((a) => a.role === "Participant")?.name ?? "Participant",
        role: "Participant",
        present: true,
        authority: "Self",
        recordingConsent: "Given",
      },
    },
    "Recording agreed",
  );

/* ------------------------------------------------------------------ 2. record and end */

/**
 * Records an in-person session's audio in the browser and uploads it in small pieces while it
 * runs, so a dropped connection loses at most a few seconds. Starts only after everyone present
 * has agreed; the server checks the same rule. Ending the session stops and saves it first.
 */
function RecordStep({
  s,
  status,
  onChange,
  post,
  go,
}: {
  s: SessionFull;
  status: string;
  onChange: () => void;
  post: PostFn;
  go: (n: StepId | null) => void;
}) {
  const rec = useRef<MediaRecorder | null>(null);
  const seq = useRef(0);
  const started = useRef(0);
  const uploads = useRef<Promise<unknown>>(Promise.resolve());
  const [state, setState] = useState(status);
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  /** This browser holds the microphone for the recording. */
  const [mine, setMine] = useState(false);
  const live = state === "Recording" || state === "Paused";
  const url = `/api/care/sessions/${s.id}/ot-recording`;
  const present = s.attendees.filter((a) => a.present);
  const allAgree = present.length > 0 && present.every((a) => a.recordingConsent === "Given");
  const running = s.attendance === "In Progress";
  const tele = s.mode === "Telehealth";

  useEffect(() => {
    if (state !== "Recording") return;
    const t = setInterval(() => setSecs(Math.round((Date.now() - started.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, [state]);
  useEffect(
    () => () => {
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const call = async (body: unknown) => {
    try {
      const r = await api<{ status: string }>(url, { body });
      setState(r.status);
      onChange();
      return true;
    } catch (e) {
      toast("Recording", { tone: "error", detail: e instanceof Error ? e.message : "" });
      return false;
    }
  };

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast("The microphone isn't available", {
        tone: "error",
        detail: "Allow microphone access in the browser.",
      });
      return;
    }
    if (!(await call({ action: "start" }))) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const mime =
      ["audio/webm;codecs=opus", "audio/webm", "audio/ogg", "audio/mp4"].find((m) =>
        MediaRecorder.isTypeSupported(m),
      ) ?? "";
    const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    seq.current = 0;
    started.current = Date.now();
    setSecs(0);
    r.ondataavailable = (ev) => {
      if (!ev.data.size) return;
      const n = seq.current++;
      const blob = ev.data;
      uploads.current = uploads.current.then(() =>
        fetch(url, {
          method: "PUT",
          headers: { "content-type": blob.type || "audio/webm", "x-seq": String(n) },
          body: blob,
        }).catch(() => toast("A piece of the recording didn't upload", { tone: "warning" })),
      );
    };
    r.start(10_000);
    rec.current = r;
    setMine(true);
  };

  const stop = async () => {
    const r = rec.current;
    if (r && r.state !== "inactive") {
      await new Promise<void>((done) => {
        r.addEventListener("stop", () => done(), { once: true });
        r.stop();
      });
      r.stream.getTracks().forEach((t) => t.stop());
    }
    await uploads.current;
    rec.current = null;
    setMine(false);
    return call({
      action: "stop",
      durationSec: mine ? Math.max(0, Math.round((Date.now() - started.current) / 1000)) : 0,
    });
  };

  const end = async () => {
    setBusy(true);
    if (live && !(await stop())) {
      setBusy(false);
      return;
    }
    const ok = await post(
      {
        type: "end",
        disposition: "Continue",
        note: "",
        partial: false,
        remaining: "",
        followUps: [{ type: "None", note: "" }],
        docMinutes: 10,
      },
      "Session ended",
    );
    setBusy(false);
    if (ok) go("note");
  };

  const mm = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  const canRecord = running && allAgree && s.canEdit && !tele;

  return (
    <Panel title={running ? "Session in progress" : "Recording"}>
      <div className="flex flex-col items-center gap-5 py-4 text-center">
        {tele ? (
          <p className={note}>
            <Video className="mr-1 inline size-4 align-text-bottom" aria-hidden="true" />
            Video sessions are recorded from the video room, with everyone&apos;s consent.
          </p>
        ) : state === "Available" ? (
          <div className="flex w-full flex-col gap-2">
            <p className="text-small font-semibold text-healthy">Recording saved</p>
            <audio controls controlsList="nodownload" preload="none" src={url} className="w-full" />
            <p className="text-caption text-ink-500">
              Audio only, never downloadable. Each playback is logged.
            </p>
          </div>
        ) : (
          <>
            <button
              type="button"
              aria-label={live ? "Stop and save the recording" : "Start recording"}
              disabled={live ? busy : !canRecord || busy}
              onClick={live ? () => void stop() : () => void start()}
              className={cn(
                "flex size-40 cursor-pointer items-center justify-center rounded-full transition-[background-color,transform] duration-(--duration-fast) active:scale-[0.97] disabled:cursor-not-allowed",
                live
                  ? "bg-over text-on-accent ring-12 ring-over-bg"
                  : canRecord
                    ? "bg-accent-fill text-on-accent ring-12 ring-accent-tint hover:bg-accent-fill-hover"
                    : "bg-sunken text-ink-500",
              )}
            >
              {live ? (
                <Square className="size-12 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="size-16" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
            <div role="status" aria-live="polite" className="min-h-14">
              {state === "Recording" ? (
                <>
                  <p className="type-display text-h2 text-ink-900 tabular-nums">{mm}</p>
                  <p className="flex items-center justify-center gap-1.5 text-small text-over">
                    <Circle className="size-2 fill-current" aria-hidden="true" /> Recording · tap to
                    stop and save
                  </p>
                </>
              ) : state === "Paused" ? (
                <p className="text-small text-ink-700">Paused · tap to stop and save</p>
              ) : !running ? (
                <p className="text-small text-ink-500">Check in first to record.</p>
              ) : !allAgree ? (
                <p className="text-small text-ink-700">
                  Recording needs {s.participant}&apos;s agreement.{" "}
                  <button
                    type="button"
                    className="cursor-pointer font-semibold text-accent hover:underline"
                    onClick={() => void consent(s, post)}
                  >
                    {s.participant} agrees
                  </button>
                </p>
              ) : (
                <p className="text-small text-ink-700">
                  Tap to start recording. Audio only, and optional.
                </p>
              )}
            </div>
            {live && mine && (
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  if (state === "Recording") {
                    rec.current?.pause();
                    await call({ action: "pause" });
                  } else if (await call({ action: "resume" })) rec.current?.resume();
                }}
              >
                {state === "Recording" ? (
                  <>
                    <Pause className="size-4" aria-hidden="true" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="size-4" aria-hidden="true" /> Resume
                  </>
                )}
              </Button>
            )}
          </>
        )}
      </div>
      {running && s.canEdit && (
        <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-5">
          <p className="text-caption text-ink-500">
            {live ? "Ending the session stops and saves the recording." : "Done with the visit?"}
          </p>
          <Button variant="primary" disabled={busy} onClick={end}>
            End session <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      )}
      {ENDED.includes(s.attendance) && (
        <div className="mt-6 flex justify-end border-t border-border pt-5">
          <Button variant="primary" onClick={() => go("note")}>
            Write the note <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ 3. note */

function NoteStep({
  s,
  post,
  go,
  onSaved,
}: {
  s: SessionFull;
  post: PostFn;
  go: (n: StepId | null) => void;
  onSaved: (text: string) => void;
}) {
  const [text, setText] = useState(s.note.subjective);
  const [busy, setBusy] = useState(false);
  const signed = s.record === "Signed" || s.record === "Amended";
  if (signed)
    return (
      <Panel title="Session note">
        <p className="text-body whitespace-pre-line text-ink-900">
          {[s.note.subjective, s.note.objective, s.note.assessment, s.note.plan]
            .filter(Boolean)
            .join("\n\n") || "–"}
        </p>
        {s.note.signedAt && (
          <div className="mt-5">
            <Signature name={s.note.by} when={when(s.note.signedAt)} label="Note signed" />
          </div>
        )}
      </Panel>
    );
  const save = async () => {
    setBusy(true);
    const ok = await post(
      {
        type: "note",
        subjective: text,
        objective: "",
        assessment: "",
        plan: "",
        forPatient: "",
        sign: false,
        single: true,
      },
      "Note saved",
    );
    if (ok) onSaved(text);
    setBusy(false);
    return ok;
  };
  return (
    <Panel
      title="Session note"
      sub="What you did, what you saw and what the patient said. Patients never see clinical notes."
    >
      <textarea
        aria-label="Session note"
        placeholder="Write the session note…"
        disabled={!s.canEdit}
        className={cn(inputClass, "h-auto min-h-72 py-3 text-body leading-relaxed")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {s.canEdit && (
        <div className="mt-5 flex items-center justify-end gap-2">
          <Button variant="ghost" disabled={busy || text.trim().length < 3} onClick={save}>
            Save draft
          </Button>
          <Button
            variant="primary"
            disabled={busy || text.trim().length < 3}
            onClick={async () => {
              if (await save()) go("goals");
            }}
          >
            Next: rate the goals <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ 4. goals */

type Suggestion = { goalId: string; level: GasLevel | null; reason: string };

function levelOf(s: SessionFull, goalId: string) {
  const rec = s.interventions.find((x) => x.unit === GAS_UNIT && x.goalIds.includes(goalId));
  return rec && /^-?[0-2]$/.test(rec.result) ? (Number(rec.result) as GasLevel) : null;
}

/**
 * How each plan goal moved this session. AI can read the note and suggest a rating per goal; the
 * therapist picks every rating, and signing writes them into the plan's progress.
 */
function GoalsStep({
  s,
  text,
  post,
  go,
}: {
  s: SessionFull;
  text: string;
  post: PostFn;
  go: (n: StepId | null) => void;
}) {
  const plan = useContext(SessionPlan);
  const online = useOnline();
  const [ai, setAi] = useState<Suggestion[] | null>(null);
  const [thinking, setThinking] = useState(false);
  const [busy, setBusy] = useState(false);
  const aiText = useAiText();
  const signed = s.record === "Signed" || s.record === "Amended";
  const locked = signed || !s.canEdit;
  const goals = plan.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const rated = goals.filter((g) => levelOf(s, g.id) !== null).length;
  const terms = gasLevels.map((l) => goalProgress[l]);

  const rate = (g: (typeof goals)[number], n: GasLevel) => {
    const rec = s.interventions.find((x) => x.unit === GAS_UNIT && x.goalIds.includes(g.id));
    return post(
      {
        type: "intervention",
        intervention: {
          // A rating made offline has a placeholder id until the server gives it a real one.
          id: rec?.id.startsWith("local-") ? undefined : rec?.id,
          activity: `Goal attainment: ${g.title}`.slice(0, 160),
          goalIds: [g.id],
          minutes: null,
          dose: { sets: "", reps: "", duration: "", resistance: "" },
          resultType: "Ordinal",
          result: String(n),
          unit: GAS_UNIT,
          method: "Goal attainment scaling",
          support: "",
          response: n >= 0 ? "Improved" : n === -1 ? "No Change" : "Limited",
          narrative: g.gas[String(n) as keyof typeof g.gas] || goalProgress[n],
          source: "Observed",
          adverse: "No",
          adverseDetail: "",
        },
      },
      "Goal rated",
    );
  };
  const suggest = async () => {
    setThinking(true);
    try {
      const res = await api<{ suggestions: Suggestion[] }>(
        `/api/care/sessions/${s.id}/goal-progress`,
        { method: "POST", body: { text } },
      );
      setAi(res.suggestions);
    } catch (e) {
      toast("No suggestion", { tone: "error", detail: e instanceof Error ? e.message : "" });
    }
    setThinking(false);
  };
  const sign = async () => {
    setBusy(true);
    await post(
      {
        type: "note",
        subjective: text,
        objective: "",
        assessment: "",
        plan: "",
        forPatient: "",
        sign: true,
        single: true,
      },
      "Session signed · progress updated",
    );
    setBusy(false);
  };

  return (
    <Panel
      wide
      title="How did each goal go?"
      sub="The goals set at the assessment. Rate the difference this session made."
    >
      {!locked && text.trim().length >= 10 && (
        <AiOnly>
          <div className="mb-5 flex justify-end">
            <Button size="sm" variant="secondary" disabled={thinking} onClick={suggest}>
              {aiText("Suggest from the note")}
            </Button>
          </div>
        </AiOnly>
      )}
      {(thinking || ai) && (
        <AiDraft
          className="mb-5"
          label="AI goal progress"
          suggestionsOnly
          generating={thinking}
          meta="From your note. Pick each rating yourself."
        >
          {ai && (
            <ul className="flex flex-col gap-2 text-small text-ink-900">
              {goals.map((g, i) => {
                const x = ai.find((y) => y.goalId === g.id);
                if (!x) return null;
                return (
                  <li key={g.id} className="flex flex-wrap items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <strong className="font-semibold">
                        {i + 1}. {x.level === null ? "Not in the note" : goalProgress[x.level]}
                      </strong>{" "}
                      <span className="text-ink-700">{x.reason}</span>
                    </span>
                    {!locked && x.level !== null && levelOf(s, g.id) !== x.level && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => x.level !== null && void rate(g, x.level)}
                      >
                        Use
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </AiDraft>
      )}
      {goals.length ? (
        <ol className="flex flex-col gap-3">
          {goals.map((g, i) => {
            const v = levelOf(s, g.id);
            return (
              <li key={g.id} className="rounded-card border border-border p-5">
                <p className="text-caption text-ink-500">Goal {i + 1}</p>
                <p className="mt-0.5 mb-3 text-section text-ink-900">{g.title}</p>
                <Pills
                  label={`${g.title} progress`}
                  options={terms}
                  value={v === null ? "" : goalProgress[v]}
                  disabled={locked}
                  onChange={(t) => {
                    const n = gasLevels.find((l) => goalProgress[l] === t);
                    if (n !== undefined) void rate(g, n);
                  }}
                />
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={note}>No treatment plan goals to rate for this visit. Sign the note below.</p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
        {signed ? (
          <>
            <p className="mr-auto text-small text-healthy">
              {goals.length ? "Signed. The ratings are in the plan\u2019s progress." : "Signed."}
            </p>
            {s.note.signedAt && (
              <Signature name={s.note.by} when={when(s.note.signedAt)} label="Session signed" />
            )}
          </>
        ) : s.canEdit ? (
          <>
            <span className="mr-auto text-caption text-ink-500">
              {goals.length ? `${rated} of ${goals.length} goals rated. ` : ""}
              {!online
                ? "Waiting for a connection to sign. Your note and ratings are kept on this device."
                : goals.length
                  ? "Signing locks the note and ratings and updates the progress."
                  : "Signing locks the note."}
            </span>
            {text.trim().length < 3 ? (
              <Button variant="secondary" onClick={() => go("note")}>
                Write the note first
              </Button>
            ) : (
              <Button variant="primary" disabled={busy || !online} onClick={sign}>
                <Check className="size-4" aria-hidden="true" /> Sign the session
              </Button>
            )}
          </>
        ) : null}
      </div>
    </Panel>
  );
}
