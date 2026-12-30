"use client";

import { CalendarDays, CircleCheck, House, ShieldAlert, Target } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/live/client";
import { activityStatuses, goalProgress, type PortalDto, type PortalPlan } from "@/lib/live/portal";
import { relativeTime, shortDate } from "@/lib/live/time";
import { Empty, FlowHeader } from "@/features/admin-flow/ui";
import { MyRequests, RequestButtons, useCareRequests, type OpenRequest } from "./care-requests";
import { Choice, TextArea } from "./form-bits";
import { RequestSheet } from "./patient-starter";
import { DocumentsView, SendDocument } from "./portal-documents-web";
import { ForPerson, type Run } from "./portal-forms";
import { ListPanel, statusTone, type Go, type View } from "./portal-kit";

const PARTS: { id: View; label: string }[] = [
  { id: "care", label: "Plan" },
  { id: "documents", label: "Documents" },
  { id: "requests", label: "Therapy requests" },
];

/** Care: the plan, the documents and the therapy asked for, each with its own address. */
export function CareView({
  d,
  who,
  run,
  view,
  go,
  allowed,
  reload,
}: {
  d: PortalDto;
  who: string | null;
  run: Run;
  view: View;
  go: Go;
  allowed: (v: View) => boolean;
  reload: () => void;
}) {
  const fresh = d.documents.filter((x) => x.unread).length;
  return (
    <div className="space-y-5">
      <FlowHeader
        title={who ? `${who.split(" ")[0]}'s care` : "Care"}
        sub="The plan, documents and therapy requests."
        actions={view === "documents" && <SendDocument who={who} reload={reload} />}
      />
      <nav aria-label="Care" className="flex flex-wrap gap-2">
        {PARTS.filter((p) => allowed(p.id)).map((p) => (
          <button
            key={p.id}
            type="button"
            aria-current={view === p.id ? "page" : undefined}
            onClick={() => go(p.id)}
            className={cn(
              "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-small font-semibold whitespace-nowrap transition-colors duration-(--duration-fast) md:h-10",
              view === p.id
                ? "border-select bg-select text-on-select"
                : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
            )}
          >
            {p.label}
            {p.id === "documents" && fresh > 0 && (
              <span className={view === p.id ? "opacity-80" : "text-accent"}>{fresh} new</span>
            )}
          </button>
        ))}
      </nav>
      {view === "documents" ? (
        <DocumentsView d={d} run={run} />
      ) : view === "requests" ? (
        <RequestsView />
      ) : (
        <PlanView d={d} who={who} run={run} />
      )}
    </div>
  );
}

function PlanView({ d, who, run }: { d: PortalDto; who: string | null; run: Run }) {
  if (d.plans.length === 0)
    return (
      <Empty>No plan has been shared yet. The therapist shares one after the assessment.</Empty>
    );
  return (
    <>
      {d.questionnaires.map((q) => (
        <CheckIn key={`${q.id}-${q.at ?? ""}`} q={q} who={who} run={run} />
      ))}
      {d.plans.map((p) => (
        <PlanCard key={p.id} p={p} run={run} />
      ))}
    </>
  );
}

function RequestsView() {
  const requests = useCareRequests();
  const [ask, setAsk] = useState<OpenRequest | null>(null);
  return (
    <>
      <RequestButtons data={requests.data} onOpen={setAsk} />
      <section aria-labelledby="my-requests">
        <h2 id="my-requests" className="mb-3 text-section font-semibold text-ink-900">
          What you&apos;ve asked for
        </h2>
        <MyRequests requests={requests} onOpen={setAsk} />
      </section>
      {ask && (
        <RequestSheet
          ask={ask}
          onClose={() => setAsk(null)}
          onSent={() => {
            setAsk(null);
            requests.reload();
          }}
        />
      )}
    </>
  );
}

