"use client";

import { CalendarPlus, FolderOpen, ListPlus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AiOnly } from "@/components/ai/ai-switch";
import { AiMark } from "@/components/ai/marks";
import { Button, ButtonLink } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Avatar } from "@/components/ui/premium";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api, useSession } from "@/lib/live/client";
import type { ThreadContextDto, ThreadDto } from "@/lib/live/messages";
import { shortDate, slotLabel } from "@/lib/live/time";
import { ErrorNote, Skeleton } from "../bits";
import { BookVisitPanel } from "../quick-book";

function Box({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-border p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="label-caps text-ink-500">{title}</h3>
        {aside && <span className="text-caption font-semibold text-accent">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** The patient the open conversation is about, and what can be done for them from here. */
export function ContextPanel({
  thread,
  context,
  error,
  onChanged,
}: {
  thread: ThreadDto;
  context: ThreadContextDto | null;
  error: string | null;
  onChanged: () => void;
}) {
  const [sheet, setSheet] = useState<"book" | "follow" | "summary" | null>(null);
  const [summary, setSummary] = useState<string[] | null>(null);

  if (!context) {
    return error ? (
      <ErrorNote message={error} onRetry={onChanged} />
    ) : (
      <Skeleton className="h-80" />
    );
  }
  const { patient, visit, plan, followUps, people } = context;

  async function summarise() {
    setSummary(null);
    setSheet("summary");
    try {
      const r = await api<{ points: string[] }>(
        `/api/care/therapist/messages/${thread.id}/summary`,
        { method: "POST" },
      );
      setSummary(r.points);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't summarise.", { tone: "error" });
      setSheet(null);
    }
  }

  const summariseButton = (
    <AiOnly>
      <Button size="sm" onClick={() => void summarise()}>
        <span aria-hidden="true" className="size-2.5 flex-none rotate-45 border border-current" />
        Summarise chat
      </Button>
    </AiOnly>
  );

  return (
    <div className="flex flex-col gap-3">
      {!patient ? (
        <>
          <p className="text-small text-ink-500">This conversation isn&apos;t about one patient.</p>
          {summariseButton}
        </>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <Avatar name={patient.name} size={40} kind="patient" />
            <div className="min-w-0">
              <p className="text-section font-semibold">{patient.name}</p>
              <p className="text-caption text-ink-500">
                {[patient.age, patient.mrn, patient.suburb].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>

          <Box title="Next visit">
            {visit ? (
              <dl className="flex flex-col gap-1.5 text-small">
                <div className="flex justify-between gap-2">
                  <dt className="font-semibold">
                    {visit.index ? `Session ${visit.index} of ${visit.total}` : "Booked"}
                  </dt>
                  <dd className="text-right text-ink-700">{slotLabel(visit.at)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-500">Now</dt>
                  <dd className="font-semibold">{visit.setting}</dd>
                </div>
                {visit.request && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-500">Requested</dt>
                    <dd className="text-right font-semibold text-available">
                      {visit.request.target ?? "See the chat"}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-small text-ink-500">No visit booked.</p>
            )}
          </Box>

          <Box title="Goals" aside={plan?.label}>
            {plan?.goals.length ? (
              <ul className="flex flex-col gap-2.5">
                {plan.goals.map((g) => (
                  <li key={g.id}>
                    <p className="line-clamp-2 text-small" title={g.label}>
                      {g.label}
                    </p>
                    <p className="text-right text-caption font-semibold">{g.progress}</p>
                    {g.share !== null && (
                      <div
                        role="progressbar"
                        aria-label={g.label}
                        aria-valuenow={Math.round(g.share * 100)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-1.5 rounded-full bg-sunken"
                      >
                        <div
                          className="h-full rounded-full bg-accent-fill"
                          style={{ width: `${g.share * 100}%` }}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-small text-ink-500">No active plan.</p>
            )}
          </Box>

          <Box title="Open tasks" aside={followUps.length || undefined}>
            {followUps.length ? (
              <ul className="flex flex-col gap-1.5 text-small">
                {followUps.map((f) => (
                  <li key={f.id} className="flex justify-between gap-2">
                    <span>{f.title}</span>
                    <span className="flex-none font-semibold">
                      {f.dueAt ? shortDate(f.dueAt) : "No date"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-small text-ink-500">Nothing open.</p>
            )}
          </Box>

          <Box title="People">
            {people.length ? (
              <ul className="flex flex-col gap-2">
                {people.map((p) => (
                  <li key={`${p.name}:${p.role}`} className="flex items-center gap-2.5">
                    <Avatar
                      name={p.name}
                      size={30}
                      kind={p.kind === "team" ? "staff" : "patient"}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-small font-semibold">{p.name}</span>
                      <span className="block truncate text-caption text-ink-500">{p.role}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-small text-ink-500">Nobody else recorded.</p>
            )}
          </Box>

          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" onClick={() => setSheet("book")}>
              <CalendarPlus className="size-4" aria-hidden="true" />
              Book visit
            </Button>
            <Button size="sm" onClick={() => setSheet("follow")}>
              <ListPlus className="size-4" aria-hidden="true" />
              Task
            </Button>
            <ButtonLink size="sm" href={`/therapist/patients/${patient.id}`}>
              <FolderOpen className="size-4" aria-hidden="true" />
              Open profile
            </ButtonLink>
            {summariseButton}
          </div>
        </>
      )}

      {sheet === "book" && patient && (
        <Sheet
          title={`Book a visit for ${patient.name}`}
          description="At a real free time. Nothing is booked until you confirm."
          onClose={() => setSheet(null)}
          size="lg"
          fluid
          above
        >
          <BookVisitPanel
            patient={{ id: patient.id, name: patient.name, mrn: patient.mrn || null }}
            onDone={onChanged}
          />
        </Sheet>
      )}
      {sheet === "follow" && patient && (
        <FollowUp
          patient={patient}
          onClose={() => setSheet(null)}
          onDone={() => {
            setSheet(null);
            onChanged();
          }}
        />
      )}
      {sheet === "summary" && (
        <Sheet title="Chat summary" onClose={() => setSheet(null)} above>
          <div className="rounded-card p-3 surface-draft" role="status">
            <AiMark source="nothing is saved to the record">
              {summary ? "AI summary · check against the chat" : "AI is summarising…"}
            </AiMark>
            {summary ? (
              <ul className="mt-2 list-disc pl-5 text-small">
                {summary.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : (
              <Skeleton className="mt-2 h-16" />
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function FollowUp({
  patient,
  onClose,
  onDone,
}: {
  patient: NonNullable<ThreadContextDto["patient"]>;
  onClose: () => void;
  onDone: () => void;
}) {
  const { user } = useSession();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (!user) return;
    if (title.trim().length < 3) return setError("Write what needs doing.");
    if (!due) return setError("Choose a due date.");
    setBusy(true);
    try {
      await api("/api/care/coordination", {
        body: {
          title: title.trim(),
          category: "Care Coordination",
          clientId: patient.id,
          needId: "",
          assigneeId: user.id,
          priority: "Normal",
          dueAt: `${due}T17:00:00+10:00`,
          noDue: false,
          reminder: "None",
          visibility: "Care Team",
          instructions: `From messages: ${title.trim()}`,
          checklist: [],
          open: true,
          urgentDetail: "",
        },
      });
      toast("Task added");
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't add the task.");
      setBusy(false);
    }
  }

  return (
    <Sheet title={`Task for ${patient.name}`} onClose={onClose} above>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="flex flex-col gap-1 text-small font-semibold">
          What needs doing
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            className="h-10 rounded-control border border-border-strong bg-surface px-3 font-normal outline-none focus:border-accent focus:shadow-focus"
          />
        </label>
        <label className="flex flex-col gap-1 text-small font-semibold">
          Due (optional)
          <DateInput value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        {error && <p className="text-caption text-over">{error}</p>}
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Adding…" : "Add task"}
        </Button>
      </form>
    </Sheet>
  );
}
