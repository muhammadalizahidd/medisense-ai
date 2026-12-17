"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Info,
  Lock,
  PenLine,
  Phone,
  Plus,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import { noteKindOf, type DocFull } from "@/lib/live/docs";
import type { GoalDto, PlanRow } from "@/lib/live/tplan";
import { when } from "./ops-bits";

/* The note types that have their own screens: Phone call, Case conference, Discharge and Review.
   Everything typed is saved to the note as you go (quietly), into the same sections and
   observations the standard editor uses, so signing, the audit trail and addenda are unchanged.
   Nothing here is written by AI. */

type Quiet = (body: unknown) => Promise<void>;
type Post = (body: unknown, ok: string, detail?: string) => Promise<boolean>;
type Props = {
  p: DocFull;
  quiet: Quiet;
  post: Post;
  /** Used after sign to show the locked state. */
  reload: () => void;
};

/** Sections hold "Label: value" lines so each field can be read back. */
const text = (p: DocFull, key: string) => p.sections.find((s) => s.key === key)?.text ?? "";
const field = (body: string, label: string) =>
  body
    .split("\n")
    .find((l) => l.toLowerCase().startsWith(`${label.toLowerCase()}:`))
    ?.slice(label.length + 1)
    .trim() ?? "";
const lines = (body: string) =>
  body
    .split("\n")
    .map((l) => l.replace(/^(-|\d+\.)\s*/, "").trim())
    .filter(Boolean);

function Card({
  title,
  sub,
  icon,
  aside,
  children,
  className,
}: {
  title: string;
  sub?: string;
  icon?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-card border border-border bg-surface p-5", className)}>
      <header className="mb-3 flex flex-wrap items-center gap-2">
        {icon}
        <h2 className="text-section font-bold text-ink-900">{title}</h2>
        {sub && <span className="text-small text-ink-500">{sub}</span>}
        {aside && <span className="ml-auto">{aside}</span>}
      </header>
      {children}
    </section>
  );
}

function Chips({
  options,
  value,
  onChange,
  multi,
  label,
  disabled,
}: {
  options: readonly string[];
  value: string[];
  onChange: (v: string[]) => void;
  multi?: boolean;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div role={multi ? "group" : "radiogroup"} aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            role={multi ? "checkbox" : "radio"}
            aria-checked={on}
            disabled={disabled}
            onClick={() =>
              onChange(multi ? (on ? value.filter((x) => x !== o) : [...value, o]) : on ? [] : [o])
            }
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-small font-semibold transition-colors disabled:cursor-not-allowed",
              on
                ? "border-accent-fill bg-accent-fill text-on-accent"
                : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 label-caps text-ink-500">{children}</p>;
}

/** Saves a value 600 ms after the last change, so typing isn't a request per key. */
function useAutosave(save: (v: string) => void, delay = 600) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (v: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(v), delay);
  };
}