/** The weekly check-in: a few questions the therapist reads. */
function CheckIn({
  q,
  who,
  run,
}: {
  q: PortalDto["questionnaires"][number];
  who: string | null;
  run: Run;
}) {
  const [open, setOpen] = useState(false);
  const done = q.status === "Submitted";
  return (
    <ListPanel
      title={q.title}
      aside={
        <span className="flex items-center gap-3">
          <Tag tone={done ? "healthy" : "watch"}>{done ? "Sent" : q.status}</Tag>
          <Button size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Close" : done ? "See answers" : "Answer"}
          </Button>
        </span>
      }
    >
      {!open ? (
        <p className="px-5 py-4 text-small text-ink-500">
          {done && q.at
            ? `Sent ${relativeTime(q.at)}. The therapist reads it.`
            : "Takes two minutes. The therapist reads it before the next visit."}
        </p>
      ) : done ? (
        <ol className="divide-y divide-border">
          {q.items.map((it) => (
            <li key={it.q} className="px-5 py-3 text-small">
              <p className="text-ink-500">{it.q}</p>
              <p className="font-semibold text-ink-900">
                {it.na ? "Not applicable" : it.answer || "No answer"}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <div className="p-5">
          <CheckInForm q={q} who={who} run={run} />
        </div>
      )}
    </ListPanel>
  );
}

export function CheckInForm({
  q,
  who,
  run,
  onDone,
}: {
  q: PortalDto["questionnaires"][number];
  who: string | null;
  run: Run;
  onDone?: () => void;
}) {
  const [answers, setAnswers] = useState(q.items.map((i) => ({ answer: i.answer, na: i.na })));
  const [busy, setBusy] = useState<"draft" | "send" | null>(null);
  const left = q.items.filter(
    (it, i) => it.required && !answers[i]?.na && !answers[i]?.answer.trim(),
  ).length;
  const save = async (submit: boolean) => {
    setBusy(submit ? "send" : "draft");
    const ok = await run({ type: "questionnaire", id: q.id, answers, submit });
    setBusy(null);
    if (ok) onDone?.();
  };
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save(true);
      }}
    >
      <ForPerson who={who} />
      {q.items.map((it, i) => (
        <TextArea
          key={it.q}
          label={it.q}
          required={it.required}
          rows={2}
          maxLength={300}
          assist={false}
          value={answers[i]?.answer ?? ""}
          onChange={(v) => setAnswers(answers.map((x, j) => (j === i ? { ...x, answer: v } : x)))}
        />
      ))}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {left > 0 && (
          <span className="mr-auto text-small text-ink-500">
            {left} required question{left === 1 ? "" : "s"} left
          </span>
        )}
        <Button loading={busy === "draft"} onClick={() => void save(false)}>
          Save for later
        </Button>
        <Button type="submit" variant="primary" loading={busy === "send"} disabled={left > 0}>
          Send
        </Button>
      </div>
    </form>
  );
}

export function ActivityForm({
  planId,
  a,
  run,
  onDone,
}: {
  planId: string;
  a: PortalPlan["activities"][number];
  run: Run;
  onDone: () => void;
}) {
  const [status, setStatus] = useState<(typeof activityStatuses)[number] | "">("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const unable = status === "Unable";
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!status) return;
        setBusy(true);
        const ok = await run({ type: "activity", planId, activityId: a.id, status, reason });
        setBusy(false);
        if (ok) onDone();
      }}
    >
      <Choice
        label="How did it go today?"
        options={activityStatuses}
        value={status}
        onChange={setStatus}
      />
      <TextArea
        label={unable ? "What stopped you?" : "Anything to add"}
        required={unable}
        rows={2}
        maxLength={400}
        assist={false}
        value={reason}
        onChange={setReason}
      />
      <p className="text-small text-ink-700">
        The therapist reads your logs. If you feel unwell or are hurt, stop and call us.
      </p>
      <Button
        type="submit"
        variant="primary"
        className="self-end"
        loading={busy}
        disabled={!status || (unable && reason.trim().length < 3)}
      >
        Save
      </Button>
    </form>
  );
}

