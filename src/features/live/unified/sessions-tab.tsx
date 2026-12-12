"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
  CloudOff,
  Pause,
  Play,
  Square,
  Triangle,
  TriangleAlert,
  Video,
} from "lucide-react";
import { MicrophoneIcon } from "@phosphor-icons/react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AiOnly, useAiText } from "@/components/ai/ai-switch";
import { AiDraft, Signature } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { api, useResource } from "@/lib/live/client";
import { gasLevels, goalProgress, type GasLevel } from "@/lib/live/ot-flow";
import {
  attendanceTone as sessionTone,
  attendeeRoles,
  safetyStates,
  type SessionFull,
} from "@/lib/live/sessions";
import { timeOfDay } from "@/lib/live/time";
import { GAS_UNIT, type PlanFullDto, type PlanSessionRow } from "@/lib/live/tplan";
import { cn } from "@/lib/cn";
import { ops, when } from "../ops-bits";
import { Lab, Pills, goodNote, note } from "./bits";
import { applySessionAction } from "./session-optimistic";
import { useQueued } from "./use-queued";
import { useOnline, useOutbox } from "@/lib/live/outbox";

/**
 * The plan goals a session rates, the plan's sessions (for the rating before this one) and how to
 * refresh them after a change, provided by the session page.
 */
export const SessionPlan = createContext<{
  goals: PlanFullDto["goals"];
  sessions: PlanSessionRow[];
  reload: () => void;
}>({
  goals: [],
  sessions: [],
  reload: () => undefined,
});

const liveGoals = (goals: PlanFullDto["goals"]) =>
  goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));

/* ------------------------------------------------------------------ one session */

type PostFn = (body: unknown, ok: string) => Promise<boolean>;
export type StepId = "checkin" | "record" | "goals" | "note";

const ENDED = ["Completed", "Partially Completed", "Safety Stop", "No Show", "Cancelled"];

/** Session changes that can wait on the device while offline; signing always needs the server. */
const offlineSession = new Set(["attendee", "check-in", "safety", "end", "note", "intervention"]);