/** A textarea that keeps its own text and saves as you type. */
function Area({
  value,
  onSave,
  rows = 4,
  label,
  placeholder,
  disabled,
}: {
  value: string;
  onSave: (v: string) => void;
  rows?: number;
  label: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [v, setV] = useState(value);
  const later = useAutosave(onSave);
  return (
    <textarea
      aria-label={label}
      rows={rows}
      disabled={disabled}
      placeholder={placeholder}
      className={cn(inputClass, "w-full resize-y leading-relaxed")}
      value={v}
      onChange={(e) => {
        setV(e.target.value);
        later(e.target.value);
      }}
    />
  );
}

function Line({
  value,
  onSave,
  label,
  placeholder,
  disabled,
}: {
  value: string;
  onSave: (v: string) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [v, setV] = useState(value);
  const later = useAutosave(onSave);
  return (
    <input
      aria-label={label}
      disabled={disabled}
      placeholder={placeholder}
      className={inputClass}
      value={v}
      onChange={(e) => {
        setV(e.target.value);
        later(e.target.value);
      }}
    />
  );
}

/* ------------------------------------------------------------------ shared rail */

function BeforeSign({ items }: { items: { ok: boolean; title: string; sub: string }[] }) {
  const done = items.filter((i) => i.ok).length;
  return (
    <Card
      title="Before you sign"
      icon={<ClipboardCheck className="size-4.5 text-ink-700" aria-hidden="true" />}
      aside={
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-caption font-bold",
            done === items.length ? "bg-healthy-bg text-healthy" : "bg-watch-bg text-watch",
          )}
        >
          {done} of {items.length}
        </span>
      }
    >
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <li key={i.title} className="flex items-start gap-3 py-2.5">
            <CheckCircle2
              className={cn(
                "mt-0.5 size-5 flex-none",
                i.ok ? "text-healthy" : "text-border-strong",
              )}
              aria-hidden="true"
            />
            <span>
              <span className="block text-body text-ink-900">{i.title}</span>
              <span className="block text-caption text-ink-500">{i.sub}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function SignCard({
  p,
  ready,
  post,
  blockedBy,
  extra,
}: {
  p: DocFull;
  ready: boolean;
  post: Post;
  blockedBy: string;
  extra?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  async function sign() {
    setBusy(true);
    // Signing is the clinician's own confirmation that they checked the note.
    if (!p.reviewedAck) await post({ type: "review", ack: true }, "");
    await post({ type: "sign" }, "Signed and locked");
    setBusy(false);
  }
  return (
    <Card title="Signature" icon={<PenLine className="size-4.5 text-ink-700" aria-hidden="true" />}>
      {p.signed ? (
        <div className="flex flex-col gap-1 text-small">
          <p className="flex items-center gap-2 font-semibold text-healthy">
            <Lock className="size-4" aria-hidden="true" /> Signed and locked
          </p>
          <p className="text-ink-900">
            {p.signed.by} · {when(p.signed.at)}
          </p>
          <p className="text-caption text-ink-500">Changes now need an addendum.</p>
        </div>
      ) : (
        <>
          <p className="flex items-baseline justify-between gap-3 text-small">
            <span className="text-ink-500">
              {p.clinician} · {p.discipline === "Occupational Therapy" ? "OT" : p.discipline}
            </span>
          </p>
          {extra}
          <Button
            variant="primary"
            className="mt-3 w-full"
            loading={busy}
            disabled={!p.canEdit || !ready}
            onClick={() => void sign()}
          >
            <Lock className="size-4" aria-hidden="true" /> Sign and lock
          </Button>
          {!ready && <p className="mt-2 text-caption text-ink-500">{blockedBy}</p>}
          <p className="mt-2 text-caption text-ink-500">
            After signing the note is locked. Changes are made as an addendum.
          </p>
        </>
      )}
    </Card>
  );
}

function GoesTo({ rows }: { rows: [string, string][] }) {
  return (
    <Card
      title="Where it goes"
      icon={<Info className="size-4.5 text-ink-700" aria-hidden="true" />}
    >
      <dl>
        {rows.map(([k, v]) => (
          <div
            key={k}
            className="flex items-baseline justify-between gap-3 border-b border-border py-2 text-small last:border-0"
          >
            <dt className="text-ink-500">{k}</dt>
            <dd className="text-right font-semibold text-ink-900">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** The plan's goals for this patient, read once, for the review and discharge notes. */
function usePlanGoals(clientId: string) {
  const plans = useResource<{ rows: PlanRow[] }>(`/api/care/plans?clientId=${clientId}`);
  const mine =
    plans.data?.rows.find((r) => r.id && r.state === "Active") ??
    plans.data?.rows.find((r) => r.id) ??
    null;
  const detail = useResource<{ plan: { goals: GoalDto[] } }>(
    mine?.id ? `/api/care/plans/${mine.id}` : null,
  );
  return { goals: detail.data?.plan.goals ?? [], ready: Boolean(plans.data) };
}

/* ------------------------------------------------------------------ steps */

function StepBar({
  steps,
  on,
  go,
}: {
  steps: { label: string; sub: string; done?: boolean }[];
  on: number;
  go: (i: number) => void;
}) {
  return (
    <ol
      className="grid gap-2.5"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
    >
      {steps.map((s, i) => (
        <li key={s.label} className="flex">
          <button
            type="button"
            aria-current={i === on ? "step" : undefined}
            onClick={() => go(i)}
            className={cn(
              "flex w-full cursor-pointer items-center gap-3 rounded-card border px-4 py-3 text-left transition-colors",
              i === on
                ? "border-2 border-accent-fill bg-surface"
                : "border-border bg-surface hover:bg-sunken",
            )}
          >
            <span
              className={cn(
                "grid size-7 flex-none place-items-center rounded-full text-small font-bold",
                i === on
                  ? "bg-accent-fill text-on-accent"
                  : s.done
                    ? "bg-accent-tint text-accent"
                    : "bg-sunken text-ink-500",
              )}
            >
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-section font-bold text-ink-900">{s.label}</span>
              <span className="block text-caption text-ink-500">{s.sub}</span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

const save = (quiet: Quiet, key: string) => (v: string) =>
  void quiet({ type: "section", key, text: v, state: "clinician" });

/* ------------------------------------------------------------------ phone call */

const outcomes = ["Reached", "Left voicemail", "No answer", "Wrong number"] as const;
const topics = ["Visit change", "Health update", "Home program", "Equipment", "Other"] as const;

function PhoneCall({ p, quiet, post }: Props) {
  const locked = !p.canEdit;
  const who = text(p, "who");
  const outcome = text(p, "outcome");
  const [with_, setWith] = useState(field(who, "With"));
  const [why, setWhy] = useState(field(who, "Why"));
  const [out, setOut] = useState(field(outcome, "Outcome"));
  const [tops, setTops] = useState(
    field(outcome, "Topics")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  );
  const [acts, setActs] = useState(lines(text(p, "actions")));
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState(p.observations);
  const saveNote = useAutosave((v) => void quiet({ type: "observations", text: v }));
  const saveWho = (w: string, y: string) =>
    save(
      quiet,
      "who",
    )(`With: ${w}\nWhy: ${y}\nLinked visit: ${p.appointment?.when ?? "Not linked"}`);
  const saveOut = (o: string, t: string[]) =>
    save(quiet, "outcome")(o ? `Outcome: ${o}\nTopics: ${t.join(", ")}` : "");
  const saveActs = (a: string[]) => save(quiet, "actions")(a.map((x) => `- ${x}`).join("\n"));
  const ready = Boolean(with_.trim() && out && note.trim().length >= 5);
  const first = p.participant.split(" ")[0];
  return (
    <div className="flex flex-col gap-4">
      <StepBar
        on={p.signed ? 1 : 0}
        go={() => undefined}
        steps={[
          { label: "Quick note", sub: "One screen · about 1 minute", done: ready },
          { label: "Sign", sub: "Same screen", done: Boolean(p.signed) },
        ]}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4">
          <Card
            title="Call"
            sub="from the phone log"
            icon={<Phone className="size-4.5 text-ink-700" aria-hidden="true" />}
          >
            <dl className="grid gap-3 sm:grid-cols-[110px_minmax(0,1fr)] sm:items-center">
              <dt className="text-small text-ink-500">With</dt>
              <dd>
                <Line
                  label="Who you spoke with"
                  disabled={locked}
                  value={with_}
                  placeholder={`e.g. ${first}’s parent · name · phone`}
                  onSave={(v) => {
                    setWith(v);
                    saveWho(v, why);
                  }}
                />
              </dd>
              <dt className="text-small text-ink-500">Why</dt>
              <dd>
                <Line
                  label="Why you called"
                  disabled={locked}
                  value={why}
                  placeholder="e.g. Task: Call about Wednesday"
                  onSave={(v) => {
                    setWhy(v);
                    saveWho(with_, v);
                  }}
                />
              </dd>
              <dt className="text-small text-ink-500">Linked visit</dt>
              <dd className="text-body font-semibold text-ink-900">
                {p.appointment?.when ?? "Not linked to a visit"}
              </dd>
            </dl>
          </Card>

          <Card title="Outcome" sub="tap one">
            <Chips
              label="Outcome"
              options={outcomes}
              value={out ? [out] : []}
              disabled={locked}
              onChange={(v) => {
                const o = v[0] ?? "";
                setOut(o);
                saveOut(o, tops);
              }}
            />
            <div className="mt-4">
              <Label>Topics</Label>
              <Chips
                label="Topics"
                multi
                options={topics}
                value={tops}
                disabled={locked}
                onChange={(v) => {
                  setTops(v);
                  saveOut(out, v);
                }}
              />
            </div>
          </Card>

          <Card title="Note" sub="what was said and agreed, in your words">
            <Area
              label="Call note"
              rows={5}
              disabled={locked}
              value={note}
              placeholder="e.g. Linh confirmed Harper has a mild cold and is well enough for exercises. Agreed to change Wednesday’s 4 pm session to telehealth."
              onSave={(v) => {
                setNote(v);
                saveNote(v);
              }}
            />
            <p className="mt-2 text-caption text-ink-500">
              You write this note. Nothing is added for you.
            </p>
          </Card>

          <Card
            title="Actions"
            sub="done from this call"
            icon={<Zap className="size-4.5 text-ink-700" aria-hidden="true" />}
          >
            <ul className="divide-y divide-border">
              {acts.map((a, i) => (
                <li key={`${a}-${i}`} className="flex items-center gap-3 py-2.5">
                  <CheckCircle2 className="size-5 flex-none text-healthy" aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-body text-ink-900">{a}</span>
                  {!locked && (
                    <button
                      type="button"
                      aria-label={`Remove ${a}`}
                      className="rounded-control p-1 text-ink-500 hover:bg-sunken"
                      onClick={() => {
                        const n = acts.filter((_, j) => j !== i);
                        setActs(n);
                        saveActs(n);
                      }}
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
              {!acts.length && <li className="py-2 text-small text-ink-500">No actions yet.</li>}
            </ul>
            {!locked && (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draft.trim()) return;
                  const n = [...acts, draft.trim()];
                  setActs(n);
                  saveActs(n);
                  setDraft("");
                }}
              >
                <input
                  className={inputClass}
                  aria-label="New action"
                  placeholder="e.g. Session changed to telehealth"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <Button type="submit" disabled={!draft.trim()}>
                  <Plus className="size-4" aria-hidden="true" /> Add
                </Button>
              </form>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
          <BeforeSign
            items={[
              { ok: Boolean(out), title: "Outcome chosen", sub: out || "Tap one" },
              {
                ok: note.trim().length >= 5,
                title: "Note written",
                sub: note.trim() ? `${note.trim().split(/\s+/).length} words` : "Not yet",
              },
              {
                ok: acts.length > 0,
                title: "Actions confirmed",
                sub: acts.length ? `${acts.length} done` : "Optional",
              },
            ]}
          />
          <SignCard
            p={p}
            ready={ready}
            post={post}
            blockedBy="Say who you spoke with, choose an outcome and write the note."
          />
          <GoesTo
            rows={[
              [
                "Patient’s record",
                `Contacts · ${new Date(p.encounterAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}`,
              ],
              ["Shown to", `${first}’s care team`],
              ["Time", "Non face-to-face"],
            ]}
          />
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ case conference */

function Conference({ p, quiet, post }: Props) {
  const locked = !p.canEdit;
  const [step, setStep] = useState(
    p.signed ? 2 : p.sections.find((s) => s.key === "decisions")?.text ? 1 : 0,
  );
  const purposeBody = text(p, "purpose");
  const [purpose, setPurpose] = useState(field(purposeBody, "Purpose"));
  const [agenda, setAgenda] = useState(
    purposeBody.includes("Agenda:")
      ? (purposeBody.split("Agenda:")[1]?.split("Attending:")[0]?.trim() ?? "")
      : "",
  );
  const [people, setPeople] = useState(
    field(purposeBody, "Attending")
      .split(";")
      .map((x) => x.trim())
      .filter(Boolean),
  );
  const [who, setWho] = useState("");
  const writePurpose = (pu: string, ag: string, pe: string[]) =>
    save(
      quiet,
      "purpose",
    )(pu || ag || pe.length ? `Purpose: ${pu}\nAgenda:\n${ag}\nAttending: ${pe.join("; ")}` : "");
  const [decisions, setDecisions] = useState(text(p, "decisions"));
  const [acts, setActs] = useState(lines(text(p, "actions")));
  const [a, setA] = useState({ what: "", who: "", by: "" });
  const saveActs = (n: string[]) => save(quiet, "actions")(n.map((x) => `- ${x}`).join("\n"));
  const [ticks, setTicks] = useState({ consent: false, agenda: false });
  const ready = Boolean(purpose.trim() && decisions.trim().length >= 3 && acts.length > 0);
  const first = p.participant.split(" ")[0];
  return (
    <div className="flex flex-col gap-4">
      <StepBar
        on={step}
        go={setStep}
        steps={[
          { label: "Prepare", sub: "Purpose, agenda and attendees", done: Boolean(purpose) },
          { label: "Meeting notes", sub: "Decisions and actions", done: Boolean(decisions) },
          { label: "Sign & share", sub: "Summary to school with consent", done: Boolean(p.signed) },
        ]}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4">
          {step === 0 && (
            <>
              <Card title="Purpose">
                <Area
                  label="Purpose of the meeting"
                  rows={2}
                  disabled={locked}
                  value={purpose}
                  placeholder={`e.g. Agree how ${first}’s school can support the fine-motor and self-care goals.`}
                  onSave={(v) => {
                    setPurpose(v);
                    writePurpose(v, agenda, people);
                  }}
                />
              </Card>
              <Card title="Agenda" sub="about 45 minutes">
                <Area
                  label="Agenda"
                  rows={5}
                  disabled={locked}
                  value={agenda}
                  placeholder={
                    "1. Progress on each goal (5 min)\n2. What helps at school (15 min)\n3. Strategies for the classroom (20 min)\n4. Actions and who does them (5 min)"
                  }
                  onSave={(v) => {
                    setAgenda(v);
                    writePurpose(purpose, v, people);
                  }}
                />
              </Card>
              <Card title="Attending">
                <ul className="mb-3 flex flex-wrap gap-2">
                  {people.map((x) => (
                    <li
                      key={x}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border-strong px-3 py-1 text-small text-ink-900"
                    >
                      {x}
                      {!locked && (
                        <button
                          type="button"
                          aria-label={`Remove ${x}`}
                          onClick={() => {
                            const n = people.filter((y) => y !== x);
                            setPeople(n);
                            writePurpose(purpose, agenda, n);
                          }}
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                  {!people.length && <li className="text-small text-ink-500">Nobody added yet.</li>}
                </ul>
                {!locked && (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!who.trim()) return;
                      const n = [...people, who.trim()];
                      setPeople(n);
                      writePurpose(purpose, agenda, n);
                      setWho("");
                    }}
                  >
                    <input
                      className={inputClass}
                      aria-label="Add a person"
                      placeholder="Name · role"
                      value={who}
                      onChange={(e) => setWho(e.target.value)}
                    />
                    <Button type="submit" disabled={!who.trim()}>
                      <Plus className="size-4" aria-hidden="true" /> Add person
                    </Button>
                  </form>
                )}
              </Card>
              <div className="flex justify-end">
                <Button variant="primary" onClick={() => setStep(1)}>
                  Next: Meeting notes
                </Button>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <Card title="Decisions" sub="filled in during the meeting">
                <Area
                  label="Decisions"
                  rows={5}
                  disabled={locked}
                  value={decisions}
                  placeholder="What was decided, in your words."
                  onSave={(v) => {
                    setDecisions(v);
                    save(quiet, "decisions")(v);
                  }}
                />
              </Card>
              <Card title="Actions" sub="what · who · by when">
                <ul className="divide-y divide-border">
                  {acts.map((x, i) => (
                    <li
                      key={`${x}-${i}`}
                      className="flex items-center gap-3 py-2.5 text-body text-ink-900"
                    >
                      <span className="min-w-0 flex-1">{x}</span>
                      {!locked && (
                        <button
                          type="button"
                          aria-label={`Remove ${x}`}
                          className="rounded-control p-1 text-ink-500 hover:bg-sunken"
                          onClick={() => {
                            const n = acts.filter((_, j) => j !== i);
                            setActs(n);
                            saveActs(n);
                          }}
                        >
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                  {!acts.length && (
                    <li className="py-2 text-small text-ink-500">No actions yet.</li>
                  )}
                </ul>
                {!locked && (
                  <form
                    className="mt-3 grid gap-2 md:grid-cols-[2fr_1fr_1fr_auto]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!a.what.trim()) return;
                      const n = [
                        ...acts,
                        `${a.what.trim()} · ${a.who.trim() || "unassigned"} · by ${a.by.trim() || "no date"}`,
                      ];
                      setActs(n);
                      saveActs(n);
                      setA({ what: "", who: "", by: "" });
                    }}
                  >
                    <input
                      className={inputClass}
                      aria-label="Action"
                      placeholder="What"
                      value={a.what}
                      onChange={(e) => setA({ ...a, what: e.target.value })}
                    />
                    <input
                      className={inputClass}
                      aria-label="Who"
                      placeholder="Who"
                      value={a.who}
                      onChange={(e) => setA({ ...a, who: e.target.value })}
                    />
                    <input
                      className={inputClass}
                      aria-label="By when"
                      placeholder="By when"
                      value={a.by}
                      onChange={(e) => setA({ ...a, by: e.target.value })}
                    />
                    <Button type="submit" disabled={!a.what.trim()}>
                      <Plus className="size-4" aria-hidden="true" /> Add
                    </Button>
                  </form>
                )}
              </Card>
              <div className="flex justify-between">
                <Button onClick={() => setStep(0)}>Back</Button>
                <Button variant="primary" onClick={() => setStep(2)}>
                  Next: Sign & share
                </Button>
              </div>
            </>
          )}
          {step === 2 && (
            <Card title="Summary" sub="what is recorded in the note">
              <dl className="flex flex-col gap-3 text-small">
                <div>
                  <dt className="label-caps text-ink-500">Purpose</dt>
                  <dd className="text-body text-ink-900">{purpose || "Not written"}</dd>
                </div>
                <div>
                  <dt className="label-caps text-ink-500">Attending</dt>
                  <dd className="text-body text-ink-900">{people.join(", ") || "Nobody added"}</dd>
                </div>
                <div>
                  <dt className="label-caps text-ink-500">Decisions</dt>
                  <dd className="text-body whitespace-pre-line text-ink-900">
                    {decisions || "Not written"}
                  </dd>
                </div>
                <div>
                  <dt className="label-caps text-ink-500">Actions</dt>
                  <dd className="text-body text-ink-900">
                    {acts.length ? acts.join(" · ") : "None"}
                  </dd>
                </div>
              </dl>
              <div className="mt-4">
                <Button onClick={() => setStep(1)}>Back to meeting notes</Button>
              </div>
            </Card>
          )}
        </div>
        <aside className="flex flex-col gap-4 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
          <Card
            title="Before the meeting"
            aside={
              <span className="text-caption text-ink-500">
                {Object.values(ticks).filter(Boolean).length + (purpose ? 1 : 0)} of 3
              </span>
            }
          >
            <ul className="flex flex-col gap-2.5 text-small">
              {(
                [
                  ["consent", "Consent to share with the school", `Check ${first}’s consent`],
                  ["agenda", "Agenda sent to attendees", "Send it before the day"],
                ] as const
              ).map(([k, t, s]) => (
                <li key={k}>
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 accent-accent-fill"
                      checked={ticks[k]}
                      onChange={(e) => setTicks({ ...ticks, [k]: e.target.checked })}
                    />
                    <span>
                      <span className="block text-body text-ink-900">{t}</span>
                      <span className="block text-caption text-ink-500">{s}</span>
                    </span>
                  </label>
                </li>
              ))}
              <li className="flex items-start gap-3">
                <CheckCircle2
                  className={cn(
                    "size-5 flex-none",
                    purpose ? "text-healthy" : "text-border-strong",
                  )}
                  aria-hidden="true"
                />
                <span className="text-body text-ink-900">Purpose written</span>
              </li>
            </ul>
          </Card>
          <SignCard
            p={p}
            ready={ready}
            post={post}
            blockedBy="Write the purpose and decisions, and add at least one action."
          />
          <GoesTo
            rows={[
              ["School summary", "1 page · plain language"],
              ["Task", "Send summary to school"],
              ["Time", "Counted as non face-to-face"],
            ]}
          />
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ discharge and review */

const reasons = [
  "Goals met",
  "Funding ended",
  "Moved away",
  "Client choice",
  "In hospital",
  "Other",
] as const;
const decisionsList = ["Continue plan", "Change goals", "New plan", "Discharge"] as const;

function GoalTable({ goals }: { goals: GoalDto[] }) {
  if (!goals.length)
    return <p className="text-small text-ink-500">No plan goals found for this patient yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-left text-small">
        <thead>
          <tr className="label-caps text-ink-500">
            <th className="py-2 pr-3">Goal</th>
            <th className="py-2 pr-3">Baseline</th>
            <th className="py-2 pr-3">Latest</th>
            <th className="py-2">Target</th>
          </tr>
        </thead>
        <tbody>
          {goals.map((g, i) => (
            <tr key={g.id} className="border-t border-border">
              <td className="py-2 pr-3 text-ink-900">
                <b>G{i + 1}</b> {g.title}
              </td>
              <td className="py-2 pr-3 text-ink-700">{g.baseline || "–"}</td>
              <td className="py-2 pr-3 text-ink-700">{g.current || "Not measured"}</td>
              <td className="py-2 text-ink-700">{g.target || "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const goalLines = (goals: GoalDto[]) =>
  goals
    .map(
      (g, i) =>
        `G${i + 1} ${g.title}: baseline ${g.baseline || "–"} · latest ${g.current || "not measured"} · target ${g.target || "–"}`,
    )
    .join("\n");

function Discharge({ p, quiet, post }: Props) {
  const locked = !p.canEdit;
  const { goals, ready: planReady } = usePlanGoals(p.clientId);
  const [step, setStep] = useState(p.signed ? 2 : 0);
  const datesBody = text(p, "dates");
  const [reason, setReason] = useState(field(datesBody, "Reason"));
  const [reasonNote, setReasonNote] = useState(field(datesBody, "Detail"));
  const [results, setResults] = useState(text(p, "goals"));
  const [referrals, setReferrals] = useState(text(p, "referrals"));
  const [follow, setFollow] = useState(text(p, "followup"));
  const writeDates = (r: string, d: string) =>
    save(quiet, "dates")(r ? `Reason: ${r}\nDetail: ${d}` : "");
  const ready = Boolean(reason && results.trim() && follow.trim());
  const first = p.participant.split(" ")[0];
  const fillResults = () => {
    const v = goalLines(goals);
    setResults(v);
    save(quiet, "goals")(v);
  };
  return (
    <div className="flex flex-col gap-4">
      <StepBar
        on={step}
        go={setStep}
        steps={[
          { label: "Capture", sub: "Final measures at the discharge", done: Boolean(reason) },
          {
            label: "Draft",
            sub: "Summary, equipment and handover",
            done: Boolean(results && follow),
          },
          { label: "Review & sign", sub: "Sign · report goes out", done: Boolean(p.signed) },
        ]}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4">
          {step === 0 && (
            <>
              <Card title="Reason for discharge" sub="required">
                <Chips
                  label="Reason for discharge"
                  options={reasons}
                  value={reason ? [reason] : []}
                  disabled={locked}
                  onChange={(v) => {
                    const r = v[0] ?? "";
                    setReason(r);
                    writeDates(r, reasonNote);
                  }}
                />
                <div className="mt-3">
                  <Label>Detail</Label>
                  <Line
                    label="Reason detail"
                    disabled={locked}
                    value={reasonNote}
                    placeholder="One line: what led to the discharge"
                    onSave={(v) => {
                      setReasonNote(v);
                      writeDates(reason, v);
                    }}
                  />
                </div>
              </Card>
              <Card
                title="Final goal results"
                sub="measured at the discharge visit"
                aside={
                  !locked &&
                  planReady &&
                  goals.length > 0 && (
                    <Button size="sm" onClick={fillResults}>
                      Fill from the plan
                    </Button>
                  )
                }
              >
                <GoalTable goals={goals} />
                <div className="mt-3">
                  <Label>Results as recorded in the note</Label>
                  <Area
                    key={results}
                    label="Final goal results"
                    rows={4}
                    disabled={locked}
                    value={results}
                    placeholder="Use “Fill from the plan”, then edit the results."
                    onSave={(v) => {
                      setResults(v);
                      save(quiet, "goals")(v);
                    }}
                  />
                </div>
              </Card>
              <div className="flex justify-end">
                <Button variant="primary" onClick={() => setStep(1)}>
                  Next: Draft
                </Button>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <Card title="Discharge summary" sub="your words">
                <Area
                  label="Discharge summary"
                  rows={5}
                  disabled={locked}
                  value={follow}
                  placeholder={`How ${first} got on, what is in place at home, and what to do if things change.`}
                  onSave={(v) => {
                    setFollow(v);
                    save(quiet, "followup")(v);
                  }}
                />
              </Card>
              <Card title="Equipment in place, and handover" sub="optional">
                <Area
                  label="Referrals and handover"
                  rows={3}
                  disabled={locked}
                  value={referrals}
                  placeholder="Equipment left, referrals made, who takes over."
                  onSave={(v) => {
                    setReferrals(v);
                    save(quiet, "referrals")(v);
                  }}
                />
              </Card>
              <div className="flex justify-between">
                <Button onClick={() => setStep(0)}>Back</Button>
                <Button variant="primary" onClick={() => setStep(2)}>
                  Next: Review &amp; sign
                </Button>
              </div>
            </>
          )}
          {step === 2 && (
            <Card title="Review" sub="what will be locked">
              <dl className="flex flex-col gap-3">
                <div>
                  <dt className="label-caps text-ink-500">Reason</dt>
                  <dd className="text-body text-ink-900">
                    {reason || "Not chosen"}
                    {reasonNote ? ` · ${reasonNote}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="label-caps text-ink-500">Final goal results</dt>
                  <dd className="text-body whitespace-pre-line text-ink-900">
                    {results || "Not recorded"}
                  </dd>
                </div>
                <div>
                  <dt className="label-caps text-ink-500">Summary</dt>
                  <dd className="text-body whitespace-pre-line text-ink-900">
                    {follow || "Not written"}
                  </dd>
                </div>
                {referrals && (
                  <div>
                    <dt className="label-caps text-ink-500">Handover</dt>
                    <dd className="text-body whitespace-pre-line text-ink-900">{referrals}</dd>
                  </div>
                )}
              </dl>
            </Card>
          )}
        </div>
        <aside className="flex flex-col gap-4 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
          <BeforeSign
            items={[
              { ok: Boolean(reason), title: "Reason chosen", sub: reason || "Required" },
              {
                ok: Boolean(results.trim()),
                title: "Final results recorded",
                sub: results.trim() ? "Recorded" : "Fill from the plan",
              },
              {
                ok: Boolean(follow.trim()),
                title: "Summary written",
                sub: follow.trim() ? "Written" : "Required",
              },
            ]}
          />
          <SignCard
            p={p}
            ready={ready}
            post={post}
            blockedBy="Choose the reason, record the final results and write the summary."
          />
          <GoesTo
            rows={[
              ["Discharge report", "Due within 10 business days"],
              ["Report goes to", "Care partner and GP, through admin"],
              ["Episode", p.signed ? "Closed on signing" : "Closes on signing"],
            ]}
          />
        </aside>
      </div>
    </div>
  );
}

function Review({ p, quiet, post }: Props) {
  const locked = !p.canEdit;
  const { goals, ready: planReady } = usePlanGoals(p.clientId);
  const [step, setStep] = useState(p.signed ? 2 : 0);
  const [goalsText, setGoalsText] = useState(text(p, "goals"));
  const [attendance, setAttendance] = useState(text(p, "attendance"));
  const decBody = text(p, "decision");
  const [decision, setDecision] = useState(field(decBody, "Decision"));
  const [why, setWhy] = useState(field(decBody, "Because"));
  const [next, setNext] = useState(text(p, "next"));
  const writeDecision = (d: string, w: string) =>
    save(quiet, "decision")(d ? `Decision: ${d}\nBecause: ${w}` : "");
  const ready = Boolean(goalsText.trim() && attendance.trim() && decision && next.trim());
  return (
    <div className="flex flex-col gap-4">
      <StepBar
        on={step}
        go={setStep}
        steps={[
          { label: "Prepare", sub: "Profile from the sessions · check", done: Boolean(goalsText) },
          { label: "Capture", sub: "Final measures at the visit", done: Boolean(attendance) },
          {
            label: "Draft, decide & sign",
            sub: "Progress report after signing",
            done: Boolean(p.signed),
          },
        ]}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4">
          {step === 0 && (
            <>
              <Card
                title="Goals across the plan"
                aside={
                  !locked &&
                  planReady &&
                  goals.length > 0 && (
                    <Button
                      size="sm"
                      onClick={() => {
                        const v = goalLines(goals);
                        setGoalsText(v);
                        save(quiet, "goals")(v);
                      }}
                    >
                      Fill from the plan
                    </Button>
                  )
                }
              >
                <GoalTable goals={goals} />
                <div className="mt-3">
                  <Label>Results as recorded in the note</Label>
                  <Area
                    key={goalsText}
                    label="Goal results"
                    rows={4}
                    disabled={locked}
                    value={goalsText}
                    onSave={(v) => {
                      setGoalsText(v);
                      save(quiet, "goals")(v);
                    }}
                  />
                </div>
              </Card>
              <div className="flex justify-end">
                <Button variant="primary" onClick={() => setStep(1)}>
                  Next: Capture
                </Button>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <Card title="Attendance and home program" sub="from the sessions">
                <Area
                  label="Attendance and home program"
                  rows={4}
                  disabled={locked}
                  value={attendance}
                  placeholder="Sessions held and missed, notes signed, how the home program went."
                  onSave={(v) => {
                    setAttendance(v);
                    save(quiet, "attendance")(v);
                  }}
                />
              </Card>
              <div className="flex justify-between">
                <Button onClick={() => setStep(0)}>Back</Button>
                <Button variant="primary" onClick={() => setStep(2)}>
                  Next: Decide &amp; sign
                </Button>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <Card
                title="Decision"
                sub="chosen at the review"
                aside={<Tag tone="outline">Your decision</Tag>}
              >
                <Chips
                  label="Decision"
                  options={decisionsList}
                  value={decision ? [decision] : []}
                  disabled={locked}
                  onChange={(v) => {
                    const d = v[0] ?? "";
                    setDecision(d);
                    writeDecision(d, why);
                  }}
                />
                <div className="mt-3">
                  <Label>Why</Label>
                  <Area
                    label="Why this decision"
                    rows={3}
                    disabled={locked}
                    value={why}
                    placeholder="The reason, in your words."
                    onSave={(v) => {
                      setWhy(v);
                      writeDecision(decision, v);
                    }}
                  />
                </div>
              </Card>
              <Card title="Next step">
                <Area
                  label="Next step"
                  rows={3}
                  disabled={locked}
                  value={next}
                  placeholder="e.g. Book the plan review for Wed 23 Dec."
                  onSave={(v) => {
                    setNext(v);
                    save(quiet, "next")(v);
                  }}
                />
              </Card>
              <div className="flex justify-start">
                <Button onClick={() => setStep(1)}>Back</Button>
              </div>
            </>
          )}
        </div>
        <aside className="flex flex-col gap-4 xl:sticky xl:top-[calc(var(--topbar-h)+16px)]">
          <BeforeSign
            items={[
              {
                ok: Boolean(goalsText.trim()),
                title: "Goal results recorded",
                sub: goalsText.trim() ? "Recorded" : "Fill from the plan",
              },
              {
                ok: Boolean(attendance.trim()),
                title: "Attendance recorded",
                sub: attendance.trim() ? "Recorded" : "Required",
              },
              { ok: Boolean(decision), title: "Decision chosen", sub: decision || "Required" },
              {
                ok: Boolean(next.trim()),
                title: "Next step written",
                sub: next.trim() ? "Written" : "Required",
              },
            ]}
          />
          <SignCard
            p={p}
            ready={ready}
            post={post}
            blockedBy="Record goal results and attendance, choose a decision and write the next step."
          />
          <GoesTo
            rows={[
              ["Report", "NDIS progress report"],
              ["Built from", "Goals table and decision"],
              ["Sent to", "Admin, for the funder"],
            ]}
          />
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ entry */

/** The kinds that have their own screens; the standard editor handles the rest. */
export const hasOwnScreen = (p: DocFull) =>
  p.view === "edit" &&
  ["contact", "conference", "discharge", "review"].includes(noteKindOf(p.noteType));

export function StructuredNote(props: Props) {
  const kind = useMemo(() => noteKindOf(props.p.noteType), [props.p.noteType]);
  if (kind === "contact") return <PhoneCall {...props} />;
  if (kind === "conference") return <Conference {...props} />;
  if (kind === "discharge") return <Discharge {...props} />;
  return <Review {...props} />;
}
