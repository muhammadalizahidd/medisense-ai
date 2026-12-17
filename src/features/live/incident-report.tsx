"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Eye, Link2, Phone, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { useNow, useResource, useSession } from "@/lib/live/client";
import type { TaskRow } from "@/lib/live/coord";
import { ErrorNote, Skeleton } from "./bits";
import { dueAtOf, isoDay } from "./follow-ups/dates";
import { adminOwner, type TaskOptions } from "./follow-ups/options";
import { ops } from "./ops-bits";

/* Report an incident: five steps, facts only. Any Yes or Unsure alerts admin straight away.
   The family never sees it. The draft is kept in this browser until it is sent; once sent it is
   an admin task, and its status here follows that task. */

const kinds = [
  "Fall",
  "Injury",
  "Near miss",
  "Behaviour of concern",
  "Abuse or neglect concern",
  "Hazard at the home",
  "Vehicle or travel",
  "Other",
] as const;
const found = ["I saw it", "Told by family or carer", "Told by someone else"] as const;
const injuries = ["Minor · first aid", "Needed a doctor", "Hospital", "None"] as const;
const during = [
  "Home program activity",
  "Visit",
  "Travel to or from a visit",
  "Between visits",
  "Other",
] as const;
const reportable = [
  "Serious injury, or a death",
  "Abuse or neglect",
  "Unlawful physical or sexual contact, or sexual misconduct",
  "A restrictive practice that wasn’t authorised",
] as const;
type Answer = "Yes" | "No" | "Unsure";

type Draft = {
  kind: string;
  when: string;
  where: string;
  during: string;
  found: string;
  toldBy: string;
  what: string;
  injury: string;
  action: string;
  answers: Answer[];
  updateRisks: boolean;
  safetyTask: boolean;
  photo: boolean;
  sentTaskId: string;
};

const blank: Draft = {
  kind: "",
  when: "",
  where: "",
  during: during[0],
  found: "",
  toldBy: "",
  what: "",
  injury: "",
  action: "",
  answers: reportable.map(() => "No"),
  updateRisks: true,
  safetyTask: true,
  photo: false,
  sentTaskId: "",
};

function Step({
  n,
  title,
  hint,
  children,
}: {
  n: number;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <h2 className="mb-4 flex items-center gap-3 text-section text-ink-900">
        <span className="grid size-7 place-items-center rounded-full bg-select text-caption font-bold text-on-select">
          {n}
        </span>
        {title}
        {hint && <span className="text-small font-normal text-ink-500">{hint}</span>}
      </h2>
      {children}
    </section>
  );
}

function Chips({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-small font-semibold transition-colors",
            value === o
              ? "border-accent-fill bg-accent-fill text-on-accent"
              : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="label-caps text-ink-500">{label}</span>
      {children}
    </label>
  );
}