const sessionLabel: Record<string, string> = {
  attendee: "Recording agreement",
  "check-in": "Check-in",
  safety: "Safety check",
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
function WaitingNote() {
  const box = useOutbox();
  const n = box.offline ? box.entries.length : 0;
  return (
    <p role="status" className="flex items-center gap-1.5 text-caption text-ink-500 sm:ml-auto">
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

/** "In Progress" reads as "In progress". */
const sentence = (x: string) => x.charAt(0) + x.slice(1).toLowerCase();

const isSigned = (s: SessionFull) => s.record === "Signed" || s.record === "Amended";

function levelOf(s: SessionFull, goalId: string) {
  const rec = s.interventions.find((x) => x.unit === GAS_UNIT && x.goalIds.includes(goalId));
  return rec && /^-?[0-2]$/.test(rec.result) ? (Number(rec.result) as GasLevel) : null;
}

/** Where a session stands decides the step it opens on. */
export function stepFor(s: SessionFull): StepId {
  if (!s.identity && !ENDED.includes(s.attendance)) return "checkin";
  if (!ENDED.includes(s.attendance)) return "record";
  // A visit that didn't happen has no goals to rate; one already rated or written goes to the note.
  const begun =
    isSigned(s) ||
    ["No Show", "Cancelled"].includes(s.attendance) ||
    s.note.subjective.trim().length >= 3 ||
    s.interventions.some((x) => x.unit === GAS_UNIT);
  return begun ? "note" : "goals";
}

/** "Session 3 of 8", from the plan's own list. */
export function sessionNumber(id: string, sessions: PlanSessionRow[], planned: number | null) {
  const i = sessions.findIndex((x) => x.id === id);
  return i === -1 ? "" : `Session ${i + 1} of ${Math.max(planned ?? 0, sessions.length)}`;
}

export function SessionSteps({
  s,
  step,
  go,
  post,
  recording,
  onRecording,
  onFinished,
}: {
  s: SessionFull;
  step: StepId;
  go: (next: StepId | null) => void;
  post: PostFn;
  recording: string;
  onRecording: () => void;
  /** The session is signed, cancelled or missed: nothing is left to do here. */
  onFinished: () => void;
}) {
  const { goals } = useContext(SessionPlan);
  const ended = ENDED.includes(s.attendance);
  const signed = isSigned(s);
  // The note as typed here, so moving between steps never loses it.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? s.note.subjective;
  const live = liveGoals(goals);
  const rated = live.filter((g) => levelOf(s, g.id) !== null).length;
  const steps: { id: StepId; label: string; done: boolean; open: boolean; aside?: string }[] = [
    {
      id: "checkin",
      label: "Check in",
      done: Boolean(s.identity),
      open: true,
      aside: s.identity ? timeOfDay(s.identity.at) : undefined,
    },
    {
      id: "record",
      label: "Record",
      done: ended,
      open: Boolean(s.identity) || ended,
      aside: recording === "Available" ? "Saved" : ended ? "Skipped" : undefined,
    },
    {
      id: "goals",
      label: "Goals",
      done: signed || (live.length > 0 && rated === live.length),
      open: ended,
      aside: ended && live.length ? `${rated} of ${live.length}` : undefined,
    },
    {
      id: "note",
      label: "Note & sign",
      done: signed,
      open: ended,
      aside: signed ? "Signed" : undefined,
    },
  ];
  const ready = ended && !signed && text.trim().length >= 3;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-small text-ink-700">
        {ready ? (
          <Tag tone="watch">Ready to sign</Tag>
        ) : (
          <Tag tone={sessionTone[s.attendance]}>
            {s.attendance === "No Show" ? "Did not attend" : sentence(s.attendance)}
          </Tag>
        )}
        <span>
          {when(s.start)} – {timeOfDay(s.end)} · {s.therapist}
        </span>
        {s.risks.map((r) => (
          <span
            key={r}
            className="inline-flex items-start gap-1.5 rounded-tag bg-over-bg px-2 py-1 text-caption font-semibold text-over"
          >
            <TriangleAlert className="mt-px size-3.5 flex-none" aria-hidden="true" /> {r}
          </span>
        ))}
        <WaitingNote />
      </div>
      <ol
        role="tablist"
        aria-label="Session steps"
        className="grid grid-cols-2 gap-2.5 md:grid-cols-4"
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
                  "flex w-full cursor-pointer items-center gap-3 rounded-card border px-4 py-3 text-left transition-colors duration-(--duration-fast) disabled:cursor-not-allowed max-sm:px-3",
                  on
                    ? "border-accent-fill bg-accent-tint"
                    : "border-border bg-surface hover:enabled:bg-sunken",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-8 flex-none items-center justify-center rounded-full text-small font-semibold",
                    x.done
                      ? "bg-accent-tint text-accent"
                      : on
                        ? "text-accent"
                        : "bg-sunken text-ink-500",
                  )}
                >
                  {x.done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-caption text-ink-500">Step {i + 1}</span>
                  <span
                    className={cn(
                      "block text-section font-medium",
                      on ? "text-accent" : "text-ink-900",
                    )}
                  >
                    {x.label}
                  </span>
                </span>
                {x.aside && (
                  <span className="flex-none text-caption text-ink-500 tabular-nums max-lg:hidden">
                    {x.aside}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
      <div role="tabpanel" aria-label={steps.find((x) => x.id === step)?.label}>
        {step === "checkin" && <CheckIn s={s} post={post} go={go} onFinished={onFinished} />}
        {/* Kept in place while another step is open, so a running recording isn't cut off. */}
        {(step === "record" || s.attendance === "In Progress") && (
          <div hidden={step !== "record"}>
            <RecordStep s={s} status={recording} onChange={onRecording} post={post} go={go} />
          </div>
        )}
        {step === "goals" && <GoalsStep s={s} text={text} post={post} go={go} />}
        {step === "note" && (
          <NoteStep
            s={s}
            text={text}
            onText={setDraft}
            post={post}
            go={go}
            onFinished={onFinished}
          />
        )}
      </div>
    </div>
  );
}

/** One calm panel per step, centred at a readable width, with its actions along the bottom. */
function Panel({
  title,
  sub,
  children,
  hint,
  back,
  actions,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
  /** A quiet line beside the actions: what pressing them does. */
  hint?: ReactNode;
  /** An action at the bottom left. */
  back?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="mx-auto w-full max-w-4xl rounded-card border border-border bg-surface p-6 max-sm:p-4 md:p-8">
      <h3 className="text-h2 font-bold text-ink-900">{title}</h3>
      {sub && <p className="mt-1 text-small text-ink-700">{sub}</p>}
      <div className="mt-5">{children}</div>
      {(hint || actions) && (
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
          {back}
          <div className="min-w-0 flex-1 basis-60 text-caption text-ink-500">{hint}</div>
          {actions}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ 1. check in */

const RECORD_YES = "Yes, recording allowed";
const MISSED = { "Did not attend": "no-show", Cancelled: "cancel" } as const;
type Missed = keyof typeof MISSED;
const isMissed = (x: string): x is Missed => x in MISSED;

function CheckIn({
  s,
  post,
  go,
  onFinished,
}: {
  s: SessionFull;
  post: PostFn;
  go: (n: StepId | null) => void;
  onFinished: () => void;
}) {
  // Once checked in, the same form edits what was saved, until the note is signed.
  const saved = s.identity;
  const company = s.attendees.filter((a) => a.present && a.role !== "Participant");
  const agreed =
    s.attendees.some((a) => a.role === "Participant" && a.recordingConsent === "Given") &&
    company.every((a) => a.recordingConsent === "Given");
  const [attendance, setAttendance] = useState(saved ? "Attended" : "");
  const [reason, setReason] = useState("");
  const [others, setOthers] = useState<string[]>(() => company.map((a) => a.role));
  const [safety, setSafety] = useState<string>(saved ? s.safety.status : "Clear");
  const [detail, setDetail] = useState(saved ? s.safety.detail : "");
  // On unless switched off: the therapist turns it off when anyone says no.
  const [agrees, setAgrees] = useState(saved ? agreed : true);
  const [busy, setBusy] = useState(false);
  const online = useOnline();
  const first = firstName(s);
  if (!saved && ENDED.includes(s.attendance))
    return (
      <Panel title={s.attendance === "No Show" ? "Did not attend" : s.attendance}>
        <p className={note}>{s.outcomeReason || "This session didn't go ahead."}</p>
      </Panel>
    );
  if (saved && (isSigned(s) || !s.canEdit))
    return (
      <Panel title="Checked in">
        <p className={goodNote}>
          Checked in by {saved.by} at {when(saved.at)}. Safety: {s.safety.status.toLowerCase()}.
          Recording {agreed ? "agreed" : "not agreed"}.
        </p>
      </Panel>
    );
  if (!s.canEdit)
    return (
      <Panel title="Check in">
        <p className={note}>Only the treating therapist can start this session.</p>
      </Panel>
    );

  const safetyDetail = safety === "Clear" ? "" : detail.trim() || "Raised at check-in";
  const safetyChanged =
    safety !== s.safety.status || (safety !== "Clear" && detail.trim() !== s.safety.detail.trim());
  const changed =
    agrees !== agreed ||
    safetyChanged ||
    [...others].sort().join() !==
      company
        .map((a) => a.role)
        .sort()
        .join();

  const missed = isMissed(attendance) ? attendance : null;
  /** Saves who is present and what each person said about recording; only what changed is sent. */
  const savePeople = async () => {
    for (const role of attendeeRoles) {
      const known = s.attendees.find((a) => a.role === role);
      const present = role === "Participant" || others.includes(role);
      const was = known?.recordingConsent ?? "Not asked";
      const consent =
        agrees && present
          ? "Given"
          : was === "Given"
            ? "Refused"
            : (was as "Not asked" | "Refused");
      if ((known?.present ?? false) === present && was === consent) continue;
      const ok = await post(
        {
          type: "attendee",
          attendee: {
            name: known?.name ?? role,
            role,
            present,
            authority: known?.authority ?? (role === "Participant" ? "Self" : ""),
            recordingConsent: consent,
          },
        },
        "",
      );
      if (!ok) return false;
    }
    return true;
  };
  const checkIn = async () => {
    setBusy(true);
    // Who is here goes first: the server checks everyone's recording consent against this list.
    if (!(await savePeople())) {
      setBusy(false);
      return;
    }
    const ok = await post(
      {
        type: "check-in",
        identity: true,
        location: true,
        safety,
        safetyDetail,
        notes: "",
        record: agrees,
      },
      "Checked in",
    );
    setBusy(false);
    if (ok) go(null);
  };
  const saveChanges = async () => {
    setBusy(true);
    let ok = await savePeople();
    if (ok && safetyChanged)
      ok = await post({ type: "safety", status: safety, detail: safetyDetail, action: "" }, "");
    setBusy(false);
    if (ok) toast("Check-in updated", { tone: "success" });
  };
  const finish = async () => {
    if (!missed) return;
    setBusy(true);
    const ok = await post(
      { type: MISSED[missed], reason: reason.trim() },
      missed === "Cancelled" ? "Session cancelled" : "Recorded as did not attend",
    );
    // Stays busy while the list opens, so the button can't be pressed twice.
    if (ok) onFinished();
    else setBusy(false);
  };

  return (
    <Panel
      title="Check in"
      sub={
        saved
          ? `Checked in at ${timeOfDay(saved.at)}. You can change this until you sign.`
          : "Confirm the visit before you start."
      }
      hint={
        saved
          ? changed
            ? "Save your changes before you go on."
            : undefined
          : missed && !online
            ? "Waiting for a connection to finish."
            : missed === "Did not attend"
              ? "Finance reviews the charge and scheduling contacts the patient. No note needed."
              : "If Cancelled or Did not attend, add a reason and finish. No note needed."
      }
      actions={
        saved ? (
          changed ? (
            <Button variant="primary" disabled={!safety || busy} onClick={saveChanges}>
              Save changes
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => go(s.attendance === "In Progress" ? "record" : "goals")}
            >
              Next: {s.attendance === "In Progress" ? "Record" : "Goals"}{" "}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          )
        ) : missed ? (
          <Button
            variant="primary"
            disabled={busy || !online || reason.trim().length < 3}
            onClick={finish}
          >
            Finish <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button variant="primary" disabled={!attendance || !safety || busy} onClick={checkIn}>
            Check in <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        )
      }
    >
      <Lab>Attendance</Lab>
      <Pills
        label="Attendance"
        options={saved ? ["Attended"] : ["Attended", "Cancelled", "Did not attend"]}
        value={attendance}
        onChange={(v) => !saved && setAttendance(v as string)}
      />
      {missed ? (
        <div className="mt-6">
          <Lab>Reason</Lab>
          <input
            className={inputClass}
            aria-label="Reason"
            placeholder="What happened"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      ) : (
        <>
          <p className="mt-2 text-caption text-ink-500">
            &ldquo;Attended&rdquo; confirms who {first} is and where you are.
          </p>
          <div className="mt-6 grid gap-x-3 gap-y-6 md:grid-cols-[17rem_1fr]">
            <div>
              <Lab>Start time</Lab>
              <ReadBox>{timeOfDay(saved?.at ?? s.start)}</ReadBox>
              <p className="mt-1.5 text-caption text-ink-500">
                {saved ? "Saved at check-in." : "Booked time. The real one saves at check-in."}
              </p>
            </div>
            <div>
              <Lab>Who is present</Lab>
              <Pills
                multi
                tick={false}
                label="Who is present"
                options={[first, ...attendeeRoles.filter((r) => r !== "Participant")]}
                value={[first, ...others]}
                onChange={(v) => setOthers([v].flat().filter((x) => x !== first))}
              />
            </div>
          </div>
          <div className="mt-6">
            <Lab>Safety check</Lab>
            <Pills
              label="Safety check"
              options={safetyStates}
              value={safety}
              onChange={(v) => setSafety(v as string)}
            />
            {(safety === "Concern / Precaution" || safety === "Unsafe to Proceed") && (
              <input
                className={cn(inputClass, "mt-3")}
                aria-label="Safety detail"
                placeholder="Add detail"
                maxLength={800}
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
              />
            )}
          </div>
          {s.risks.length > 0 && (
            <p className="mt-5 rounded-control border border-watch-dot/40 bg-watch-bg px-4 py-3 text-small text-watch">
              <strong className="font-semibold">Remember:</strong> {s.risks.join(" · ")}
            </p>
          )}
          <div className="mt-6">
            <Lab>Recording consent</Lab>
            <Pills
              label="Recording consent"
              options={[RECORD_YES, "No"]}
              value={agrees ? RECORD_YES : "No"}
              onChange={(v) => setAgrees(v === RECORD_YES)}
            />
            <p className="mt-2 text-caption text-ink-500">
              On by default. Choose &ldquo;No&rdquo; if anyone present doesn&apos;t agree, and
              nothing is recorded.
            </p>
          </div>
        </>
      )}
    </Panel>
  );
}

/** A saved value shown where the design has a field: it can't be typed into. */
function ReadBox({ children }: { children: ReactNode }) {
  return (
    <p className="flex min-h-11 items-center rounded-control border border-border bg-sunken px-3.5 py-2 text-small text-ink-900 tabular-nums">
      {children}
    </p>
  );
}

const firstName = (s: SessionFull) => s.participant.split(" ")[0] ?? s.participant;

/** The participant's agreement to recording, on the record the session already holds for them. */
const participantConsent = (s: SessionFull, post: PostFn) =>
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

/** Everyone in the room agrees: recording starts only when nobody present is left out. */
const everyoneAgrees = async (s: SessionFull, post: PostFn) => {
  for (const a of s.attendees)
    if (a.present && a.role !== "Participant" && a.recordingConsent !== "Given")
      await post({ type: "attendee", attendee: { ...a, recordingConsent: "Given" } }, "");
  await participantConsent(s, post);
};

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
  const [seen, setSeen] = useState(status);
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  /** This browser holds the microphone for the recording. */
  const [mine, setMine] = useState(false);
  // The saved status can arrive after the page; while this browser records, its own state leads.
  if (status !== seen) {
    setSeen(status);
    if (!mine) setState(status);
  }
  const live = state === "Recording" || state === "Paused";
  const url = `/api/care/sessions/${s.id}/ot-recording`;
  const present = s.attendees.filter((a) => a.present);
  const allAgree = present.length > 0 && present.every((a) => a.recordingConsent === "Given");
  const running = s.attendance === "In Progress";
  const tele = s.mode === "Telehealth";

  // Someone withdrew their agreement: the microphone stops at once (the server pauses it too).
  useEffect(() => {
    if (allAgree || rec.current?.state !== "recording") return;
    rec.current.pause();

    setState("Paused");
  }, [allAgree]);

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
    if (ok) go("goals");
  };

  const mm = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  const canRecord = running && allAgree && s.canEdit && !tele;

  const ended = ENDED.includes(s.attendance);
  const off = running && !tele && !live && !allAgree && state !== "Available";

  return (
    <Panel
      title="Record"
      sub="Optional. Only with the patient's consent."
      hint={
        running && s.canEdit
          ? live
            ? "Going on stops and saves the recording, and ends the visit."
            : "Going on ends the visit and saves the end time."
          : undefined
      }
      back={
        off &&
        s.canEdit && (
          <Button variant="ghost" className="-ml-4" onClick={() => void everyoneAgrees(s, post)}>
            <ArrowLeft className="size-4" aria-hidden="true" />{" "}
            {present.length > 1 ? "Everyone now agrees" : `${firstName(s)} now agrees`}
          </Button>
        )
      }
      actions={
        running && s.canEdit ? (
          <Button variant="primary" disabled={busy} onClick={end}>
            {allAgree || live || tele ? "Next: Goals" : "Skip to goals"}{" "}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        ) : ended ? (
          <Button variant="primary" onClick={() => go("goals")}>
            Next: Goals <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        ) : null
      }
    >
      {off && (
        <p className="rounded-card border border-over/40 bg-over-bg px-4 py-3 text-small text-over">
          <strong className="font-semibold">Recording is off.</strong>{" "}
          {present.length > 1 ? "Not everyone present has" : `${firstName(s)} hasn't`} agreed to
          recording today. Nothing will be recorded.
        </p>
      )}
      <div className="flex flex-col items-center gap-5 py-8 text-center">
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
                "flex size-38 cursor-pointer items-center justify-center rounded-full transition-[background-color,transform] duration-(--duration-fast) active:scale-[0.97] disabled:cursor-not-allowed",
                live
                  ? "bg-over text-on-accent ring-12 ring-over-bg"
                  : canRecord
                    ? "bg-accent-fill text-on-accent ring-12 ring-accent-tint hover:bg-accent-fill-hover"
                    : "bg-border-strong text-surface",
              )}
            >
              {live ? (
                <Square className="size-12 fill-current" aria-hidden="true" />
              ) : (
                <MicrophoneIcon className="size-16" weight="fill" aria-hidden="true" />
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
                <p className="text-small text-ink-700">
                  {allAgree
                    ? "Paused · tap to stop and save"
                    : "Paused: not everyone agrees · tap to stop and save"}
                </p>
              ) : ended ? (
                <p className="text-small text-ink-500">This session wasn&apos;t recorded.</p>
              ) : !running ? (
                <p className="text-small text-ink-500">Check in first to record.</p>
              ) : !allAgree ? (
                <p className="text-small text-ink-500">Recorder off: no consent</p>
              ) : (
                <p className="text-small text-ink-700">Tap to start recording.</p>
              )}
            </div>
            {live && mine && (
              <Button
                variant="soft"
                size="sm"
                disabled={state === "Paused" && !allAgree}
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
      {off && (
        <div className="rounded-card border border-border px-5 py-4">
          <p className="text-small font-semibold text-ink-900">If consent is Yes</p>
          <p className="mt-1 text-caption text-ink-700">
            The microphone turns on here, with start, pause, stop and a timer. Audio only, never
            downloadable, and each playback is logged.
          </p>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ 3. goals */

/** "3" and "/10" read as 3/10; "8" and "min" as 8 min. */
const withUnit = (value: string, unit: string) =>
  !value ? "–" : /^[/%]/.test(unit) ? `${value}${unit}` : `${value} ${unit}`.trim();

function Tile({
  label,
  value,
  look,
  trend = 0,
}: {
  label: string;
  value: string;
  look?: "today" | "target";
  /** Above zero is better than last session, below is worse. */
  trend?: number;
}) {
  return (
    <div
      className={cn(
        "rounded-control px-3.5 py-2.5",
        look === "today"
          ? "border-2 border-accent-fill bg-surface"
          : look === "target"
            ? "border-2 border-transparent bg-accent-tint"
            : "border-2 border-transparent bg-sunken",
      )}
    >
      <p className="text-label font-semibold tracking-[0.06em] text-ink-500 uppercase">{label}</p>
      <p className="mt-0.5 text-body font-semibold text-ink-900 tabular-nums">
        {value}
        {trend !== 0 && (
          <Triangle
            role="img"
            aria-label={trend > 0 ? "Better than last session" : "Worse than last session"}
            className={cn(
              "ml-1.5 inline size-3 fill-current align-baseline",
              trend < 0 && "rotate-180",
            )}
          />
        )}
      </p>
    </div>
  );
}

/** Saves how one goal moved this session, replacing an earlier rating of the same goal. */
const rateGoal = (s: SessionFull, post: PostFn, g: PlanFullDto["goals"][number], n: GasLevel) => {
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

/**
 * How each plan goal moved this session, beside where it started and where it is heading. The
 * therapist picks every rating; signing writes them into the plan's progress.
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
  const signed = isSigned(s);
  const locked = signed || !s.canEdit;
  const goals = liveGoals(plan.goals);
  const terms = gasLevels.map((l) => goalProgress[l]);
  const lastLevel = (goalId: string) => {
    const before = plan.sessions.filter((x) => x.id !== s.id && x.start < s.start);
    const level = before
      .sort((x, y) => x.start.localeCompare(y.start))
      .map((x) => x.gas[goalId])
      .filter((x) => x !== undefined)
      .at(-1);
    return gasLevels.find((l) => l === level) ?? null;
  };
  return (
    <Panel
      title="How did each goal go?"
      sub="The goals set at the assessment. Rate the difference this session made."
      hint={
        signed
          ? "Signed. The ratings are in the plan’s progress."
          : goals.length
            ? "Ratings go into the plan’s progress when you sign."
            : undefined
      }
      actions={
        <Button variant="primary" onClick={() => go("note")}>
          Next: Note <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      }
    >
      <GoalSuggestions s={s} text={text} post={post} />
      {goals.length ? (
        <ol className="flex flex-col gap-3">
          {goals.map((g, i) => {
            const v = levelOf(s, g.id);
            const last = lastLevel(g.id);
            return (
              <li key={g.id} className="rounded-card border border-border p-5 max-sm:p-4">
                <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span
                    aria-hidden="true"
                    className="flex size-8 flex-none items-center justify-center rounded-full bg-accent-fill text-caption font-semibold text-on-accent"
                  >
                    G{i + 1}
                  </span>
                  <h4 className="min-w-0 flex-1 text-section font-semibold text-ink-900">
                    {g.title}
                  </h4>
                  {g.context && <span className="text-caption text-ink-500">{g.context}</span>}
                </div>
                <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
                  <Tile label="Baseline" value={withUnit(g.baseline, g.unit)} />
                  <Tile label="Last session" value={last === null ? "–" : goalProgress[last]} />
                  <Tile
                    look="today"
                    label="Today"
                    value={v === null ? "Not rated" : goalProgress[v]}
                    trend={v === null || last === null ? 0 : v - last}
                  />
                  <Tile look="target" label="Target" value={withUnit(g.target, g.unit)} />
                </div>
                <Lab>Today&apos;s rating</Lab>
                <Pills
                  label={`${g.title} progress`}
                  options={terms}
                  value={v === null ? "" : goalProgress[v]}
                  disabled={locked}
                  onChange={(t) => {
                    const n = gasLevels.find((l) => goalProgress[l] === t);
                    if (n !== undefined) void rateGoal(s, post, g, n);
                  }}
                />
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={note}>
          No treatment plan goals to rate for this visit. Write and sign the note next.
        </p>
      )}
    </Panel>
  );
}

type Suggestion = { goalId: string; level: GasLevel | null; reason: string };

/** AI can read the note and suggest a rating per goal. It sets nothing until "Use" is pressed. */
function GoalSuggestions({ s, text, post }: { s: SessionFull; text: string; post: PostFn }) {
  const plan = useContext(SessionPlan);
  const aiText = useAiText();
  const [ai, setAi] = useState<Suggestion[] | null>(null);
  const [thinking, setThinking] = useState(false);
  const goals = liveGoals(plan.goals);
  const locked = isSigned(s) || !s.canEdit;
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
  if (locked || !goals.length || (text.trim().length < 10 && !ai)) return null;
  return (
    <div className="mb-5 flex flex-col gap-3">
      <AiOnly>
        <div>
          <Button size="sm" variant="soft" disabled={thinking} onClick={suggest}>
            {aiText("Suggest goal ratings from the note")}
          </Button>
        </div>
      </AiOnly>
      {(thinking || ai) && (
        <AiDraft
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
                        G{i + 1}. {x.level === null ? "Not in the note" : goalProgress[x.level]}
                      </strong>{" "}
                      <span className="text-ink-700">{x.reason}</span>
                    </span>
                    {x.level !== null && levelOf(s, g.id) !== x.level && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => x.level !== null && void rateGoal(s, post, g, x.level)}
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
    </div>
  );
}

/* ------------------------------------------------------------------ 4. note and sign */

function NoteStep({
  s,
  text,
  onText,
  post,
  go,
  onFinished,
}: {
  s: SessionFull;
  text: string;
  onText: (text: string) => void;
  post: PostFn;
  go: (n: StepId | null) => void;
  onFinished: () => void;
}) {
  const plan = useContext(SessionPlan);
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const goals = liveGoals(plan.goals);
  const rated = goals.filter((g) => levelOf(s, g.id) !== null).length;
  const written = text.trim().length >= 3;
  if (isSigned(s))
    return (
      <Panel
        title="Note & sign"
        hint={goals.length ? "Signed. The ratings are in the plan’s progress." : "Signed."}
      >
        <Lab>Session note</Lab>
        <p className="text-body whitespace-pre-line text-ink-900">
          {[s.note.subjective, s.note.objective, s.note.assessment, s.note.plan]
            .filter(Boolean)
            .join("\n\n") || "–"}
        </p>
        {s.note.signedAt && (
          <div className="mt-5">
            <Signature name={s.note.by} when={when(s.note.signedAt)} label="Session signed" />
          </div>
        )}
      </Panel>
    );
  const send = async (sign: boolean) => {
    setBusy(true);
    const ok = await post(
      {
        type: "note",
        subjective: text,
        objective: "",
        assessment: "",
        plan: "",
        forPatient: "",
        sign,
        single: true,
      },
      sign ? "Session signed · progress updated" : "Note saved",
    );
    if (ok && sign) onFinished();
    else setBusy(false);
  };
  const followUps = s.followUps
    .filter((x) => x.type !== "None")
    .map((x) => [x.type, x.note].filter(Boolean).join(": "))
    .join(" · ");
  const checks = [
    { ok: Boolean(s.identity), label: s.identity ? "Checked in" : "Not checked in" },
    ...(goals.length
      ? [
          {
            ok: rated === goals.length,
            label: `${rated} of ${goals.length} goals rated (optional)`,
          },
        ]
      : []),
    { ok: Boolean(s.actualEnd), label: s.actualEnd ? "End time saved" : "No end time" },
    { ok: written, label: written ? "Note written" : "Write the session note" },
  ];
  return (
    <Panel
      title="Note & sign"
      sub="Write the note, check it, then sign."
      hint={
        !s.canEdit
          ? undefined
          : !online
            ? "Waiting for a connection to sign. Your note and ratings are kept on this device."
            : goals.length
              ? "Signing locks the note and ratings and updates the progress."
              : "Signing locks the note."
      }
      actions={
        s.canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="soft" disabled={busy || !written} onClick={() => void send(false)}>
              Save draft
            </Button>
            <Button
              variant="primary"
              disabled={busy || !online || !written}
              onClick={() => void send(true)}
            >
              Sign session
            </Button>
          </div>
        )
      }
    >
      <Lab aside="Patients never see clinical notes.">Session note</Lab>
      <textarea
        aria-label="Session note"
        placeholder="What you did, what you saw and what the patient said"
        disabled={!s.canEdit}
        className={cn(inputClass, "h-auto min-h-48 py-3 text-body leading-relaxed")}
        value={text}
        onChange={(e) => onText(e.target.value)}
      />
      <div className="mt-4">
        <GoalSuggestions s={s} text={text} post={post} />
      </div>
      <div className="mb-5 grid gap-x-3 gap-y-5 md:grid-cols-[17rem_1fr]">
        <div>
          <Lab>End time</Lab>
          <ReadBox>{s.actualEnd ? timeOfDay(s.actualEnd) : "–"}</ReadBox>
        </div>
        <div>
          <Lab>Follow-ups</Lab>
          <ReadBox>{followUps || "None planned"}</ReadBox>
        </div>
      </div>
      <ul className="flex flex-col gap-2.5 rounded-card border border-border bg-sunken px-5 py-4 text-small text-ink-900">
        {checks.map((c) => (
          <li key={c.label} className="flex items-center gap-2.5">
            {c.ok ? (
              <Check className="size-4 flex-none text-accent" strokeWidth={3} aria-hidden="true" />
            ) : (
              <Circle className="size-4 flex-none text-ink-400" aria-hidden="true" />
            )}
            <span>{c.label}</span>
          </li>
        ))}
        {goals.length > 0 && rated < goals.length && (
          <li>
            <button
              type="button"
              className="cursor-pointer font-semibold text-accent hover:underline"
              onClick={() => go("goals")}
            >
              Go back to the goals
            </button>
          </li>
        )}
      </ul>
    </Panel>
  );
}
