"use client";

import {
  CircleCheck,
  Clock,
  LogIn,
  LogOut,
  ShieldAlert,
  Target,
  TriangleAlert,
  WifiOff,
  ListChecks,
} from "lucide-react";
import { AiIcon } from "@/components/ai/provenance";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { RecordCard, RecordPopup } from "@/components/ui/record-popup";
import { toast } from "@/components/ui/toast";
import { api, useNow, useResource } from "@/lib/live/client";
import { nowInput, shortDate, slotLabel, timeOfDay } from "@/lib/live/time";
import type { AppointmentDto } from "@/lib/live/types";
import { cn } from "@/lib/cn";
import { ErrorNote, Skeleton } from "./bits";
import { TextArea, TextField, Tick } from "./form-bits";
import { DateTimeInput } from "@/components/ui/date-picker";
import { PrecautionRead, usePrecaution } from "./precaution-read";

export type Briefing = {
  visitId: string;
  patient: string;
  when: string;
  service: string;
  location: string;
  suburb: string;
  phone: string | null;
  precautions: string | null;
  notes: string;
  consent: boolean;
  assessment: { id: string; status: string } | null;
  plan: {
    id: string;
    status: string;
    goals: {
      id: string;
      description: string;
      measure: string;
      baseline: string;
      target: string;
      current: string;
    }[];
  } | null;
  lastVisit: { at: string; plan: string; summary: string } | null;
  /** The brief AI drafted for this visit, once someone has asked for it. */
  ai: { points: { text: string; source: string }[]; checks: string[]; at: string } | null;
};

/** "2026-11-10T14:00" in Brisbane, for a datetime-local field. */
const local = (iso: string) =>
  new Date(new Date(iso).getTime() + 10 * 3_600_000).toISOString().slice(0, 16);
const fromLocal = (value: string) => new Date(`${value}:00+10:00`).toISOString();

type SessionDraft = {
  measures: Record<string, { value: string; note: string }>;
  interventions: string;
  response: string;
  incidents: string;
  followUp: string;
};

const draftKey = (id: string) => `ms-visit-draft-${id}`;

function readDraft(id: string): { at: string; body: SessionDraft } | null {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(draftKey(id));
    return raw ? (JSON.parse(raw) as { at: string; body: SessionDraft }) : null;
  } catch {
    return null;
  }
}

function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** True while the browser has a connection (AT-30). */
function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * The home, school or community visit (section 11): pre-visit summary, arrival check-in, the
 * session against the plan's goals, and check-out. An unsafe or incomplete visit ends early with
 * the reason and what remains.
 */