export function IncidentReport({ clientId, base }: { clientId: string; base: string }) {
  const { user } = useSession();
  const { data, error, loading, reload } = useResource<{ rows: TaskRow[]; options: TaskOptions }>(
    "/api/care/coordination",
    (e) => e.type === "care",
  );
  const now = useNow();
  const key = `medisense-incident-${clientId}`;
  const [d, setD] = useState<Draft>(blank);
  const [saved, setSaved] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved draft once after mount
      if (raw) setD({ ...blank, ...(JSON.parse(raw) as Partial<Draft>) });
    } catch {
      /* an unreadable draft is ignored */
    }
  }, [key]);

  const patient = data?.options.participants.find((p) => p.clientId === clientId);
  const admin = data ? adminOwner(data.options) : undefined;
  const task = data?.rows.find((r) => r.id === d.sentTaskId);
  const stage = !d.sentTaskId
    ? 1
    : task?.status === "Completed"
      ? 4
      : task && task.status !== "Open"
        ? 3
        : 2;
  const alert = d.answers.some((a) => a !== "No");
  const locked = stage > 1;

  const errors = useMemo(
    () => ({
      kind: d.kind ? "" : "Choose what kind of incident.",
      when: d.when.trim() ? "" : "Say when it happened.",
      what: d.what.trim().length >= 10 ? "" : "Write what happened, facts only.",
    }),
    [d.kind, d.when, d.what],
  );

  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  if (loading || !data) return <Skeleton className="h-[640px]" />;
  const first = patient?.name.split(" ")[0] ?? "the patient";

  function save(next: Draft = d) {
    window.localStorage.setItem(key, JSON.stringify(next));
    setSaved(new Date().toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }));
  }

  async function send() {
    setTried(true);
    if (errors.kind || errors.when || errors.what || !patient || !admin || !user) return;
    setBusy(true);
    const lines = [
      `Incident: ${d.kind}`,
      `When: ${d.when} · Where: ${d.where || "not said"} · During: ${d.during}`,
      `Found out: ${d.found || "not said"}${d.toldBy ? ` · ${d.toldBy}` : ""}`,
      `What happened: ${d.what.trim()}`,
      `Injury: ${d.injury || "not said"} · Immediate action: ${d.action || "none recorded"}`,
      ...reportable.map((q, i) => `${q}: ${d.answers[i]}`),
      d.updateRisks ? "Therapist will update the patient’s risks in Clinical context." : "",
    ].filter(Boolean);
    const res = await ops<{ id: string }>(
      "/api/care/coordination",
      {
        title: `Incident report: ${d.kind} · ${patient.name}`,
        category: "Safety Review",
        clientId,
        needId: patient.needs[0]?.id ?? "",
        assigneeId: admin.id,
        priority: alert ? "Urgent" : "High",
        dueAt: dueAtOf(isoDay((now ?? Date.now()) + 86_400_000)),
        noDue: false,
        reminder: "At Due",
        visibility: "Care Team",
        instructions: lines.join("\n"),
        checklist: [],
        open: true,
        urgentDetail: alert ? "A reportable-incident question was answered Yes or Unsure." : "",
        followUp: { kind: "Other", ref: "Incident report", refNote: "" },
      },
      alert ? "Sent to admin now: they decide on the NDIS Commission" : "Sent to admin",
    );
    if (res && d.safetyTask) {
      await ops(
        "/api/care/coordination",
        {
          title: "Review the home program for safety",
          category: "Clinical Follow-up",
          clientId,
          needId: patient.needs[0]?.id ?? "",
          assigneeId: user.id,
          priority: "Normal",
          dueAt: dueAtOf(isoDay((now ?? Date.now()) + 5 * 86_400_000)),
          noDue: false,
          reminder: "24h Before",
          visibility: "Care Team",
          instructions: `Follows the ${d.kind.toLowerCase()} reported for ${patient.name}.`,
          checklist: [],
          open: true,
          urgentDetail: "",
          followUp: { kind: "Home program", ref: "Incident report", refNote: "" },
        },
        "Safety review task created",
      );
    }
    setBusy(false);
    if (res) {
      const next = { ...d, sentTaskId: res.id };
      setD(next);
      save(next);
      reload();
    }
  }

  const steps = [
    ["Draft", "Saved as you type"],
    ["Sent to admin", "Admin reviews within 1 business day"],
    ["Reviewed", "Admin records the outcome"],
    ["Closed", `Kept in ${first}’s History`],
  ] as const;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`${base}/patients/${clientId}`}
            className="inline-flex items-center gap-1.5 text-small text-ink-500 hover:text-ink-900"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" /> {patient?.name ?? "Patient"}
          </Link>
          <h1 className="mt-1 text-title font-bold text-ink-900">Report an incident</h1>
          <p className="text-small text-ink-500">
            {patient?.name ?? "Patient"}
            {patient?.program ? ` · ${patient.program}` : ""} · with {user?.name ?? "you"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {saved && <span className="text-caption text-ink-500">Saved · {saved}</span>}
          <Button disabled={locked} onClick={() => save()}>
            Save draft
          </Button>
          <Button variant="primary" loading={busy} disabled={locked} onClick={() => void send()}>
            Send to admin
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <Step n={1} title="What kind of incident">
            <Chips
              label="Kind of incident"
              value={d.kind}
              options={kinds}
              onChange={(v) => set("kind", v)}
            />
            {tried && errors.kind && (
              <p className="mt-2 text-caption font-medium text-over">{errors.kind}</p>
            )}
          </Step>

          <Step n={2} title="When, where and who">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="When it happened">
                <input
                  className={inputClass}
                  value={d.when}
                  onChange={(e) => set("when", e.target.value)}
                  placeholder="e.g. Sat 12 Dec · about 4:30 pm"
                />
                {tried && errors.when && (
                  <span className="text-caption font-medium text-over">{errors.when}</span>
                )}
              </Field>
              <Field label="Where">
                <input
                  className={inputClass}
                  value={d.where}
                  onChange={(e) => set("where", e.target.value)}
                  placeholder="e.g. Home · suburb"
                />
              </Field>
              <Field label="During">
                <select
                  className={inputClass}
                  value={d.during}
                  onChange={(e) => set("during", e.target.value)}
                >
                  {during.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-[auto_1fr]">
              <div className="flex flex-col gap-1.5">
                <span className="label-caps text-ink-500">How you found out</span>
                <Chips
                  label="How you found out"
                  value={d.found}
                  options={found}
                  onChange={(v) => set("found", v)}
                />
              </div>
              <Field label="Told by">
                <input
                  className={inputClass}
                  value={d.toldBy}
                  onChange={(e) => set("toldBy", e.target.value)}
                  placeholder="Name, how, and when"
                />
              </Field>
            </div>
          </Step>

          <Step n={3} title="What happened" hint="facts only · what was seen or said">
            <textarea
              className={cn(inputClass, "min-h-24")}
              value={d.what}
              onChange={(e) => set("what", e.target.value)}
              aria-label="What happened"
            />
            {tried && errors.what && (
              <p className="mt-1 text-caption font-medium text-over">{errors.what}</p>
            )}
            <div className="mt-4 grid gap-4 md:grid-cols-[auto_1fr]">
              <div className="flex flex-col gap-1.5">
                <span className="label-caps text-ink-500">Injury</span>
                <Chips
                  label="Injury"
                  value={d.injury}
                  options={injuries}
                  onChange={(v) => set("injury", v)}
                />
              </div>
              <Field label="Immediate action">
                <input
                  className={inputClass}
                  value={d.action}
                  onChange={(e) => set("action", e.target.value)}
                />
              </Field>
            </div>
          </Step>

          <Step n={4} title="Could it be a reportable incident?">
            <ul>
              {reportable.map((q, i) => (
                <li
                  key={q}
                  className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0"
                >
                  <span className="text-body text-ink-900">{q}</span>
                  <div
                    role="radiogroup"
                    aria-label={q}
                    className="flex overflow-hidden rounded-control border border-border-strong"
                  >
                    {(["Yes", "No", "Unsure"] as const).map((a) => (
                      <button
                        key={a}
                        type="button"
                        role="radio"
                        aria-checked={d.answers[i] === a}
                        onClick={() =>
                          set(
                            "answers",
                            d.answers.map((x, j) => (j === i ? a : x)),
                          )
                        }
                        className={cn(
                          "px-4 py-1.5 text-small font-semibold",
                          d.answers[i] === a
                            ? "bg-select text-on-select"
                            : "bg-surface text-ink-900 hover:bg-sunken",
                        )}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            <p
              className={cn(
                "mt-3 rounded-control border px-3 py-2.5 text-small",
                alert
                  ? "border-over bg-over-bg text-over"
                  : "border-available/30 bg-available-bg text-ink-900",
              )}
              role="status"
            >
              <strong>Any Yes or Unsure</strong> alerts admin straight away. Admin decides if it
              goes to the NDIS Commission and sends it within 24 hours.
            </p>
          </Step>

          <Step n={5} title="Next steps">
            {(
              [
                [
                  "updateRisks",
                  `Update ${first}’s risks`,
                  "Adds the risk to Clinical context for you to confirm",
                ],
                ["safetyTask", "Task: Review the home program for safety", "You · due in 5 days"],
                ["photo", "Add a photo", "Only if the family agrees"],
              ] as const
            ).map(([k, t, s]) => (
              <label key={k} className="flex items-start gap-3 py-2">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-accent-fill"
                  checked={d[k]}
                  onChange={(e) => set(k, e.target.checked)}
                />
                <span>
                  <span className="block text-body text-ink-900">{t}</span>
                  <span className="block text-caption text-ink-500">{s}</span>
                </span>
              </label>
            ))}
          </Step>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--topbar-h)+16px)]">
          <section className="rounded-card border-2 border-accent-fill bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 text-section text-ink-900">
              <ShieldCheck className="size-4 text-accent" aria-hidden="true" /> Status
            </h2>
            <ol className="flex flex-col gap-3">
              {steps.map(([t, s], i) => (
                <li key={t} className="flex gap-3">
                  <span
                    className={cn(
                      "grid size-6 flex-none place-items-center rounded-full text-caption font-bold",
                      i + 1 <= stage ? "bg-accent-fill text-on-accent" : "bg-sunken text-ink-500",
                    )}
                  >
                    {i + 1 < stage ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
                  </span>
                  <span>
                    <span className="block text-small font-semibold text-ink-900">{t}</span>
                    <span className="block text-caption text-ink-500">{s}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="mb-2 flex items-center gap-2 text-section text-ink-900">
              <Link2 className="size-4" aria-hidden="true" /> Linked to
            </h2>
            <p className="text-small text-ink-900">{patient?.name ?? "Patient"}’s record</p>
            <p className="text-caption text-ink-500">
              {d.sentTaskId
                ? "Admin task created when you send this"
                : "A task is created for admin when you send this"}
            </p>
          </section>
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="mb-2 flex items-center gap-2 text-section text-ink-900">
              <Eye className="size-4" aria-hidden="true" /> Who can see it
            </h2>
            <p className="text-small text-ink-700">
              You, admin and {first}’s other treating therapists. The family can’t see incident
              reports. Every view and change is logged.
            </p>
          </section>
          <section className="rounded-card border border-border bg-surface p-5">
            <h2 className="mb-1 flex items-center gap-2 text-section text-ink-900">
              <Phone className="size-4 text-over" aria-hidden="true" /> Someone in danger now?
            </h2>
            <p className="text-small text-ink-700">
              Call <strong>000</strong> first, then tell admin.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