function ClarifyForm({ p, run, onDone }: { p: PortalPlan; run: Run; onDone: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await run({ type: "clarify", planId: p.id, text });
        setBusy(false);
        if (ok) onDone();
      }}
    >
      <TextArea
        label="Your question"
        required
        rows={4}
        maxLength={800}
        assist={false}
        value={text}
        onChange={setText}
        hint={`Goes to ${p.clinician}.`}
      />
      <Button
        type="submit"
        variant="primary"
        className="self-end"
        loading={busy}
        disabled={text.trim().length < 5}
      >
        Send question
      </Button>
    </form>
  );
}

/** "1 times a week" reads as "Once a week", "0.5 times a week" as "Every 2 weeks". */
export function friendlyFrequency(f: string) {
  const m = /^([\d.]+)\s*times? a week$/i.exec(f.trim());
  if (!m) return f;
  const n = Number(m[1]);
  if (n === 1) return "Once a week";
  if (n === 2) return "Twice a week";
  if (n > 0 && n < 1) return `Every ${Math.round(1 / n)} weeks`;
  return `${n} times a week`;
}

/** Where a goal started, where it is now and where it's heading. */
export function GoalProgress({ g, sub }: { g: PortalPlan["goals"][number]; sub?: string }) {
  const { moved, percent } = goalProgress(g);
  const value = (v: string) => (v ? `${v}${g.unit ? ` ${g.unit}` : ""}` : "Not recorded yet");
  const line = sub ?? (g.title ? g.description : "");
  return (
    <>
      <div className="flex items-start gap-3">
        <span className="min-w-0 flex-1">
          <b className="block text-body text-ink-900">{g.title || g.description}</b>
          {line && <span className="block text-small text-ink-500">{line}</span>}
        </span>
        <Tag tone={moved ? "healthy" : "neutral"}>{moved ? "Moving forward" : "Just started"}</Tag>
      </div>
      {percent !== null && (
        <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
          <div className="h-full rounded-full bg-accent-fill" style={{ width: `${percent}%` }} />
        </div>
      )}
      <dl className="mt-3 grid grid-cols-3 gap-4 text-body text-ink-900">
        {[
          ["Started at", g.baseline],
          ["Now", g.current],
          ["Goal", g.target],
        ].map(([k, v], i) => (
          <div key={k} className={cn(i === 1 && "text-center", i === 2 && "text-right")}>
            <dt className="text-small text-ink-500">{k}</dt>
            <dd className={cn("break-words", i === 1 && "font-semibold")}>{value(v ?? "")}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function PlanCard({ p, run }: { p: PortalPlan; run: Run }) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [logging, setLogging] = useState<PortalPlan["activities"][number] | null>(null);
  const now = useNow();
  const days =
    now && p.reviewDate
      ? Math.max(0, Math.round((Date.parse(p.reviewDate) - now) / 86_400_000))
      : null;
  const moved = p.goals.filter((g) => goalProgress(g).moved).length;
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface">
      <header className="flex flex-wrap items-center gap-4 border-b border-border px-6 py-5">
        <span className="flex size-12 flex-none items-center justify-center rounded-card bg-accent-tint text-accent">
          <Target className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-56 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-h2 leading-tight font-semibold text-ink-900">
              {p.service} plan
            </span>
            <Tag tone={statusTone(p.state)}>{p.state}</Tag>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-700">
            <span className="inline-flex items-center gap-2">
              <Avatar name={p.clinician} size={22} />
              With {p.clinician}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5 text-ink-500" aria-hidden="true" />
              {p.reviewDate ? `Next review ${shortDate(p.reviewDate)}` : "No review date yet"}
            </span>
            <span className="text-ink-500">Version {p.version}</span>
          </p>
        </div>
        {p.acknowledged ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-healthy-bg px-3 py-1 text-caption font-semibold text-healthy">
            <CircleCheck className="size-3.5" aria-hidden="true" /> You read this{" "}
            {relativeTime(p.acknowledged)}
          </span>
        ) : (
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await run({ type: "acknowledge", planId: p.id, version: p.version });
              setBusy(false);
            }}
          >
            <CircleCheck className="size-4" aria-hidden="true" /> I&apos;ve read my plan
          </Button>
        )}
      </header>

      <dl className="grid grid-cols-3 divide-x divide-border border-b border-border bg-sunken/50">
        {[
          ["Goals", String(p.goals.length), `${moved} moving forward`],
          ["Home practice", String(p.activities.length), "activities to do"],
          [
            "Next review",
            days === null ? "—" : days === 0 ? "Today" : `${days} days`,
            p.reviewDate ? shortDate(p.reviewDate) : "Not set yet",
          ],
        ].map(([k, v, sub]) => (
          <div key={k} className="px-6 py-4">
            <dt className="label-caps text-ink-500">{k}</dt>
            <dd className="mt-1 text-h2 leading-none font-semibold text-ink-900">{v}</dd>
            <dd className="mt-1 text-caption text-ink-500">{sub}</dd>
          </div>
        ))}
      </dl>

      {p.precautions && (
        <p className="mx-6 mt-5 flex gap-2 rounded-control border border-over bg-over-bg px-4 py-3 text-small text-ink-900">
          <ShieldAlert className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
          <span>
            <strong className="text-over">Please note: </strong>
            {p.precautions}
          </span>
        </p>
      )}

      <div className="grid gap-6 p-6 xl:grid-cols-3">
        <div className="flex flex-col gap-4 xl:col-span-2">
          <h3 className="label-caps text-ink-500">Your goals</h3>
          <ul className="divide-y divide-border rounded-card border border-border">
            {p.goals.map((g) => (
              <li key={g.id} className="p-5">
                <GoalProgress g={g} />
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-4">
          <h3 className="label-caps text-ink-500">Practice at home</h3>
          {p.activities.length === 0 ? (
            <p className="rounded-card border border-dashed border-border-strong px-4 py-6 text-center text-small text-ink-500">
              No home activities yet.
            </p>
          ) : (
            p.activities.map((x) => (
              <article
                key={x.id}
                className="flex flex-col gap-2 rounded-card border border-healthy/25 bg-healthy-bg/60 p-4"
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-9 flex-none items-center justify-center rounded-control bg-surface text-healthy">
                    <House className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-small font-semibold text-ink-900">{x.name}</p>
                    <span className="mt-1 inline-flex rounded-full bg-surface px-2.5 py-0.5 text-caption font-semibold text-healthy">
                      {friendlyFrequency(x.frequency)}
                    </span>
                  </div>
                </div>
                {x.instructions && <p className="text-small text-ink-700">{x.instructions}</p>}
                {x.logs[0] && (
                  <p className="text-caption text-ink-500">
                    Last: {x.logs[0].status} · {relativeTime(x.logs[0].at)}
                  </p>
                )}
                <Button size="sm" className="self-start" onClick={() => setLogging(x)}>
                  Log this activity
                </Button>
              </article>
            ))
          )}
          <Button className="self-start" onClick={() => setAsking(true)}>
            Ask about this plan
          </Button>
        </div>
      </div>
      {logging && (
        <Sheet title={`Log: ${logging.name}`} onClose={() => setLogging(null)} size="sm">
          <ActivityForm planId={p.id} a={logging} run={run} onDone={() => setLogging(null)} />
        </Sheet>
      )}
      {asking && (
        <Sheet title="Ask about your plan" onClose={() => setAsking(false)} size="sm">
          <ClarifyForm p={p} run={run} onDone={() => setAsking(false)} />
        </Sheet>
      )}
    </section>
  );
}