export function VisitSheet({
  visit,
  onClose,
  onChanged,
  onCheckedOut,
}: {
  visit: AppointmentDto;
  onClose: () => void;
  onChanged: () => void;
  onCheckedOut: (visit: AppointmentDto) => void;
}) {
  const { data, error, reload } = useResource<{ briefing: Briefing }>(
    `/api/visits/${visit.id}/briefing`,
  );
  const now = useNow() ?? 0;
  const late = now - new Date(visit.end).getTime() > 30 * 60_000;
  const [stage, setStage] = useState<"brief" | "session" | "end">(
    visit.checkIn ? "session" : "brief",
  );
  const [checkedIn, setCheckedIn] = useState(Boolean(visit.checkIn));
  const [attendees, setAttendees] = useState(visit.checkIn?.attendees ?? "");
  const [safe, setSafe] = useState(true);
  const precaution = usePrecaution(visit.checkIn ? null : visit.id);
  const [arrivalNotes, setArrivalNotes] = useState("");
  const [inAt, setInAt] = useState(local(visit.checkIn?.at ?? visit.start));
  const [outAt, setOutAt] = useState(local(visit.end));
  const [measures, setMeasures] = useState<Record<string, { value: string; note: string }>>(
    Object.fromEntries(
      (visit.session?.goals ?? []).map((g) => [g.goalId, { value: g.value, note: g.note }]),
    ),
  );
  const [interventions, setInterventions] = useState(visit.session?.interventions ?? "");
  const [response, setResponse] = useState(visit.session?.response ?? "");
  const [incidents, setIncidents] = useState(visit.session?.incidents ?? "");
  const [followUp, setFollowUp] = useState(visit.session?.followUp ?? "");
  const [reason, setReason] = useState("");
  const [remaining, setRemaining] = useState("");
  const online = useOnline();
  const saved: SessionDraft = {
    measures: Object.fromEntries(
      (visit.session?.goals ?? []).map((g) => [g.goalId, { value: g.value, note: g.note }]),
    ),
    interventions: visit.session?.interventions ?? "",
    response: visit.session?.response ?? "",
    incidents: visit.session?.incidents ?? "",
    followUp: visit.session?.followUp ?? "",
  };
  const current: SessionDraft = { measures, interventions, response, incidents, followUp };
  // A draft left on this device that differs from the saved visit: the clinician chooses (AT-30).
  const [conflict, setConflict] = useState(() => {
    const d = readDraft(visit.id);
    return d && JSON.stringify(d.body) !== JSON.stringify(saved) ? d : null;
  });
  const [pendingSync, setPendingSync] = useState(() => Boolean(readDraft(visit.id)));
  const syncing = useRef(false);

  // Every change is kept on the device until the server has it.
  useEffect(() => {
    if (conflict) return;
    if (JSON.stringify(current) === JSON.stringify(saved) && !readDraft(visit.id)) return;
    try {
      window.localStorage.setItem(
        draftKey(visit.id),
        JSON.stringify({ at: new Date().toISOString(), body: current }),
      );
    } catch {
      // Storage full or blocked: the server save still works when online.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the fields are the dependencies
  }, [measures, interventions, response, incidents, followUp, conflict]);

  // Back online with a draft waiting: send it, once.
  useEffect(() => {
    if (!online || !pendingSync || conflict || !checkedIn || syncing.current) return;
    syncing.current = true;
    const d = readDraft(visit.id);
    if (!d) return;
    api(`/api/visits/${visit.id}/session`, { body: bodyOf(d.body) })
      .then(() => {
        window.localStorage.removeItem(draftKey(visit.id));
        setPendingSync(false);
        toast("Offline notes synced", {
          tone: "success",
          detail: "Your draft is saved to the visit.",
        });
        onChanged();
      })
      .catch(() => undefined)
      .finally(() => {
        syncing.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the connection returns
  }, [online, pendingSync, conflict, checkedIn]);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setFail(null);
    try {
      await fn();
    } catch (e) {
      setFail(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  const b = data?.briefing;
  const sessionBody = () => bodyOf(current);
  /** Saves to the visit; offline, keeps it on the device and syncs on reconnect. */
  async function saveSession() {
    if (!navigator.onLine) {
      setPendingSync(true);
      toast("Saved on this device", {
        tone: "warning",
        detail: "You're offline. It syncs to the visit when the connection is back.",
      });
      return false;
    }
    await api(`/api/visits/${visit.id}/session`, { body: sessionBody() });
    window.localStorage.removeItem(draftKey(visit.id));
    setPendingSync(false);
    return true;
  }

  const footer =
    stage === "brief" ? (
      <>
        <Button
          variant="primary"
          disabled={busy || !safe || attendees.trim().length < 2 || precaution.blocking}
          onClick={() =>
            run(async () => {
              await api(`/api/visits/${visit.id}/checkin`, {
                body: {
                  attendees,
                  safe,
                  notes: arrivalNotes,
                  ...(late ? { at: fromLocal(inAt) } : {}),
                },
              });
              setCheckedIn(true);
              setStage("session");
              onChanged();
            })
          }
        >
          <LogIn className="size-4" aria-hidden="true" />
          Check in
        </Button>
        <Button onClick={() => setStage("end")}>End visit early</Button>
      </>
    ) : stage === "session" ? (
      <>
        <Button
          variant="primary"
          disabled={busy || !online}
          title={online ? undefined : "Check out once you're back online"}
          onClick={() =>
            run(async () => {
              if (!(await saveSession())) return;
              await api(`/api/visits/${visit.id}/checkout`, {
                body: late ? { at: fromLocal(outAt) } : {},
              });
              onChanged();
              onCheckedOut({ ...visit, status: "completed" });
            })
          }
        >
          <LogOut className="size-4" aria-hidden="true" />
          Save and check out
        </Button>
        <Button
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (await saveSession()) onChanged();
            })
          }
        >
          {online ? "Save progress" : "Save on this device"}
        </Button>
        <Button variant="ghost" onClick={() => setStage("end")}>
          End early
        </Button>
      </>
    ) : (
      <>
        <Button
          variant="primary"
          disabled={busy || reason.trim().length < 3}
          onClick={() =>
            run(async () => {
              await api(`/api/visits/${visit.id}/abort`, { body: { reason, remaining } });
              onChanged();
              onClose();
            })
          }
        >
          End visit as incomplete
        </Button>
        <Button onClick={() => setStage(checkedIn ? "session" : "brief")}>Back</Button>
      </>
    );

  return (
    <RecordPopup
      title={`Visit · ${visit.clientName}`}
      description={`${visit.discipline} · ${slotLabel(visit.start)}`}
      onClose={onClose}
      footer={footer}
      aside={
        <RecordCard title="Visit steps" icon={ListChecks} flush={false}>
          <ol className="flex flex-col gap-2">
            {[
              {
                id: "brief",
                label: "Arrive",
                hint: "Check in and read the summary",
                done: checkedIn,
              },
              { id: "session", label: "Session", hint: "Record what you did", done: false },
              { id: "out", label: "Check out", hint: "Close the visit", done: false },
            ].map((step, i) => {
              const current =
                (stage === "brief" && i === 0) ||
                (stage === "session" && i === 1) ||
                (stage !== "brief" && stage !== "session" && i === 2);
              return (
                <li
                  key={step.id}
                  className={cn(
                    "flex items-center gap-3 rounded-control border px-3 py-2.5",
                    step.done
                      ? "border-accent-fill bg-accent-tint"
                      : current
                        ? "border-ink-900 bg-surface"
                        : "border-border text-ink-500",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-7 flex-none items-center justify-center rounded-full text-caption font-semibold",
                      step.done
                        ? "bg-accent-fill text-on-accent"
                        : current
                          ? "bg-ink-900 text-surface"
                          : "bg-sunken text-ink-500",
                    )}
                  >
                    {step.done ? <CircleCheck className="size-4" aria-hidden="true" /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-small font-semibold">{step.label}</span>
                    <span className="block text-caption text-ink-500">{step.hint}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </RecordCard>
      }
    >
      {!online && (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-control bg-watch-bg px-3 py-2 text-small text-ink-900"
        >
          <WifiOff className="size-4 flex-none text-watch" aria-hidden="true" />
          Offline. Your notes are kept on this device and sync when the connection is back.
        </p>
      )}
      {online && pendingSync && !conflict && (
        <p
          role="status"
          className="mb-4 rounded-control bg-accent-tint px-3 py-2 text-small text-ink-900"
        >
          Syncing notes saved on this device…
        </p>
      )}
      {conflict && (
        <div
          role="alert"
          className="mb-4 rounded-card border border-watch/40 bg-watch-bg p-4 text-small text-ink-900"
        >
          <p className="font-semibold">Notes on this device differ from the saved visit</p>
          <p className="mt-0.5 text-ink-700">
            Saved on this device{" "}
            {new Date(conflict.at).toLocaleString("en-AU", { timeZone: "Australia/Brisbane" })}.
            Nothing has been overwritten. Choose which to keep.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setMeasures(conflict.body.measures);
                setInterventions(conflict.body.interventions);
                setResponse(conflict.body.response);
                setIncidents(conflict.body.incidents);
                setFollowUp(conflict.body.followUp);
                setConflict(null);
                setPendingSync(true);
              }}
            >
              Use this device&apos;s notes
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                window.localStorage.removeItem(draftKey(visit.id));
                setConflict(null);
                setPendingSync(false);
              }}
            >
              Keep the saved version
            </Button>
          </div>
        </div>
      )}
      {error && !b ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : !b ? (
        <Skeleton className="h-60" />
      ) : (
        <div className="flex flex-col gap-5">
          {stage === "brief" && (
            <>
              <PrecautionRead
                visitId={visit.id}
                state={precaution.data ?? undefined}
                onRead={precaution.reload}
              />
              <section
                aria-label="Pre-visit summary"
                className="rounded-card border border-border bg-surface p-4 text-small"
              >
                <h3 className="mb-2 font-semibold">Pre-visit summary</h3>
                <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5">
                  <dt className="text-ink-500">Service</dt>
                  <dd>{b.service}</dd>
                  <dt className="text-ink-500">Where</dt>
                  <dd>
                    {b.location}, {b.suburb}
                    {b.phone ? ` · ${b.phone}` : ""}
                  </dd>
                  <dt className="text-ink-500">Consent</dt>
                  <dd>
                    {b.consent
                      ? "Recorded in the assessment"
                      : "Not recorded yet: confirm at the visit"}
                  </dd>
                  <dt className="text-ink-500">Assessment</dt>
                  <dd>{b.assessment ? b.assessment.status : "Not started"}</dd>
                  <dt className="text-ink-500">Plan</dt>
                  <dd>
                    {b.plan
                      ? `${b.plan.status}, ${b.plan.goals.length} active goals`
                      : "No plan yet"}
                  </dd>
                  {b.lastVisit && (
                    <>
                      <dt className="text-ink-500">Last visit</dt>
                      <dd>
                        {shortDate(b.lastVisit.at)}
                        {b.lastVisit.plan ? `: plan was “${b.lastVisit.plan}”` : ""}
                      </dd>
                    </>
                  )}
                </dl>
              </section>
              <AiBriefing visitId={visit.id} />
              {b.precautions && (
                <p className="flex gap-2 rounded-control border border-over bg-over-bg px-3 py-2 text-small text-ink-900">
                  <ShieldAlert className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
                  <span>
                    <strong className="font-bold text-over">Precaution: </strong>
                    {b.precautions}
                  </span>
                </p>
              )}
              <h3 className="text-body font-semibold">On arrival</h3>
              <TextField
                label="Who is present"
                required
                value={attendees}
                onChange={setAttendees}
                placeholder="Participant and parent (Jordan)"
              />
              <Tick checked={safe} onChange={setSafe}>
                I have confirmed the participant and location, and it is safe to continue
              </Tick>
              {!safe && (
                <p className="flex gap-2 text-small text-over">
                  <TriangleAlert className="mt-0.5 size-4 flex-none" aria-hidden="true" />
                  Don&apos;t continue. End the visit early and record why; intake will follow up.
                </p>
              )}
              <TextArea
                label="Site notes"
                value={arrivalNotes}
                onChange={setArrivalNotes}
                rows={2}
              />
              {late && (
                <label className="flex flex-col gap-1 text-caption font-semibold text-ink-700">
                  Actual check-in time (recording after the visit)
                  <DateTimeInput
                    max={nowInput()}
                    value={inAt}
                    onChange={(e) => setInAt(e.target.value)}
                    className="h-9 rounded-control border border-border-strong bg-raised px-3 text-small"
                  />
                </label>
              )}
            </>
          )}

          {stage === "session" && (
            <>
              <p className="flex items-center gap-2 text-caption text-ink-500">
                <Clock className="size-3.5" aria-hidden="true" />
                Checked in {visit.checkIn ? timeOfDay(visit.checkIn.at) : "just now"}
              </p>
              {b.plan?.goals.length ? (
                <section aria-label="Goals addressed" className="flex flex-col gap-3">
                  <h3 className="text-body font-semibold">Goals addressed</h3>
                  {b.plan.goals.map((g) => (
                    <div key={g.id} className="rounded-control border border-border p-3">
                      <p className="flex gap-2 text-small font-semibold">
                        <Target
                          className="mt-0.5 size-4 flex-none text-accent"
                          aria-hidden="true"
                        />
                        {g.description}
                      </p>
                      <p className="mt-1 text-caption text-ink-500">
                        {g.measure} · baseline {g.baseline} · target {g.target} · last{" "}
                        {g.current || "–"}
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <TextField
                          label="Measured today"
                          value={measures[g.id]?.value ?? ""}
                          onChange={(v) =>
                            setMeasures((m) => ({
                              ...m,
                              [g.id]: { value: v, note: m[g.id]?.note ?? "" },
                            }))
                          }
                          hint="As measured, with the same method"
                        />
                        <TextField
                          label="Note"
                          value={measures[g.id]?.note ?? ""}
                          onChange={(v) =>
                            setMeasures((m) => ({
                              ...m,
                              [g.id]: { value: m[g.id]?.value ?? "", note: v },
                            }))
                          }
                        />
                      </div>
                    </div>
                  ))}
                </section>
              ) : (
                <p className="rounded-control bg-canvas px-3 py-2 text-small text-ink-700">
                  No approved plan yet, so there are no goals to measure. Assessment visits record
                  findings in the assessment.
                </p>
              )}
              <TextArea
                label="Interventions"
                value={interventions}
                onChange={setInterventions}
                rows={3}
                placeholder="What you did, with dosage or parameters"
              />
              <TextArea
                label="Response"
                value={response}
                onChange={setResponse}
                rows={2}
                placeholder="Tolerance, assistance needed, any adverse response"
              />
              <TextArea
                label="Incidents"
                value={incidents}
                onChange={setIncidents}
                rows={2}
                hint="Anything here alerts the care team"
              />
              <TextArea label="Follow-up" value={followUp} onChange={setFollowUp} rows={2} />
              {late && (
                <label className="flex flex-col gap-1 text-caption font-semibold text-ink-700">
                  Actual check-out time
                  <DateTimeInput
                    max={nowInput()}
                    value={outAt}
                    onChange={(e) => setOutAt(e.target.value)}
                    className="h-9 rounded-control border border-border-strong bg-raised px-3 text-small"
                  />
                </label>
              )}
            </>
          )}

          {stage === "end" && (
            <>
              <p className="text-small text-ink-700">
                The visit is recorded as incomplete, nothing is charged, and intake is asked to book
                a follow-up.
              </p>
              <TextArea
                label="Why the visit ended early"
                required
                value={reason}
                onChange={setReason}
                rows={3}
              />
              <TextArea
                label="What remains to do"
                value={remaining}
                onChange={setRemaining}
                rows={2}
              />
            </>
          )}
          {fail && (
            <p role="alert" className="text-small text-over">
              {fail}
            </p>
          )}
        </div>
      )}
    </RecordPopup>
  );
}

/** AI pre-visit briefing (section 13): source-linked points the therapist checks. */
function AiBriefing({ visitId }: { visitId: string }) {
  const [data, setData] = useState<{
    points: { text: string; source: string }[];
    checks: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  if (!data) {
    return (
      <div data-ai-only>
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setFail(null);
            try {
              setData(await api(`/api/visits/${visitId}/ai-briefing`, { method: "POST" }));
            } catch (e) {
              setFail(e instanceof Error ? e.message : "AI isn't available.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <AiIcon className="size-3.5" />
          {busy ? "Preparing…" : "AI briefing"}
        </Button>
        {fail && <p className="mt-1 text-caption text-over">{fail}</p>}
      </div>
    );
  }
  return (
    <section
      data-ai-only
      aria-label="AI briefing"
      className="rounded-card border border-accent/30 bg-accent-tint p-4 text-small"
    >
      <p className="mb-2 flex items-center gap-2 font-semibold">
        <AiIcon className="size-4" /> AI briefing · check before relying on it
      </p>
      <ul className="flex flex-col gap-1.5">
        {data.points.map((p) => (
          <li key={p.text}>
            {p.text} <span className="text-caption text-ink-500">[{p.source}]</span>
          </li>
        ))}
      </ul>
      {data.checks.length > 0 && (
        <p className="mt-2 text-caption text-ink-700">
          Confirm on arrival: {data.checks.join("; ")}
        </p>
      )}
    </section>
  );
}

function bodyOf(d: SessionDraft) {
  return {
    goals: Object.entries(d.measures)
      .filter(([, m]) => m.value || m.note)
      .map(([goalId, m]) => ({ goalId, value: m.value, note: m.note })),
    interventions: d.interventions,
    response: d.response,
    incidents: d.incidents,
    followUp: d.followUp,
  };
}
