"use client";

import { Circle, ExternalLink, Mic, Pause, Play, Square, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AiOnly, useAiText } from "@/components/ai/ai-switch";
import { AiDraft, Signature } from "@/components/ai/provenance";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet, inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { api, useResource } from "@/lib/live/client";
import { gasLevels, goalProgress, type GasLevel } from "@/lib/live/ot-flow";
import { attendeeRoles, followUps, safetyStates, type SessionFull } from "@/lib/live/sessions";
import { GAS_UNIT, type PlanSessionRow } from "@/lib/live/tplan";
import { cn } from "@/lib/cn";
import { ErrorNote } from "../bits";
import { th, td } from "../funding-bits";
import { dayOnly, ops, when } from "../ops-bits";
import { Lab, Pills, Tick, UCard, alertNote, goodNote, note } from "./bits";
import { useUnified } from "./context";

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

export function SessionsTab() {
  const { plan, sessions, go } = useUnified();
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
        <SessionSheet
          id={open}
          row={sessions.find((s) => s.id === open) ?? null}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ one session */

function SessionSheet({
  id,
  row,
  onClose,
}: {
  id: string;
  row: PlanSessionRow | null;
  onClose: () => void;
}) {
  const { reloadPlan } = useUnified();
  const url = `/api/care/sessions/${id}`;
  const { data, error, loading, reload } = useResource<{ session: SessionFull }>(
    url,
    (e) => e.type === "care",
  );
  const post = async (body: unknown, ok: string) => {
    const res = await ops(url, body, ok);
    reload();
    reloadPlan();
    return Boolean(res);
  };
  const s = data?.session;
  return (
    <Sheet
      title={s ? `Session · ${dayOnly(s.start)}` : "Session"}
      description={s ? `${s.participant} · ${s.mode} · ${s.ref}` : undefined}
      onClose={onClose}
      size="lg"
    >
      {error && !s ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !s ? (
        <div
          className="h-96 animate-pulse rounded-card bg-sunken"
          aria-label="Loading the session"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="flex flex-wrap items-center gap-2 text-small text-ink-700">
            <Tag tone={attendanceTone(s.attendance)}>
              {s.attendance === "No Show" ? "Did not attend" : s.attendance}
            </Tag>
            {when(s.start)}
            <ButtonLink size="sm" variant="ghost" href={`/therapist/sessions/${s.id}`}>
              Full session <ExternalLink className="size-3" aria-hidden="true" />
            </ButtonLink>
          </p>
          <CheckIn s={s} post={post} />
          <Attendees s={s} post={post} />
          {s.mode === "Telehealth" ? (
            <p className={note}>
              <Video className="mr-1 inline size-4 align-text-bottom" aria-hidden="true" />
              Video sessions are recorded from the video room, with everyone&apos;s consent.
            </p>
          ) : (
            <Recorder
              s={s}
              status={row?.recording ?? "Off"}
              onChange={() => {
                reload();
                reloadPlan();
              }}
            />
          )}
          <EndSession s={s} post={post} />
          <AfterSession s={s} post={post} />
        </div>
      )}
    </Sheet>
  );
}

type PostFn = (body: unknown, ok: string) => Promise<boolean>;

function CheckIn({ s, post }: { s: SessionFull; post: PostFn }) {
  const [identity, setIdentity] = useState(false);
  const [location, setLocation] = useState(false);
  const [safety, setSafety] = useState<string>("");
  if (s.identity)
    return (
      <p className={goodNote}>
        Checked in by {s.identity.by} at {when(s.identity.at)}. Safety:{" "}
        {s.safety.status.toLowerCase()}.
      </p>
    );
  if (!s.canEdit) return null;
  return (
    <UCard title="Start the session">
      <Tick on={identity} onChange={setIdentity}>
        Identity confirmed
      </Tick>
      <Tick on={location} onChange={setLocation}>
        Location confirmed
      </Tick>
      <Lab>Safety today</Lab>
      <Pills
        label="Safety today"
        options={safetyStates}
        value={safety}
        onChange={(v) => setSafety(v as string)}
      />
      <div className="mt-3 flex justify-end">
        <Button
          disabled={!identity || !location || !safety}
          onClick={() =>
            post(
              { type: "check-in", identity, location, safety, safetyDetail: "", notes: "" },
              "Session started",
            )
          }
        >
          Start session
        </Button>
      </div>
    </UCard>
  );
}

function Attendees({ s, post }: { s: SessionFull; post: PostFn }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [consent, setConsent] = useState("");
  const present = s.attendees.filter((a) => a.present);
  const save = (n: string, r: string, c: string) =>
    post(
      {
        type: "attendee",
        attendee: {
          name: n,
          role: r,
          present: true,
          authority: "",
          recordingConsent: c || "Not asked",
        },
      },
      "Attendee recorded",
    );
  return (
    <UCard title="Who is here" sub="Recording needs every person present to agree.">
      {present.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1.5">
          {present.map((a) => (
            <li
              key={a.name}
              className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border px-3 py-2 text-small"
            >
              <span>
                <span className="font-semibold text-ink-900">
                  {a.role === "Participant" && a.name === "Participant" ? s.participant : a.name}
                </span>{" "}
                <span className="text-ink-500">· {a.role}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <Tag
                  tone={
                    a.recordingConsent === "Given"
                      ? "healthy"
                      : a.recordingConsent === "Refused"
                        ? "over"
                        : "watch"
                  }
                >
                  Recording{" "}
                  {a.recordingConsent === "Given"
                    ? "agreed"
                    : a.recordingConsent === "Refused"
                      ? "refused"
                      : "not asked"}
                </Tag>
                {s.canEdit && a.recordingConsent !== "Given" && (
                  <Button size="sm" variant="ghost" onClick={() => save(a.name, a.role, "Given")}>
                    Agrees
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {s.canEdit && (
        <>
          {!present.some((a) => a.role === "Participant") && (
            <Button
              size="sm"
              variant="secondary"
              className="mb-3"
              onClick={() => save(s.participant, "Participant", "")}
            >
              {s.participant} is here
            </Button>
          )}
          <div className="grid gap-2 md:grid-cols-[1fr_auto]">
            <input
              className={inputClass}
              aria-label="Name"
              placeholder="Someone else who is here"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Lab>Role</Lab>
          <Pills
            label="Role"
            options={attendeeRoles.filter((r) => r !== "Participant")}
            value={role}
            onChange={(v) => setRole(v as string)}
          />
          <Lab>Recording</Lab>
          <Pills
            label="Recording consent"
            options={["Given", "Refused", "Not asked"]}
            value={consent}
            onChange={(v) => setConsent(v as string)}
          />
          <div className="mt-3 flex justify-end">
            <Button
              size="sm"
              variant="secondary"
              disabled={name.trim().length < 2 || !role}
              onClick={async () => {
                if (await save(name.trim(), role, consent)) {
                  setName("");
                  setRole("");
                  setConsent("");
                }
              }}
            >
              Add person
            </Button>
          </div>
        </>
      )}
    </UCard>
  );
}

/**
 * Records an in-person session's audio in the browser and uploads it in small pieces while it
 * runs, so a dropped connection loses at most a few seconds. Starts only after everyone present
 * has agreed; the server checks the same rule.
 */
function Recorder({
  s,
  status,
  onChange,
}: {
  s: SessionFull;
  status: string;
  onChange: () => void;
}) {
  const rec = useRef<MediaRecorder | null>(null);
  const seq = useRef(0);
  const started = useRef(0);
  const uploads = useRef<Promise<unknown>>(Promise.resolve());
  const [state, setState] = useState(status);
  const [secs, setSecs] = useState(0);
  /** This browser holds the microphone for the recording. */
  const [mine, setMine] = useState(false);
  const live = state === "Recording" || state === "Paused";
  const url = `/api/care/sessions/${s.id}/ot-recording`;
  const present = s.attendees.filter((a) => a.present);
  const allAgree = present.length > 0 && present.every((a) => a.recordingConsent === "Given");
  const running = s.attendance === "In Progress";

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
    await call({
      action: "stop",
      durationSec: Math.max(0, Math.round((Date.now() - started.current) / 1000)),
    });
  };

  const mm = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  return (
    <UCard
      title={
        <span className="flex items-center gap-2">
          Recording
          {state === "Recording" && (
            <Tag tone="over">
              <Circle className="size-2 fill-current" aria-hidden="true" /> Recording · {mm}
            </Tag>
          )}
          {state === "Paused" && <Tag tone="watch">Paused</Tag>}
          {state === "Available" && <Tag tone="healthy">Saved</Tag>}
        </span>
      }
      sub="Off unless you start it. Audio only, kept under the recording retention policy. Never downloadable."
    >
      {state === "Available" ? (
        <div className="flex flex-col gap-2">
          <audio controls controlsList="nodownload" preload="none" src={url} className="w-full" />
          <p className="text-caption text-ink-500">
            Each playback is logged. Clinical Leads manage it on the Recordings page.
          </p>
        </div>
      ) : live && !mine ? (
        <p className={alertNote}>
          A recording was started on another device or before a refresh. Stop it to save what was
          uploaded.
          <Button
            size="sm"
            variant="secondary"
            className="ml-2"
            onClick={() => call({ action: "stop", durationSec: 0 })}
          >
            Stop
          </Button>
        </p>
      ) : (
        <>
          {!running && <p className="mb-2 text-small text-ink-500">Start the session first.</p>}
          {running && !allAgree && (
            <p className="mb-2 text-small text-ink-700">
              Record each person&apos;s agreement above first.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {!live && (
              <Button disabled={!running || !allAgree || !s.canEdit} onClick={start}>
                <Mic className="size-4" aria-hidden="true" /> Start recording
              </Button>
            )}
            {state === "Recording" && (
              <Button
                variant="secondary"
                onClick={async () => {
                  rec.current?.pause();
                  await call({ action: "pause" });
                }}
              >
                <Pause className="size-4" aria-hidden="true" /> Pause
              </Button>
            )}
            {state === "Paused" && (
              <Button
                variant="secondary"
                onClick={async () => {
                  if (await call({ action: "resume" })) rec.current?.resume();
                }}
              >
                <Play className="size-4" aria-hidden="true" /> Resume
              </Button>
            )}
            {live && (
              <Button variant="danger" onClick={stop}>
                <Square className="size-4" aria-hidden="true" /> Stop and save
              </Button>
            )}
          </div>
        </>
      )}
    </UCard>
  );
}

type Suggestion = { goalId: string; level: GasLevel | null; reason: string };

/**
 * After the session: one note, then how each plan goal moved. AI can read the note and suggest a
 * rating per goal; the therapist picks every rating, and nothing is saved from the suggestion alone.
 */
function AfterSession({ s, post }: { s: SessionFull; post: PostFn }) {
  const { plan } = useUnified();
  const [text, setText] = useState(s.note.subjective);
  const [busy, setBusy] = useState(false);
  const signed = s.record === "Signed" || s.record === "Amended";
  const ended = ["Completed", "Partially Completed"].includes(s.attendance);
  if (!signed && (!s.canEdit || !ended)) return null;
  const goals = (plan?.goals ?? []).filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const rated = goals.filter((g) => levelOf(s, g.id) !== null).length;
  const send = async (sign: boolean) => {
    setBusy(true);
    await post(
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
      sign ? "Note signed" : "Note saved",
    );
    setBusy(false);
  };
  return (
    <>
      <UCard title="Session note" sub="Written by you. Patients never see clinical notes.">
        {signed ? (
          <>
            <p className="text-small whitespace-pre-line text-ink-900">
              {[s.note.subjective, s.note.objective, s.note.assessment, s.note.plan]
                .filter(Boolean)
                .join("\n\n") || "–"}
            </p>
            {s.note.signedAt && (
              <div className="mt-3">
                <Signature name={s.note.by} when={when(s.note.signedAt)} label="Note signed" />
              </div>
            )}
          </>
        ) : (
          <>
            <textarea
              aria-label="Session note"
              placeholder="What you did, what you saw and what the patient said."
              className={cn(inputClass, "h-auto min-h-32 py-2")}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="mt-3 flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy || text.trim().length < 3}
                onClick={() => send(false)}
              >
                Save draft
              </Button>
            </div>
          </>
        )}
      </UCard>
      {goals.length > 0 && <GoalCheck s={s} post={post} text={text} locked={signed} />}
      {!signed && (
        <UCard title="Sign the session">
          <div className="flex flex-wrap items-center justify-end gap-3">
            <span className="mr-auto text-caption text-ink-500">
              {goals.length
                ? `${rated} of ${goals.length} goals rated. Ratings lock once you sign.`
                : "Signing locks the note."}
            </span>
            <Button disabled={busy || text.trim().length < 3} onClick={() => send(true)}>
              Sign note
            </Button>
          </div>
        </UCard>
      )}
    </>
  );
}

function levelOf(s: SessionFull, goalId: string) {
  const rec = s.interventions.find((x) => x.unit === GAS_UNIT && x.goalIds.includes(goalId));
  return rec && /^-?[0-2]$/.test(rec.result) ? (Number(rec.result) as GasLevel) : null;
}

function GoalCheck({
  s,
  post,
  text,
  locked,
}: {
  s: SessionFull;
  post: PostFn;
  text: string;
  locked: boolean;
}) {
  const { plan } = useUnified();
  const [ai, setAi] = useState<Suggestion[] | null>(null);
  const [thinking, setThinking] = useState(false);
  const aiText = useAiText();
  if (!plan) return null;
  const goals = plan.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const terms = gasLevels.map((l) => goalProgress[l]);
  const rate = (g: (typeof goals)[number], n: GasLevel) => {
    const rec = s.interventions.find((x) => x.unit === GAS_UNIT && x.goalIds.includes(g.id));
    return post(
      {
        type: "intervention",
        intervention: {
          id: rec?.id,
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
      "Goal progress saved",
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
  return (
    <UCard
      title="How did each goal go?"
      sub="The goals set at the assessment. Rate the difference this session made."
      action={
        !locked && (
          <AiOnly>
            <Button
              size="sm"
              variant="secondary"
              disabled={thinking || text.trim().length < 10}
              onClick={suggest}
            >
              {aiText("Suggest from the note")}
            </Button>
          </AiOnly>
        )
      }
    >
      {(thinking || ai) && (
        <AiDraft
          className="mb-4"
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
                    {x.level !== null && levelOf(s, g.id) !== x.level && (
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
      <div className="flex flex-col gap-4">
        {goals.map((g, i) => {
          const v = levelOf(s, g.id);
          return (
            <div key={g.id}>
              <p className="mb-1.5 text-small font-semibold text-ink-900">
                {i + 1}. {g.title}
              </p>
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
            </div>
          );
        })}
      </div>
    </UCard>
  );
}

function EndSession({ s, post }: { s: SessionFull; post: PostFn }) {
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  if (!s.canEdit || s.attendance !== "In Progress") return null;
  return (
    <UCard title="End the session">
      <Lab>Next</Lab>
      <Pills
        label="Follow-up"
        options={followUps.map((x) => (x === "None" ? "No follow-up planned" : x))}
        value={next}
        onChange={(v) => setNext(v as string)}
      />
      <div className="mt-3 flex justify-end">
        <Button
          disabled={!next || busy}
          onClick={async () => {
            setBusy(true);
            await post(
              {
                type: "end",
                disposition: "Continue",
                note: "",
                partial: false,
                remaining: "",
                followUps: [{ type: next === "No follow-up planned" ? "None" : next, note: "" }],
                docMinutes: 10,
              },
              "Session ended",
            );
            setBusy(false);
          }}
        >
          End session
        </Button>
      </div>
    </UCard>
  );
}
